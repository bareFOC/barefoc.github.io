---
layout: default
title: "Multibus"
nav_order: 3
parent: "Communication"
permalink: /communication/multibus/
---

# Multibus

`barefoc-multibus` provides a descriptor-driven, `#![no_std]` control table framework for address-based buses such as I2C, SPI, and I3C. It is modeled after industrial memory-mapped register tables, enabling master controllers to read telemetry, adjust PID parameters, command setpoints, and reconfigure kinematics over physical buses without custom serial parsing.

---

## 1. Multi-Motor Architecture & `multi_motor_profile`

In multi-axis robotics, multiple motor axes frequently share a single bus interface (such as an I2C slave address or an SPI chip-select). `barefoc-multibus` provides `MultiMotorState<const N: usize, B>` and `multi_motor_profile::<N, B>()` to multiplex $N$ motor channels behind a unified register table.

```mermaid
flowchart TD
    BUS["I2C / SPI Address Bus (e.g., Slave 0x30)"] --> DISP["Multibus RegMap Dispatcher"]
    DISP -->|"Register 0x70 == 0"| M0["Motor Axis 0 (Window 0x00..0x6C)<br/>PID gains, target, angle, vel"]
    DISP -->|"Register 0x70 == 1"| M1["Motor Axis 1 (Window 0x00..0x6C)<br/>PID gains, target, angle, vel"]
    M0 --> KIN["Global Kinematics (0x71..0xB4)<br/>Coupling Mask, Transmissions, Calib"]
    M1 --> KIN
```

### Memory Partitioning:

- **Motor Window (`0x00..=0x6C`)**: Routes dynamically to the currently selected motor (`ctx.motors[ctx.selected]`). Commands written to target (`0x01`), velocity limits (`0x52`), or PID gains (`0x30..0x4B`) apply exclusively to the selected axis. Register `0x64` (`REG_SAVE_CONFIG`) triggers non-volatile parameter persistence across soft and hard resets when commanded (e.g. `0x55`).
- **Motor Selector (`0x70`)**: R/W register (`MotorSelect`). Writing an index $0 \le \text{idx} < N$ switches the active motor. Out-of-bounds selector writes are rejected, leaving `selected` intact while the register bank self-clears to 0.
- **Board & Kinematics Window (`0x71..=0xB4`)**: Global system parameters, multi-axis kinematics, analytical linkage lengths, empirical LUT tables, and calibration state machines route to global context (`ctx.motors[0]`). Runtime 2-DOF joint coupling is exposed through `CouplingMask` (`0xE3`, u8 R/W, default `0x00`) in the Control Table window; `0xE2` is reserved and `0x78` is no longer defined.

### State Structure:

```rust
pub struct MultiMotorState<const N: usize, B: RegisterBridge> {
    pub motors: [B; N],
    pub selected: u8,
}
```

### Telemetry Synchronization:

Read-only registers (angles, velocities, currents, calibration progress) are refreshed via `refresh_telemetry_multi(&mut map)`, which queries the selected motor for motor-window telemetry (`0x00..0x6C`) and the global supervisor for kinematics telemetry (`0x71..0xB4`).

---

## 2. Extended SimpleFOC + Kinematics Register Table (`0x70..0xB4`)

The control table exposes the complete runtime configuration surface for SimpleFOC motors alongside multi-axis robotic kinematics:

### A. System & Multi-Motor Management (`0x70..0x7F`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0x70` | `MotorSelect` | `u8` | R/W | Active motor index ($0 \le \text{idx} < N$) for windowed registers `0x00..0x6C` |
| `0x71` | `NumMotors` | `u8` | RO | Total number of motor axes ($N$) attached to this bus node |
| `0x72` | `SysTime` | `u32` | RO | Microcontroller uptime in milliseconds |
| `0x7F` | `MotorAddress` | `u8` | R/W | Bus device hardware address (e.g., 7-bit I2C address) |

`CouplingMask` (`0xE3`) is registered in `multi_motor_profile` with a validation hook: bits `0x01` = motors `(0, 1)`, `0x02` = motors `(2, 3)`, `0x04` = motors `(1, 2)`. Writes are masked to `0x07`; a conflicting `0x04` while `0x01` or `0x02` is set is rejected. Host controllers can also use `KX <mask>` over ASCII Commander or `servo.assembly.config.coupling_mask` over Fibre.

---

### B. Kinematic Transmissions & Parameters (`0x80..0x8F`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0x80` | `TransmissionType` | `u8` | R/W | Active transmission model (`0`=Linear, `1`=Differential, `2`=LUT, `3`=FourBar, `4`=Cam) |
| `0x81` | `GearRatio` | `f32` | R/W | Transmission gear reduction ratio ($R$) |
| `0x82` | `BacklashDelta` | `f32` | R/W | Half-width of backlash hysteresis deadband $\delta$ (radians) |
| `0x83` | `OmegaThresh` | `f32` | R/W | Backlash velocity smoothing threshold $\omega_{\text{thresh}}$ (rad/s) |
| `0x84` | `TorsionalStiffness`| `f32` | R/W | Torsional compliance $K_{\text{gear}}$ (Nm/rad) |
| `0x85` | `JointOffsetAlpha` | `f32` | R/W | Kinematic zero reference offset for axis Alpha (radians) |
| `0x86` | `JointOffsetBeta` | `f32` | R/W | Kinematic zero reference offset for axis Beta (radians) |
| `0x87` | `JointTargetAlpha` | `f32` | R/W | Commanded target joint angle for axis Alpha (radians) |
| `0x88` | `JointTargetBeta` | `f32` | R/W | Commanded target joint angle for axis Beta (radians) |
| `0x89` | `JointAngleAlpha` | `f32` | RO | Measured joint feedback angle for axis Alpha (radians) |
| `0x8A` | `JointAngleBeta` | `f32` | RO | Measured joint feedback angle for axis Beta (radians) |
| `0x8B` | `JointVelocityAlpha`| `f32` | RO | Measured joint feedback velocity for axis Alpha (rad/s) |
| `0x8C` | `JointVelocityBeta` | `f32` | RO | Measured joint feedback velocity for axis Beta (rad/s) |
| `0x8D` | `OuterDownsample` | `u8` | R/W | Decimation ratio of outer joint loops relative to inner FOC steps |
| `0x8E` | `CalibState` | `u8` | RO | Active calibration state (`0`=Idle, `1`=Running, `2`=Done, `3`=Error) |
| `0x8F` | `CalibProgress` | `u8` | RO | Calibration procedure completion percentage (`0`..`100`) |

---

### C. Outer Cascaded Joint PID Regulators (`0x90..0x99`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0x90` | `OuterPidAlpha_P` | `f32` | R/W | Outer position loop proportional gain ($K_p$) for axis Alpha |
| `0x91` | `OuterPidAlpha_I` | `f32` | R/W | Outer position loop integral gain ($K_i$) for axis Alpha |
| `0x92` | `OuterPidAlpha_D` | `f32` | R/W | Outer position loop derivative gain ($K_d$) for axis Alpha |
| `0x93` | `OuterPidAlpha_Lim` | `f32` | R/W | Outer position loop maximum velocity output limit for axis Alpha (rad/s) |
| `0x94` | `OuterPidAlpha_Ramp`| `f32` | R/W | Outer position loop acceleration ramp ceiling for axis Alpha ($\text{rad/s}^2$) |
| `0x95` | `OuterPidBeta_P` | `f32` | R/W | Outer position loop proportional gain ($K_p$) for axis Beta |
| `0x96` | `OuterPidBeta_I` | `f32` | R/W | Outer position loop integral gain ($K_i$) for axis Beta |
| `0x97` | `OuterPidBeta_D` | `f32` | R/W | Outer position loop derivative gain ($K_d$) for axis Beta |
| `0x98` | `OuterPidBeta_Lim` | `f32` | R/W | Outer position loop maximum velocity output limit for axis Beta (rad/s) |
| `0x99` | `OuterPidBeta_Ramp` | `f32` | R/W | Outer position loop acceleration ramp ceiling for axis Beta ($\text{rad/s}^2$) |

---

### D. Coupled Differential & Analytical Linkages (`0x9A..0x9F`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0x9A` | `DiffMatrix_T11` | `f32` | R/W | Coupled differential matrix element $T_{11}$ |
| `0x9B` | `DiffMatrix_T12` | `f32` | R/W | Coupled differential matrix element $T_{12}$ |
| `0x9C` | `DiffMatrix_T21` | `f32` | R/W | Coupled differential matrix element $T_{21}$ |
| `0x9D` | `DiffMatrix_T22` | `f32` | R/W | Coupled differential matrix element $T_{22}$ |
| `0x9E` | `LinkageL1` | `f32` | R/W | Planar four-bar linkage ground frame link length $L_1$ (meters) |
| `0x9F` | `LinkageL2_L4` | `12 bytes` | R/W | Linkage link lengths $[L_2, L_3, L_4]$ (crank, coupler, rocker) |

---

### E. Look-Up Table (LUT) Streaming Interface (`0xA0..0xA5`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0xA0` | `LutMotMin` | `f32` | R/W | Calibrated input domain lower bound (motor radians) |
| `0xA1` | `LutMotMax` | `f32` | R/W | Calibrated input domain upper bound (motor radians) |
| `0xA2` | `LutPoints` | `u16` | RO | Discretized point capacity $N$ of the LUT buffer |
| `0xA3` | `LutPointIndex` | `u16` | R/W | Table index pointer ($0 \le \text{idx} < N$) |
| `0xA4` | `LutPointValue` | `f32` | R/W | Table sample value at current index. **Auto-increments index pointer on write!** |
| `0xA5` | `LutStatus` | `u8` | RO | Monotonicity and boundary validation flag (`0`=Valid, `1`=Non-Monotonic) |

#### Auto-Increment Streaming Burst Writes:

Writing calibration tables of 65 to 257 points individually would incur severe bus latency. The `LutPointValue` (`0xA4`) register automatically increments the internal `LutPointIndex` pointer (`0xA3`) upon every 4-byte float write:

1. Write `0` to `LutPointIndex` (`0xA3`).
2. Stream contiguous 4-byte floats directly to `LutPointValue` (`0xA4`) in a single I2C or SPI write transaction.
3. Every received float is stored at `table[idx]` and `idx` advances by 1 automatically, allowing entire empirical calibration curves to be loaded in milliseconds.

---

### F. Calibration & Flash Persistence (`0xB0..0xB4`)

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0xB0` | `CalibCommand` | `u8` | R/W | Trigger action (`1`=Stall sweep, `2`=Abort, `3`=Save Flash, `4`=Load Flash, `8`=Reset) |
| `0xB1` | `CalibStatus` / `ProbeLimit` | `f32` / `u8` | R/W | Hard-stop search torque limit / Stall state status |
| `0xB2` | `CalibProgress` / `SweepVel` | `f32` / `u8` | R/W | Search sweep velocity (rad/s) / Percentage complete |
| `0xB3` | `CalibError` / `StallThresh` | `f32` / `u8` | R/W | Stall velocity threshold (rad/s) / Error diagnostic code |
| `0xB4` | `FlashStatus` | `u8` | RO | Flash storage validity (`0`=Clean/Valid, `1`=Dirty, `2`=Saved, `3`=Checksum Error) |

---

## 3. Rust Multi-Motor I2C Server Example

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: i2c
scl_pin: PB6
sda_pin: PB7
address: 0x40

[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 1.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_multibus::profile::{multi_motor_profile, refresh_telemetry_multi};
use barefoc_multibus::transport::RegServer;
use barefoc_core::motor::base::{MotorConfig, NullClock};

let clock = NullClock;
let motor0 = MotorConfig::new(&clock);
let motor1 = MotorConfig::new(&clock);

// Initialize 2-motor register map
let map = multi_motor_profile([motor0, motor1]);
let mut server = RegServer::new(map);

// In the high-frequency communication loop:
loop {
    // 1. Refresh telemetry in the register bank from hardware
    refresh_telemetry_multi(server.map_mut());

    // 2. Handle incoming I2C transaction
    // On I2C write: server.on_write(&rx_buffer)?;
    // On I2C read:  server.on_read(req_len, &mut tx_buffer)?;
}
```

---

## 4. Universal Control Table Profile (`control_table_profile`)

For Dynamixel-grade actuators utilizing the 512-byte `ControlTable`, `barefoc-multibus` provides `control_table_profile::<C>()`. This profile maps the registered parameters, enables high-speed burst reads, and binds hardware persistence hooks. Register pointers are **two-byte big-endian addresses** (design D5 of `extended-telemetry-controls`), matching `barefoc-master::I2cTransport`; canonical offsets at `0x180+` are therefore addressable without modulo-256 aliases:

```mermaid
sequenceDiagram
    autonumber
    actor Host as Bus Master (I2C/SPI)
    participant Server as MultiBus RegServer
    participant Table as ControlTable (0x00..0x1FF)
    participant Storage as ConfigStorage / Flash

    Note over Host, Server: Telemetry Burst Read from canonical 0x140
    Host->>Server: Write Pointer [0x01, 0x40] (BE)
    Host->>Server: Read N Bytes
    Server->>Host: ErrorFlags, Pos, Vel, Curr, VBus, Temp

    Note over Host, Storage: Configuration Save (0x123)
    Host->>Server: Write [0x01, 0x23, 0x55] (CMD_SAVE_CONFIG)
    Server->>Table: Store trigger value
    Server->>Storage: Hook executes save_config()
    Storage-->>Server: Ok (Flash committed)
    Server->>Table: Self-clears 0x123 to 0
```

### Profile Features:

1. **Full Range Coverage (`0x00..=0x1FF`)**:
   Exposes EEPROM configuration (`0x00..0xDF`), legacy volatile registers (`0xE0..0x179`) and the extended telemetry tail (`0x180..0x1FF`) at canonical 16-bit offsets. The MOSFET thermal channel remains the legacy alias at `0x142`.

2. **Optimized Telemetry Burst Window (`0x140..0x15F`) & Contiguous Command Block (`0x12C..0x13F`)**:
   - **Command Block (`0x12C..0x13F`)**: `TorqueEnable` (`0x12C`), `OperatingMode` (`0x12D`), 2-byte reserved padding (`0x12E..0x12F`), followed by 4-byte-aligned `GoalPosition` (`0x130`), `GoalVelocity` (`0x134`), `GoalCurrent` (`0x138`), and `GoalVoltage` (`0x13C`). A single 16-byte or 20-byte burst write updates the full command state in one I2C transaction.
   - **Telemetry Burst (`0x140..0x15F`)**: Master controllers use `RegClientI2c::read_register` (combined `I2c::write_read` repeated-START with two-byte big-endian pointer `[0x01, 0x40]`) to read the telemetry block in one transaction:
     - `0x140`: `HardwareErrorStatus` (`u16`)
     - `0x142`: `PresentTemperature` / `PresentTempMosfet` (`u16`)
     - `0x144`: `PresentPosition` (`f32`)
     - `0x148`: `PresentVelocity` (`f32`)
     - `0x14C`: `PresentCurrent` (`f32`)
     - `0x154`: `PresentBusVoltage` (`f32`)
   - **`RegClientI2c` Defaults**: `RegClientI2c<B, const TX_BUF: usize = 32>` stages up to 30 payload bytes per write frame out of the box (covering the 16/20-byte command block and 12-byte UID) and performs reads via `I2c::write_read`.

3. **Autonomous Command Hooks**:
   - **`SaveConfigCommand` (`0x123`)**:
     - Writing `0x55` (`CMD_SAVE_CONFIG`): executes `storage.save_config(&table)` to commit the EEPROM block to flash.
     - Writing `0xAA` (`CMD_FACTORY_RESET`): executes `table.load_factory_defaults()` and overwrites flash.
     - Register automatically self-clears to `0` upon completion.
   - **`RebootCommand` (`0x122`)**:
     - Writing `0xF0` (`CMD_REBOOT_BOOTLOADER`): triggers the `BootloaderHandoff` state machine to disarm PWM and reset into Katapult recovery.

### Rust Usage Example:

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: i2c
scl_pin: PB6
sda_pin: PB7
address: 0x40

[defaults]
node_id: 64
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_multibus::{control_table_profile, ControlTableContext};
use barefoc_multibus::transport::RegServer;
use barefoc_core::control_table::ControlTable;

// The context owns the live Control Table and optional persistence/boot drivers.
let ctx = ControlTableContext::new(ControlTable::new(), None::<()>, None::<()>);

// Create a RegMap bound to the 512-byte Control Table at canonical 16-bit offsets.
let map = control_table_profile(ctx);
let server = RegServer::new(map);
```

---

## 5. Multi-ID Routing & Streaming Servo Protocol

In multi-joint robotics (such as coupled differential wrists or multi-DOF manipulators), multiple joint channels and the composite supervisor board share a single serial bus (RS485, UART, or CAN). `barefoc-multibus` provides multi-ID dispatch and zero-allocation frame parsing to eliminate inter-axis communication skew:

### Multi-ID Router (`MultiIdRouter`)

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: uart
tx_pin: PB6
rx_pin: PB7
bitrate: 1000000

[defaults]
node_id: 64
```

**Rust (`barefoc-core`):**

```rust
use barefoc_multibus::{MultiIdRouter, RouteTarget};

// Board node ID 0x40, Joint 0 -> 1, Joint 1 -> 2
let router = MultiIdRouter::new(0x40, [1, 2, 3, 4]);

assert_eq!(router.resolve(0xFE), RouteTarget::Broadcast);
assert_eq!(router.resolve(0x40), RouteTarget::Board);
assert_eq!(router.resolve(1), RouteTarget::Joint(0));
assert_eq!(router.resolve(2), RouteTarget::Joint(1));
assert_eq!(router.resolve(99), RouteTarget::Ignore);
```

### Streaming Zero-Allocation Parser & Atomic `SYNC_WRITE`

The `StreamingServoParser` ingests incoming bytes one by one without dynamic memory allocation, parsing Dynamixel Protocol 1.0, Feetech STS, and Dynamixel Protocol 2.0 frames.

When a `SYNC_WRITE` (`0x83`) frame arrives on the bus, `parse_sync_write_setpoints` or `apply_sync_write_to_assembly` resolves all targeting joints and applies position setpoints directly to `ActuatorAssembly` in a single atomic pass, eliminating phase delay across coupled kinematic axes:

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: uart
tx_pin: PB6
rx_pin: PB7
bitrate: 1000000

[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear

[kinematics j1]
type: 1dof
motor: 1
sensor: 1
transmission: linear_gear

[kinematics j2]
type: 1dof
motor: 2
sensor: 2
transmission: linear_gear

[kinematics j3]
type: 1dof
motor: 3
sensor: 3
transmission: linear_gear
```

**Rust (`barefoc-core`):**

```rust
use barefoc_multibus::{StreamingServoParser, MultiIdRouter, apply_sync_write_to_assembly};
use barefoc_core::kinematics::ActuatorAssembly;

let router = MultiIdRouter::new(0x40, [1, 2, 3, 4]);
let mut assembly = ActuatorAssembly::<4, 4>::new();
let mut parser = StreamingServoParser::<128>::new();

// In serial RX byte loop:
if let Some(packet) = parser.parse_byte(rx_byte) {
    if packet.instruction == barefoc_multibus::INST_SYNC_WRITE {
        apply_sync_write_to_assembly(&packet, &router, &mut assembly);
    }
}
```

---

## 5. MultiBus to Control Table Synchronization & Flash Persistence

The live runner state is a `barefoc_core::kinematics::DcRunnerState<N, S, K>`. The firmware's board-level `SharedServoState` newtype is constructed only at the MultiBus boundary (`build_multibus_map`) so it can implement `RegisterBridge`; after a host write phase, `SharedServoState::copy_rw_from` copies the writable fields back into the core state while preserving read-only telemetry.

In the [Flash Once and Play Architecture](/platforms/flash_once_play/), live parameter modifications written to `SHARED_DC` via MultiBus (such as PID gains `AngPidP`, velocity limits `VelocityLimit`, voltage limits `VoltageLimit`, and homing offsets) are continuously synchronized into `SHARED_CONTROL_TABLE`.

### Flash Persistence Trigger (`0x123`)
When an external host controller issues command `0x55` to register `0x123` (`SaveConfigCommand`), the runtime table synchronizer commits the entire synchronized Control Table state into non-volatile Flash Bank 2 ping-pong Sectors 14 & 15. The register self-clears upon completion, guaranteeing that user tuning parameters persist across subsequent power cycles.

---

## 6. 4-Byte Aligned Profile Layout & Unified Safety Supervisor

`simplefoc_profile` and `multi_motor_profile` place every `RegisterId` on a strict 4-byte-aligned, non-overlapping `u16` byte offset via `RegisterId::aligned_offset()` / `barefoc_multibus::reg_offset(id)` inside a 640-byte `RegMap` (`160` max entries). Profile builders assert on `RegMap::add_register` so overlapping or out-of-capacity descriptors never drop silently.

- **Safety & Calibration Registers Exposed**: `MinPositionLimit` (`0x57`), `MaxPositionLimit` (`0x58`), `StallTimeoutMs` (`0x59`), `HardwareErrorStatus` (`0x5A`, RO), `PresentBusVoltage` (`0x5B`, RO), `PresentTemperature` (`0x5C`, RO), `CalibCommand` (`0xB0`), `REG_SAVE_CONFIG`, and `REG_COUPLING_MASK` (`0xE3`).
- **Runtime Sensor & Bus Registers Exposed**: `SensorBusFreqHz` (`0xB5`, `u32` R/W), `SensorRange` (`0xB6`, `u8` R/W), `SensorAveraging` (`0xB7`, `u8` R/W), `SensorCrcEnable` (`0xB8`, `u8` R/W), and `SensorFaultStatus` (`0xB9`, `u8` RO), persisted across power cycles in `ControlTable` EEPROM (`0x54..0x5A`) via `SaveConfig`.

---

## 7. Multi-Servo I3C Bus Addressing & Selective OTA

When multiple `FishyServo` nodes share a single MIPI I3C bus, each STM32H5 target (`Stm32I3cTarget` in `barefoc-stm32::bus_target_i3c` and `bareBoot`) derives its 48-bit Provisional ID (`I3C2_EPIDR`) from the full 16-bit XOR mix of the MCU's 96-bit factory UID:

```rust
let epidr = (0x0114 << 17) | ((uid0 ^ uid1 ^ uid2) & 0xFFFF);
```

This matches `bareBoot`'s `I3C2_EPIDR` encoding and reduces `ENTDAA` arbitration collisions across servos from 1/16 to 1/65,536.

### Bus Discovery & Target Selection

Host tooling (`bareBoot/host/scripts/flash_app_over_i3c_usb.py` and `FishyServo/test-scripts/benchmark_fishyservo_i3c.py`) supports:
- `--scan`: Issues `RSTDAA` followed by sequential `ENTDAA` assignments starting at `0x40` until no unassigned targets remain, printing each target's dynamic address, 48-bit `provisional_id`, `BCR`, and `DCR`.
- `--addr <hex>`: Targets a specific dynamic address (e.g. `--addr 0x41`).
- `--pid <hex>`: Scans the bus and selects the target matching the 48-bit `provisional_id` (exact or prefix match, case-insensitive).

### Selective Single-Servo OTA Flashing

To flash one servo on a populated bus without disturbing sibling servos, `flash_app_over_i3c_usb.py --addr <hex>` or `--pid <hex>`:
1. Sends a unicast `0xF0` reboot strobe over I3C SDR (`private_write`) only to the selected target's dynamic address.
2. Skips `RSTDAA` so all other servos retain their active dynamic addresses.
3. Runs `ENTDAA` to assign a dynamic address to the rebooted `bareBoot` target and streams the firmware update to that node alone.

### Native I2C Static Addressing (Alternative Host Bus)

When `[communication host_bus] protocol: i2c` / `peripheral: I2C2` is selected instead (`PB3`/`PB4` AF8, shared with `I3C2` AF3), the MultiBus target is `Stm32I2cTarget` rather than `Stm32I3cTarget`. There is no `RSTDAA`/`ENTDAA` discovery step: each joint binds a **static 7-bit address** (`0x08..=0x77`, e.g. `0x20` Board A and `0x21` Board B) held in BareBoot's `BBADDR01` flash slot and patched per board with `flash_bareboot_swd.py --addr`. `I2C2_EV` / `I2C2_ER` ISRs service the same control table and decode the `0xF0` bootloader strobe only when the transaction is addressed to that node. BareBoot passes `node_id` + `BUS_TYPE_I2C` through `SoftResetMailbox` before `JumpToApp`; BareFOC under `#[cfg(bus_i2c)]` persists the address to `H5FlashStorage` and binds it directly on cold boot / brownout. See [I2C Target](/bareboot/protocols/i2c/) and [Bootloader](/platforms/bootloader/).

- **R/W Bridge Seeding (`sync_rw_from_bridge` / `sync_rw_from_bridge_multi`)**: Both `simplefoc_profile` and `multi_motor_profile` seed all R/W `RegMap` slots from `RegisterBridge::read_reg()` upon construction, and `refresh_telemetry_multi` re-seeds R/W slots whenever `MotorSelect` changes so host reads always reflect live firmware state from boot without prior host writes.
- **Unified `SafetySupervisor` (`bareFOC::safety`)**: Evaluates soft travel limits (pre-drive clamping), kinematic stall with startup/reversal breakaway grace (distinguishing heavy moving loads from hard-stop/gear-slip stalls), enable-edge target step guard (`max_enable_step_rad`), single-tick angle jump guard (`max_angle_jump_rad`, disarming with `SENSOR_FAULT`), sustained wrong-direction runaway guard (`runaway_timeout_ms`), `I²t` + instantaneous overcurrent, bus-voltage derating, `OVERVOLTAGE`/`UNDERVOLTAGE`/`OVERHEAT` disarm, `DRIVER_FAULT`, `SENSOR_FAULT` (`SensorStatus`), stepper `DESYNC`, and host `COMM_TIMEOUT` watchdog in `O(1)` per 1 kHz tick.
- **Sensor Sample Validation (`Sensor::update`)**: `Sensor::update()` rejects non-finite (`NaN`/infinite), out-of-`[0, 2π)`, and faulted (`SensorStatus != Ok`) samples before updating `angle_prev` or `full_rotations`, preventing transient bus glitches from corrupting multi-turn wrap counts.

### Unified Sensor Bus Passthrough Proxy (`SensorProxy*`)

`RegisterId` exposes a safety-gated 1-shot sensor bus passthrough proxy (`I2C = 0`, `SPI/SSI = 1`, `UART = 2`) over MultiBus:

| Register | ID | Byte Offset | Type | Access | Description |
|---|---|---|---|---|---|
| `SensorProxyBus` | `0xDA` | `0x2B0` (`688`) | `u8` | R/W | Bus selector (`0 = I2C`, `1 = SPI/SSI`, `2 = UART`) |
| `SensorProxyTarget` | `0xDB` | `0x2B4` (`692`) | `u8` | R/W | 7-bit I2C address, SPI CS slot `0..3`, or UART channel |
| `SensorProxyTxLen` | `0xDC` | `0x2B8` (`696`) | `u8` | R/W | TX byte length (`0..=16`) |
| `SensorProxyRxLen` | `0xDD` | `0x2BC` (`700`) | `u8` | R/W | RX byte length (`0..=16`) |
| `SensorProxyData` | `0xDE` | `0x2C0` (`704`) | `[u8; 16]` | R/W | Shared TX/RX payload buffer |
| `SensorProxyCmd` | `0xDF` | `0x2D0` (`720`) | `u8` | R/W | `1 = transfer`, `2 = write`, `3 = read` (self-clears to `0`) |
| `SensorProxyStatus` | `0xE0` | `0x2D4` (`724`) | `u8` | RO | `0 = ok`, `1 = busy`, `2 = bus_err/nak`, `3 = unsupported_bus`, `4 = motors_armed` |

If any motor is armed when `SensorProxyCmd` is triggered, the runner rejects the transaction with `SensorProxyStatus = 4` (`motors_armed`) and self-clears `SensorProxyCmd` without touching the bus.

### Live TMAG5273 Magnetic Flux Telemetry (`SensorMag*`)

| Register | ID | Byte Offset | Type | Access | Description |
|---|---|---|---|---|---|
| `SensorMagX` | `0xE1` | `0x2D8` (`728`) | `f32` | RO | Active sensor $B_x$ in mT |
| `SensorMagY` | `0xE2` | `0x2DC` (`732`) | `f32` | RO | Active sensor $B_y$ in mT |
| `SensorMagZ` | `0xE3` | `0x2E0` (`736`) | `f32` | RO | Active sensor $B_z$ in mT |
| `SensorMagNorm` | `0xE4` | `0x2E4` (`740`) | `f32` | RO | Magnitude $\|\mathbf{B}\| = \sqrt{B_x^2 + B_y^2 + B_z^2}$ in mT |

### 1D Sensor Linearization LUT (`0x03C0..=0x03CF`)

Operates on the motor selected by `MB_MOTOR_SELECT` (`0x0158`). Supports up to 16 `(raw_rad, mech_rad)` calibration knots for off-axis / non-linear magnetic sensors (e.g. side-shaft TMAG5273), applied before `zero_offset` in the sensor pipeline.

| Register | Byte Offset | Type | Access | Description |
|---|---|---|---|---|
| `MB_SENSOR_LUT_CTRL` | `0x03C0` | `u8` | R/W | Command strobe: `0x01` = clear + disable, `0x02` = commit knot `(INDEX, RAW, MECH)`, `0x03` = enable, `0x04` = disable, `0x05` = `wrap_2pi` on, `0x06` = `wrap_2pi` off |
| `MB_SENSOR_LUT_FLAGS` | `0x03C1` | `u8` | RO | Bitfield: bit 0 = `enabled`, bit 1 = `wrap_2pi` |
| `MB_SENSOR_LUT_LEN` | `0x03C2` | `u8` | RO | Valid knot count (`0..=16`) |
| `MB_SENSOR_LUT_INDEX` | `0x03C3` | `u8` | R/W | Active knot index selector (`0..=15`) |
| `MB_SENSOR_LUT_RAW` | `0x03C4` | `f32` | R/W | Raw sensor angle (rad) for knot `INDEX` |
| `MB_SENSOR_LUT_MECH` | `0x03C8` | `f32` | R/W | True mechanical angle (rad) for knot `INDEX` |
| `MB_RAW_ANGLE` | `0x03CC` | `f32` | RO | Unlinearized raw sensor angle (rad) before LUT and `zero_offset` |
| `MB_REBOOT_APP` (`REG_REBOOT_APP`) | `0x03D0` | `u8` | R/W | Write `0xA5` (`CMD_REBOOT_APP`) to disarm motors, clear any BareBoot bootloader request mailbox (`REQUEST_APP`), and soft-reset straight back into the application (NOT bootloader). Self-clears to `0`. |

### Downstream I2C Sensor Passthrough Proxy (`0x03D4..=0x03E3`)

Pinned MultiBus register window exposing `barefoc_core::execute_sensor_proxy` on `SENSOR_PROXY_BUS_I2C` (`0`) so hosts can read, write, or probe any device on the downstream I2C sensor bus without modifying sensor slots (all motors must be disarmed, otherwise status returns `4 = motors_armed`):

| Register | Byte Offset | Type | Access | Description |
|---|---|---|---|---|
| `REG_I2C_PROXY_CMD` (`MB_I2C_PROXY_CMD`) | `0x03D4` | `u8` | R/W | `0` = none, `1` = transfer (`write_read`), `2` = write, `3` = read (matches `SENSOR_PROXY_CMD_*`). Self-clears to `0`. |
| `REG_I2C_PROXY_STATUS` (`MB_I2C_PROXY_STATUS`) | `0x03D5` | `u8` | RO | `0` = OK, `1` = busy, `2` = bus_err / NACK, `3` = unsupported_bus, `4` = motors_armed (matches `SENSOR_PROXY_STATUS_*`). |
| `REG_I2C_PROXY_ADDR` (`MB_I2C_PROXY_ADDR`) | `0x03D6` | `u8` | R/W | 7-bit downstream I2C address (`0x08..=0x7F`). |
| `REG_I2C_PROXY_LEN` (`MB_I2C_PROXY_LEN`) | `0x03D7` | `u8` | R/W | Payload length (`0..=8`, clamped to 8 bytes). |
| `REG_I2C_PROXY_REG` (`MB_I2C_PROXY_REG`) | `0x03D8` | `u8` | R/W | Sensor register byte (sent first for `transfer` and `write`). |
| `REG_I2C_PROXY_DATA` (`MB_I2C_PROXY_DATA`) | `0x03DC..=0x03E3` | `[u8; 8]` | R/W | TX bytes on write (`[REG, DATA[0..LEN]]`); RX bytes populated after read/transfer. |

**Typical sequence (disarmed):**
1. Write 7-bit address to `0x03D6`, length (`0..=8`) to `0x03D7`, register byte to `0x03D8` (and TX bytes to `0x03DC` for `write`).
2. Write `1` (`transfer`), `2` (`write`), or `3` (`read`) to `0x03D4` (`CMD` self-clears to `0`; `STATUS` transitions to `1` busy).
3. Poll `0x03D5` until `!= 1`; on `0` (`OK`), read `LEN` bytes from `0x03DC`.

> **Host MCP Helper:** `bareconfig-mcp` exposes this register sequence as the **`bareconfig_i2c_proxy`** tool (backed by `WorkbenchSession::i2c_proxy` in `bareconfig-core`), accepting `node_id`, `cmd` (`"transfer"` | `"write"` | `"read"`, default `"transfer"`), `i2c_addr` (`0x08..=0x7F`), `reg` (default `0`), `len` (`0..=8`, default `1`), and optional `data` bytes for writes.

### Two-Mode Zero Position Command (`0x03E4`)

Operates on the motor selected by `MB_MOTOR_SELECT` (`0x0158`). Self-clears to `0` after queuing.

| Register | Byte Offset | Type | Access | Description |
|---|---|---|---|---|
| `REG_SET_ZERO_CMD` (`MB_SET_ZERO_CMD`) | `0x03E4` | `u8` | R/W | `0` = idle / no-op, `1` = manual zero (*Set Zero Here*), `2` = midpoint zero (*Center Between Limits*). Self-clears to `0`. |

- **Mode `1` (`CMD_SET_ZERO_MANUAL` — Set Zero Here):** Captures the selected motor's current linearized shaft angle (after `SensorLut1D`, before `zero_offset`) into `zero_offset`. If existing soft limits are valid (`min_position_limit < max_position_limit` and finite), both limits and the active `target` are shifted by `old_zero - new_zero` so physical hard stops stay fixed in world coordinates.
- **Mode `2` (`CMD_SET_ZERO_MIDPOINT` — Center Between Limits):** Requires valid soft limits (`min_position_limit < max_position_limit` and finite). Advances `zero_offset` by `(min + max) * 0.5` and re-centers soft limits symmetrically to `[-half_span, +half_span]` where `half_span = (max - min) * 0.5`. Returns a no-op if limits are equal, inverted, or non-finite.

> **Host MCP Helper:** `bareconfig-mcp` exposes this command as **`bareconfig_set_zero`** (`node_id`, `motor_slot`, `mode`: `"manual"` | `"midpoint"`, optional `save_nvm`), backed by `WorkbenchSession::set_zero_position` in `bareconfig-core`.

Persist updated LUT tables to Flash NVM (Sector 14/15 `SLUT` binary codec) by writing `0x55` to `MB_SAVE_CONFIG` (`0x0370`).

### Runtime Sensor Hot-Rebind

When **all motors are disarmed**, modifying `Sensor{0..3}Type`, `Sensor{0..3}BusAddr`, or `REG_SENSOR_MAP` (`0x0378`) triggers the DC runner to rebuild the affected sensor slot(s) live (both blocking and async DMA paths), re-link them into the corresponding motors, reset `mag_xyz` and `TMAG_DETECTED`, and avoid requiring a power cycle. If any motor is armed, the rebind is deferred until all motors are disarmed.

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: i3c
bootloader: true
scl_pin: PB3
sda_pin: PB4
bitrate: 1000000
address: 0x40
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_multibus::{RegMap, simplefoc_profile};

let map = RegMap::new(simplefoc_profile(&mut bridge));
```

---

## 8. `MultiBusTarget` / `BusServiceOutcome`

`barefoc-multibus` also defines a hardware-agnostic target interface (`barefoc_multibus::{MultiBusTarget, BusServiceOutcome}`, feature-gated by `control-table`) so runners can poll an I2C, I3C, or SPI target transport without importing chip-specific `barefoc_stm32` types:

```rust
pub trait MultiBusTarget {
    /// Poll once; non-blocking (Idle when no event is pending).
    fn poll_service(&mut self, table: &mut ControlTable) -> BusServiceOutcome;

    /// Arm the bootloader strobe hook (default no-op).
    fn enable_bootloader(&mut self, _target: BootTarget) {}
    fn disable_bootloader(&mut self) {}
}
```

`BusServiceOutcome` canonicalises the differing native outcome enums of the STM32 targets:

| Variant | Fields | Meaning |
|---|---|---|
| `Idle` | — | No bus event pending |
| `WritePhase` | `bytes: usize` | Payload bytes applied to the table after the pointer latch |
| `ReadPhase` | `requested: usize`, `delivered: usize` | Read served; requested vs delivered byte counts |
| `WriteRejected` | `bytes: usize` | Unmapped register, read-only, or width mismatch |
| `Error` | — | Bus driver error |

```rust,no_run
use barefoc_multibus::{MultiBusTarget, BusServiceOutcome};

fn comms_tick<T: MultiBusTarget>(target: &mut T, table: &mut barefoc_core::ControlTable) {
    match target.poll_service(table) {
        BusServiceOutcome::Idle => {}
        BusServiceOutcome::WritePhase { bytes } => {}
        BusServiceOutcome::ReadPhase { requested, delivered } => {}
        BusServiceOutcome::WriteRejected { bytes } => {}
        BusServiceOutcome::Error => {}
    }
}
```

The trait is implemented in `barefoc-stm32/src/portability.rs` for `Stm32I2cTarget`, `Stm32I3cTarget`, and `Stm32SpiTarget`. See [HAL Portability Traits](/platforms/hal_portability_traits/#6-multibustarget) for the full description and relationship diagram.

## Reusable Staging & Hook Helpers

To keep board firmware runners thin and host-testable, `barefoc-multibus` exposes portable `#![no_std]` bridge helpers:

- **`barefoc_multibus::sensor_lut_bridge::SensorLutStaging`**: Per-motor 1-D sensor LUT staging buffer, finite-value validation, index clamping, and `REG_SENSOR_LUT_CTRL` command execution.
- **`barefoc_multibus::proxy_bridge::I2cProxyStaging`**: Accumulates `REG_I2C_PROXY_{ADDR,LEN,REG,DATA}` writes and produces `barefoc_core::SensorProxyRequest` frames (`TRANSFER`, `WRITE`, `READ`).
- **`barefoc_stm32::stm32h5::comms_runner_macro::stm32_define_comms_runner!`** / **`barefoc_stm32::stm32h5::dc_runner_macro::stm32_define_dc_only_runner!`** / **`barefoc_stm32::runner_macros`**: Houses the concrete STM32 Embassy runner bodies extracted verbatim from `bareFOC/src/runners/{comms,foc,motor_channel}.rs` so the `.cfg`-driven firmware crate stays a ~1,025-line thin orchestration shell while preserving `#[inline(never)]` stack boundaries, `#[interrupt]` vectors, and `BASEPRI=0x10` locks.
- **`barefoc_multibus::hooks`**: Zero-alloc `parse_pin_label`, write-hook decoders (`apply_name_write`, `apply_angle_planes_write`, `apply_mag_ranges_write`, `sensor_slot_control_table_offset`, `validate_coupling_mask_write`, `decode_sensor_map_write`), in-place `seed_extended_profile_registers` (`#[inline(never)]`), `ExtendedProfileHooks` / `register_extended_profile_hooks` (`#[inline(never)]`), `compute_slot_supported_masks`, snapshot/routing helpers (`extract_scan_records`, `should_sync_lut_staged`, `read_ro_register_bytes`, `seed_slot_supported_masks_from_table`), and the full chunked telemetry orchestrator (`TargetSyncHost`, `SyncDirtyFlags`, `LutMetadataSnapshot`, `sync_telemetry_all_chunked`) designed to yield between short `BASEPRI`-masked windows on high-speed I2C targets.

### Per-Slot Sensor Range Register (`REG_SENSOR_MAG_RANGES`, `0x036C`)

| Offset | Size | Access | Description |
|---|---|---|---|
| `0x036C..=0x036F` | 4 B | RW | Per-slot TMAG5273 magnetic range `[S0, S1, S2, S3]`: bit 0 = `Z_RANGE`, bit 1 = `X_Y_RANGE` (`0` = `Range::Low`, `1` = `Range::High`; reserved bits `[7:2]` masked). Default `0x03` (`High/High`). Persisted in Sector 15 NVM (`REG_SENSOR0..3_MAG_RANGE`, `0x34..=0x37`). |

### Per-Motor Disable Mode Register (`REG_DISABLE_MODES`, `0x03F0`)

| Offset | Size | Access | Description |
|---|---|---|---|
| `0x03F0..=0x03F3` | 4 B | RW | Per-motor disable output mode `[M0, M1, M2, M3]`: `0` = **Coast** (Hi-Z / freewheeling, default), `1` = **Brake** (slow-decay low-side short-brake, e.g. `IN1=1, IN2=1` on DRV8411A). Unknown values and erased flash (`0xFF`) clamp to `0` (`Coast`). Persisted in Sector 15 NVM (`REG_MOTOR0..3_DISABLE_MODE`, `0x38..=0x3B`). |

- **Boot-up state**: Immediately at boot, each motor is placed into its saved NVM disable mode (`Coast` or `Brake`).
- **Live switching while disabled**: Writing `REG_DISABLE_MODES` while a motor is already disarmed (and **not** fault-disarmed) applies the new output state (`Coast` or `Brake`) immediately on the next control tick.
- **Safety invariant**: Whenever a `SafetySupervisor` fault disarm fires (`safety_out.disarm`), the firmware **always** forces **Coast (Hi-Z)** regardless of `REG_DISABLE_MODES`. Brake mode is applied only on normal host disable (`!enabled`).



