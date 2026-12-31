---
layout: default
title: "Memory Map"
parent: "Control Table"
nav_order: 1
permalink: /communication/control_table/memory_map/
---

# Memory Map

This page documents the core 384-byte register layout (`0x00..0x17F`) — comprising the non-volatile EEPROM configuration area (`0x00..0xDF`) and the primary volatile RAM area (`0xE0..0x17F`) — along with multi-axis management and cold-boot hydration. For the upper `0x180..0x1FF` expansion, see [Extended Telemetry (0x180..0x1FF)](/communication/control_table/extended_telemetry/).

---

## 1. Non-Volatile EEPROM Section (`0x00` – `0xDF`)

### A. Board & Protocol Identification (`0x00` – `0x1F`)

| Offset | Register Name | Data Type | Access | Default | Unit | Description |
|:---:|---|---|:---:|:---:|:---:|---|
| `0x00` | `ModelNumber` | `u16` | RO | `0x0503` | – | Hardware actuator model code |
| `0x02` | `FirmwareVersion` | `u8` | RO | `0x01` | – | Application firmware release version |
| `0x03` | `ProtocolVersion` | `u8` | RO | `0x02` | – | Supported communication protocol revision |
| `0x04` | `HardwareUid` | `[u8; 12]`| RO | Factory | – | 96-bit silicon unique electronic signature |
| `0x06` | `NodeId` | `u8` | R/W | `0x40` | – | Device bus target address (`NODE_ID`) |
| `0x0B` | `CmdRebootBootloader` | `u8` | R/W | `0x00` | – | Writing `0x01` sets mailbox token `0x5984E3FA6CA1589B` & triggers BareBoot reset |
| `0x0C` | `CmdRunCalibration` | `u8` | R/W | `0x00` | – | Writing `0x01` initiates guided non-blocking calibration state machine |
| `0x0D` | `CmdScanSensors` | `u8` | R/W | `0x00` | – | Writing `0x01` triggers on-demand sensor bus discovery without modifying motor assignments |
| `0x10` | `BoardNodeId` | `u8` | R/W | `0x40` | – | Primary bus device address alias (`REG_BOARD_NODE_ID`) |
| `0x11` | `BoardName` | `str (15B)`| R/W | `""` | – | User-configurable board node name (null-padded UTF-8, `0x11..0x1F`) |

### B. Joint Identity Slots (`0x20` – `0x5F`)

| Offset | Register Name | Data Type | Access | Default | Unit | Description |
|:---:|---|---|:---:|:---:|:---:|---|
| `0x20` | `Joint0Addr` | `u8` | R/W | `0` | – | Joint 0 servo communication address (0..127) |
| `0x21` | `Joint0Name` | `str (15B)`| R/W | `""` | – | Joint 0 kinematic name (null-padded UTF-8) |
| `0x24` | `CalibrationVoltage` | `f32` | R/W | `1.5` | V | Safety voltage clamp during electrical alignment (`CALIBRATION_VOLTAGE`) |
| `0x25` | `CalibrationValid` | `u8` | R/W | `0` | – | Status flag (`0x01` once calibrated and locked) |
| `0x30` | `Joint1Addr` | `u8` | R/W | `1` | – | Joint 1 servo communication address (0..127) |
| `0x31` | `Joint1Name` | `str (15B)`| R/W | `""` | – | Joint 1 kinematic name (null-padded UTF-8) |
| `0x40` | `Joint2Addr` | `u8` | R/W | `2` | – | Joint 2 servo communication address (0..127) |
| `0x41` | `Joint2Name` | `str (15B)`| R/W | `""` | – | Joint 2 kinematic name (null-padded UTF-8) |
| `0x44..0x47` | `Sensor0..3BusAddr` | `4 x u8` | R/W | `0` | – | Per-slot 7-bit I2C address or SPI CS index (`REG_SENSOR0_BUS_ADDR..REG_SENSOR3_BUS_ADDR`) |
| `0x48` | `KpVelocity` | `f32` | R/W | `0.5` | – | Velocity loop proportional gain Kp (takes effect next control cycle) |
| `0x50` | `Joint3Addr` | `u8` | R/W | `3` | – | Joint 3 servo communication address (0..127) |
| `0x51` | `Joint3Name` | `str (15B)`| R/W | `""` | – | Joint 3 kinematic name (null-padded UTF-8) |

### C. Linear 4-Axis Motor Bank (`0x60` – `0xDF`)

The Motor Bank provides four dedicated 32-byte slots (`0x20` bytes each) storing physical motor and sensor calibration constants for multi-axis modules:

| Motor Index | Address Range | Slot Base Constant |
|:---:|:---:|---|
| **Motor 0** | `0x60` – `0x7F` | `REG_MOTOR0_BASE` (`0x60`) |
| **Motor 1** | `0x80` – `0x9F` | `REG_MOTOR1_BASE` (`0x80`) |
| **Motor 2** | `0xA0` – `0xBF` | `REG_MOTOR2_BASE` (`0xA0`) |
| **Motor 3** | `0xC0` – `0xDF` | `REG_MOTOR3_BASE` (`0xC0`) |

Each motor slot implements an identical internal layout relative to its slot base:

| Relative Offset | Register Name | Data Type | Access | Default | Unit | Description |
|:---:|---|---|:---:|:---:|:---:|---|
| `+0x00` | `REG_MOTORx_POLE_PAIRS` | `u16` | R/W | `7` | – | Motor pole pair count ($p$) |
| `+0x02` | `REG_MOTORx_PHASE_RESISTANCE` | `f32` | R/W | `0.0` | $\Omega$ | Measured stator phase winding resistance |
| `+0x06` | `REG_MOTORx_PHASE_INDUCTANCE` | `f32` | R/W | `0.0` | $\text{H}$ | Measured stator phase winding inductance |
| `+0x0A` | `REG_MOTORx_KV_RATING` | `f32` | R/W | `0.0` | $\text{rpm/V}$ | Motor velocity constant rating |
| `+0x0E` | `REG_MOTORx_ZERO_ELECTRIC_ANGLE` | `f32` | R/W | `NaN` | rad | Zero electrical angle offset $\theta_{e,0}$ |
| `+0x12` | `REG_MOTORx_SENSOR_DIRECTION` | `u8` | R/W | `0` (Unknown) | – | Sensor rotation direction (`0`=Unknown, `1`=CW, `2`=CCW) |
| `+0x13` | `REG_MOTORx_SENSOR_TYPE` | `u8` | R/W | `0` | – | Hardware sensor peripheral type code (see Sensor Type Selection Matrix below) |
| `+0x14` | `REG_MOTORx_VOLTAGE_ALIGN` | `f32` | R/W | `3.0` | V | D-axis alignment test voltage |
| `+0x18` | `REG_MOTORx_HOMING_OFFSET` | `f32` | R/W | `0.0` | rad | Mechanical zero reference offset |
| `+0x1C` | `REG_MOTORx_CURRENT_OFFSET_A` | `f32` | R/W | `0.0` | A | Phase A current shunt analog offset |

> Note: Phase B current offsets live outside the full 32-byte motor slot in extended non-overlapping space (`REG_MOTOR_CURRENT_OFFSET_B_BASE` = `0x310..0x320`, 4 × `f32`, backed by `ControlTable`'s `motor_current_offset_b` sidecar). Similarly, `REG_HARDWARE_UID` (`0x304..0x310`), `REG_VEL_D_GAIN` (`0x320`), `REG_CURRENT_P/I/D_GAIN` (`0x324..0x32C`), and `REG_JOINT_TARGET_BASE` (`0x330..0x340`) live in extended non-overlapping space, and `REG_CALIB_CMD` lives at `0x1D7`.

#### Sensor Type Selection Matrix (`REG_SENSOR0_TYPE..REG_SENSOR3_TYPE` / `REG_MOTORx_SENSOR_TYPE`)

Driven by `UniversalSensor::build_from_control_table()` and `SensorType`, the per-slot sensor type code dynamically selects the position feedback source without requiring firmware recompilation (constrained by `Sensor{0..3}SupportedMask` at `0x230..0x23C`, where bit 15 `0x8000` locks onboard fixed slots):

- `0` (`None`): No sensor / auto-detect fallback.
- `1` (`Virtual`): Virtual dummy sensor for open-loop diagnostics.
- `2` (`Tmag5273`): TI TMAG5273 3D Hall-effect sensor over I2C (default `0x35`).
- `3` (`As5600`): ams AS5600 12-bit magnetic encoder over I2C (default `0x36`).
- `4` (`As5048b`): ams AS5048B 14-bit magnetic encoder over I2C (default `0x40`).
- `5` (`Mt6701`): MagnTek MT6701 14-bit magnetic encoder over SPI/SSI.
- `6` (`As5047p`): ams AS5047P 14-bit magnetic encoder over SPI.
- `7` (`As5048a`): ams AS5048A 14-bit magnetic encoder over SPI.
- `8` (`Ma730`): MPS MA730 14-bit magnetic encoder over SPI.
- `9` (`GenericSsi`): Generic binary/Gray-code SSI encoder over SPI/SSI.
- `10` (`Qei`): Quadrature Encoder Interface via hardware timer (ABZ pins).
- `11` (`Hall`): 3-phase Hall-effect sensors (GPIO pins).

---

## 2. Volatile RAM Section (`0xE0` – `0x17F`)

### A. Operating Configuration & Limits (`0xE0` – `0x11F`)

| Offset | Register Name | Data Type | Access | Default | Unit | Description |
|:---:|---|---|:---:|:---:|:---:|---|
| `0xE0` | `CmdApplyConfig` | `u8` | WO | `0` | – | Write `0x01` to transactionally apply the staged profile: firmware validates the whole table and, on success, commits atomically at the next safe tick and increments `ConfigGeneration` (`0x1FC`). Previously reserved (legacy `OperatingMode` moved to `0x12D`); see §5 |
| `0xE1` | `SecondaryId` | `u8` | R/W | `0xFD` | – | Secondary / group broadcast address |
| `0xE2` | *(reserved)* | `u8` | – | – | – | Reserved (legacy topology register removed) |
| `0xE3` | `CouplingMask` | `u8` | R/W | `0x00` | – | 2-DOF coupling: bit `0x01` = motors `(0,1)`, `0x02` = motors `(2,3)`, `0x04` = motors `(1,2)` |
| `0xE4` | `HomingOffset` | `f32` | R/W | `0.0` | rad | Zero reference mechanical offset |
| `0xE8` | `CurrentLimit` | `f32` | R/W | `1.5` | A | Maximum continuous phase current |
| `0xEC` | `AccelerationLimit` | `f32` | R/W | `50.0` | $\text{rad/s}^2$ | Maximum profile trajectory acceleration |
| `0xF0` | `VelocityLimit` | `f32` | R/W | `25.0` | rad/s | Maximum permitted shaft velocity |
| `0xF4` | `MinPositionLimit` | `f32` | R/W | $-\pi$ | rad | Software travel floor |
| `0xF8` | `MaxPositionLimit` | `f32` | R/W | $+\pi$ | rad | Software travel ceiling |
| `0xFC` | `VoltageLimit` | `f32` | R/W | `5.0` | V | Maximum inverter bridge drive voltage |
| `0x100` | `TemperatureLimit` | `f32` | R/W | `75.0` | °C | Thermal shutdown trip threshold; alias of `TempLimitMosfet` |
| `0x104` | `MinBusVoltage` | `f32` | R/W | `3.0` | V | Undervoltage detection threshold |
| `0x108` | `MaxBusVoltage` | `f32` | R/W | `7.0` | V | Overvoltage protection trip threshold |
| `0x10C` | `PositionPGain` | `f32` | R/W | `20.0` | – | Position closed-loop proportional gain |
| `0x110` | `PositionIGain` | `f32` | R/W | `0.0` | – | Position closed-loop integral gain |
| `0x114` | `PositionDGain` | `f32` | R/W | `0.1` | – | Position closed-loop derivative gain |
| `0x118` | `VelocityPGain` | `f32` | R/W | `0.5` | – | Velocity closed-loop proportional gain |
| `0x11C` | `VelocityIGain` | `f32` | R/W | `10.0` | – | Velocity closed-loop integral gain |

### B. Execution Controls & Telemetry (`0x120` – `0x17F`)

| Offset | Register Name | Data Type | Access | Default | Unit | Description |
|:---:|---|---|:---:|:---:|:---:|---|
| `0x120` | `LedStatus` | `u8` | R/W | `0` | – | User LED indicator state |
| `0x121` | `StatusReturnLevel` | `u8` | R/W | `2` | – | Response verbosity level |
| `0x122` | `RebootCommand` | `u8` | WO | `0` | – | Write `0xF0` to enter Katapult bootloader |
| `0x123` | `SaveConfigCommand` | `u8` | WO | `0` | – | Write `0x55` to save EEPROM; write `0xAA` for factory reset |
| `0x124` | `ProfileVelocity` | `f32` | R/W | `10.0` | rad/s | Trajectory generator peak cruise velocity |
| `0x128` | `ProfileAcceleration` | `f32` | R/W | `25.0` | $\text{rad/s}^2$ | Trajectory generator profile acceleration |
| `0x12C` | `TorqueEnable` | `u8` | R/W | `0` | – | Motor enable state (`0`=Coast/Disarm, `1`=Armed); start of contiguous command block |
| `0x12D` | `OperatingMode` | `u8` | R/W | `2` (Position) | – | Active motion control regime (0–7) |
| `0x12E..0x12F` | *(reserved)* | `2B` | – | `0` | – | Command header alignment padding |
| `0x130` | `GoalPosition` | `f32` | R/W | `0.0` | rad | Target position setpoint |
| `0x134` | `GoalVelocity` | `f32` | R/W | `0.0` | rad/s | Target velocity setpoint |
| `0x138` | `GoalCurrent` | `f32` | R/W | `0.0` | A | Target torque / current setpoint |
| `0x13C` | `GoalVoltage` | `f32` | R/W | `0.0` | V | Target bridge voltage setpoint |
| `0x140` | `HardwareErrorStatus` | `u16` | RO | `0` | – | Critical safety trip bitfield flags |
| `0x142` | `PresentTemperature` / `PresentTempMosfet` | `u16` | RO | `0` | °C | Legacy whole-degree stage channel; alias of the MOSFET zone |
| `0x144` | `PresentPosition` | `f32` | RO | `0.0` | rad | Measured shaft angle feedback |
| `0x148` | `PresentVelocity` | `f32` | RO | `0.0` | rad/s | Measured shaft velocity feedback |
| `0x14C` | `PresentCurrent` | `f32` | RO | `0.0` | A | Measured motor phase current magnitude |
| `0x150` | `PresentVoltage` | `f32` | RO | `0.0` | V | Commanded phase voltage |
| `0x154` | `PresentBusVoltage` | `f32` | RO | `0.0` | V | Measured DC input supply voltage |
| `0x158` | `FilteredCurrent` | `f32` | RO | `0.0` | A | Low-pass filtered current telemetry |
| `0x15C` | `TrajectoryPosition` | `f32` | RO | `0.0` | rad | Instantaneous profile position output |
| `0x160` | `Moving` | `u8` | RO | `0` | – | Profile motion active indicator |
| `0x162` | `MultiTurnRevolutions`| `i32` | RO | `0` | rev | Accumulated full rotations across boundaries |
| `0x166` | `MultiTurnAngle` | `f32` | RO | `0.0` | rad | Continuous unwrapped position ($2\pi \cdot \text{rev} + \theta$) |
| `0x16A` | `PresentTempMcu` | `f32` | RO | `NaN` | °C | MCU silicon temperature (`NaN` when unequipped) |
| `0x16E` | `PresentTempMotor` | `f32` | RO | `NaN` | °C | Motor winding temperature (`NaN` when unequipped) |
| `0x172` | `TempLimitMcu` | `f32` | R/W | `75.0` | °C | MCU thermal shutdown threshold |
| `0x176` | `TempLimitMotor` | `f32` | R/W | `75.0` | °C | Motor winding thermal shutdown threshold |
| `0x17A..0x17F` | *(reserved)* | – | – | – | – | Reserved RAM tail; see [Extended Telemetry (0x180..0x1FF)](/communication/control_table/extended_telemetry/) for `0x180..0x1FF` |

### Smart Servo Commander Queries

The ASCII `SmartServoCommander` exposes the legacy thermal queries `TM` (MOSFET stage, whole degrees from `0x142`), `TU` (MCU silicon, `0x16A`) and `TW` (motor winding, `0x16E`). `LT <zone> <deg>` configures the corresponding limit (`F`/`TM` → `0x100`, `U`/`TU` → `0x172`, `M`/`W`/`TW` → `0x176`). Unequipped zones report `NAN`. The extended telemetry queries `CUR`, `PWR`, `NRG`, `TRQ`, `ACC`, `MAG`, `ODOM`, `WDT`, `CPU`, `CAP` and `ERRX` are documented under [Extended Telemetry (0x180..0x1FF)](/communication/control_table/extended_telemetry/).

---

## 3. Board, Joint & Motor Bank Management

The Control Table provides zero-allocation (`#![no_std]`) accessors for multi-axis configurations. Seed the control table's compile-time defaults and safety bounds via `[safety]` and optional `[defaults]` (only override fields that differ from safe defaults), or construct and mutate `ControlTable` directly in Rust.

**barefoc.cfg:**

```ini
[safety]
max_voltage: 12.6
max_current: 5.0
max_velocity_rad: 200.0
temp_limit_mosfet: 85.0

[defaults]
node_id: 1
pid_angle_p: 25.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::control_table::ControlTable;

let mut table = ControlTable::new();

// 1. Board Identity
let uid = [0x12, 0x34, 0x56, 0x78, 0x9A, 0xBC, 0xDE, 0xF0, 0x11, 0x22, 0x33, 0x44];
table.set_hardware_uid(&uid);
table.set_board_node_id(0x40);
table.set_board_name("quad_actuator");

// 2. Joint Identity (0..3)
table.set_joint_addr(0, 10);
table.set_joint_name(0, "wrist_pitch");
table.set_joint_addr(1, 11);
table.set_joint_name(1, "wrist_roll");

// 3. Motor Bank Parameter Configuration (Motor 0..3)
table.set_motor_pole_pairs(0, 7);
table.set_motor_phase_resistance(0, 0.28);
table.set_motor_phase_inductance(0, 0.00015);
table.set_motor_kv_rating(0, 380.0);
table.set_motor_zero_electric_angle(0, 1.5708);
table.set_motor_sensor_direction(0, 1); // 1 = Direction::CW

// Read back configured values
assert_eq!(table.board_name(), "quad_actuator");
assert_eq!(table.joint_addr(0), 10);
assert_eq!(table.motor_pole_pairs(0), 7);
assert_eq!(table.motor_phase_resistance(0), 0.28);
```

### Factory Defaults & Uncalibrated States

When initializing a new `ControlTable` or executing a factory reset:
- `motor_zero_electric_angle(index)` defaults to `f32::NAN`. Firmware uses this value to determine whether rotor electrical zero alignment must be performed before enabling closed-loop FOC.
- `motor_sensor_direction(index)` defaults to `0` (`Direction::UNKNOWN`), indicating unverified sensor phasing.

### String Buffer Layout & Null-Padding

All board and joint names are stored as fixed 15-byte slices. When setting names shorter than 15 bytes, trailing bytes are null-padded (`0x00`). When queried, the accessor returns a `&str` sliced up to the first null byte, requiring zero heap allocation.

### Kinematics Assembly Synchronization (`sync_from_control_table`)

`ActuatorAssembly` synchronizes joint identifiers and addresses directly with `ControlTable`:

**barefoc.cfg:**

```ini
[defaults]
node_id: 1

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

```rust,no_run
use barefoc_core::kinematics::assembly::ActuatorAssembly;
use barefoc_core::control_table::ControlTable;

let mut assembly = ActuatorAssembly::<4, 4>::new();
let mut table = ControlTable::new();

table.set_joint_addr(0, 5);
table.set_joint_name(0, "pitch");

assembly.sync_from_control_table(&table);
assert_eq!(assembly.joint_addr(0), 5);
assert_eq!(assembly.joint_name(0), "pitch");
```

---

## 4. Cold-Boot Hydration & Fast Boot Flow (`hydrate_from_control_table`)

On system startup before `init_foc()` is executed, the motor configuration is hydrated from the active `ControlTable`:

```mermaid
flowchart TD
    BOOT["Cold Boot / Power On"] --> LOAD["Load EEPROM from Flash<br/>ConfigStorage::load_config()"]
    LOAD --> HYDRATE["motor.hydrate_from_control_table(table, axis)"]
    HYDRATE --> CHECK{"Is Calibrated?<br/>(!zero_angle.is_nan() &&<br/>zero_angle != 0.0 && dir != 0)"}
    
    CHECK -->|Yes| FASTBOOT["Silent Fast Boot<br/>Skip open-loop voltage search<br/>Set motor_status = MotorStatus::Ready<br/>Arm PWM outputs"]
    CHECK -->|No| SAFE_DISARM["Safe Disarm<br/>Keep PWM outputs disabled<br/>Set motor_status = MotorStatus::DisarmedSafe<br/>Await explicit ALIGN"]
```

**barefoc.cfg:**

```ini
[defaults]
pole_pairs: 7
voltage_limit: 6.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::control_table::ControlTable;
use barefoc_core::motor::bldc::BLDCMotor;
use barefoc_core::motor::enums::FOCMotorStatus;

// 1. Hydrate from ControlTable
motor.hydrate_from_control_table(&table, 0);

// 2. Initialize FOC commutation
let status = motor.init_foc(&clock);
if status == 1 {
    // Calibrated: ready for closed-loop control immediately
    assert_eq!(motor.config.motor_status, FOCMotorStatus::Ready);
} else {
    // Uncalibrated: outputs disarmed safely, waiting for ALIGN
    assert_eq!(motor.config.motor_status, FOCMotorStatus::DisarmedSafe);
}
```

## 5. Burst Blocks & Transactional Apply (`CMD_APPLY_CONFIG`)

Runtime profiles (the `{board_name}-{profile_name}.cfg` INI files) span
registers scattered across the table. `barefoc-registers` defines
contiguous `BurstBlock` spans over the **existing** layout — no register
offset is renumbered by this grouping:

| Block | Span | Contents |
|:---:|---|---|
| `BURST_BLOCK_SYSTEM` | `0x00..0x20` | model/versions, hardware UID, node id, board name |
| `BURST_BLOCK_SENSOR_BUS` | `0x20..0x60` | joint addresses, calibration voltage, sensor bus addresses, sensor range/averaging/CRC/tempco/gain block, sensor bus + PWM frequencies |
| `BURST_BLOCK_MOTOR_BANK` | `0x60..0xE0` | 4 × 32-byte motor slots (per-slot sub-blocks via `burst_block_motor(slot)`) |
| `BURST_BLOCK_LIMITS_GAINS` | `0xE3..0x120` | coupling mask, homing, current/velocity/position/voltage/temperature limits, bus-voltage window, PID gains |
| `BURST_BLOCK_COMMAND` | `0x12C..0x13C` | torque enable, operating mode, goal position/velocity/current |
| `BURST_BLOCK_TELEMETRY` | `0x140..0x16A` | present position/velocity/current/voltage telemetry |

A full runtime-profile restore writes the three profile blocks
(`RUNTIME_PROFILE_BURST_BLOCKS` = sensor-bus, motor-bank, limits/gains)
as read-modify-write bursts — preserving foreign bytes inside each span —
instead of 30+ single-register writes, then triggers the transactional
apply:

1. Host (`bareConfig` / `barefoc-master`) burst-writes the staged profile.
2. Host writes `0x01` to `CmdApplyConfig` (`0xE0`).
3. Firmware polls `ControlTable::poll_apply_config()` at the next safe
   tick boundary (the unified runner does this before its save-config
   handling). `validate_config()` checks the whole staged table — sensor
   types against each slot's `supported_mask`, PWM frequency range,
   finite/ordered safety limits, coupling-mask bits. On success the
   commit is atomic: `ConfigGeneration` (`0x1FC`, `u32` RO) increments
   exactly once and the trigger byte clears. On failure the committed
   configuration is untouched (only the trigger byte is consumed).
4. Host tooling may poll `ConfigGeneration` to confirm the apply landed;
   runners keying derived-config rebuilds off it see one transition.

`ControlTable::apply_config()` / `apply_config_candidate()` expose the
same validate→commit transaction for library users and tests; a rejected
candidate leaves the target table byte-identical. This is distinct from
`SaveConfigCommand` (`0x123`): apply commits to the live table,
save persists the EEPROM area to Flash.

Validation also covers the per-joint outer-controller registers below:
unknown `OuterController{i}Mode` bytes reject as
`InvalidOuterControllerMode`, and ADRC-selected joints whose
$\omega_c/\omega_o/b_0$/limit fall outside the finite-positive envelope
($\omega_c \le 1000$, $\omega_o \le 2000$, $b_0 \le 10^6$, limit $\ge 0$)
reject as `InvalidAdrcParams` — generation unchanged in both cases.

## 6. Per-Joint Outer Controller & ADRC Registers (Extended Space)

The 512-byte table has no contiguous free span for per-joint ADRC tuning
(the motor bank is fully packed), so these registers live in the extended
MultiBus space beyond the table, immediately after
`Driver{i}HalfBridgeCount` (`0x260..0x263`) — no existing register is
renumbered. `ControlTable` mirrors them in dedicated per-joint fields
(like the driver capability masks), so transactional apply carries them;
persistence across reboot is via the runtime INI profile
(`[kinematics jN] outer_controller: pid|adrc`, `adrc_omega_c`,
`adrc_omega_o`, `adrc_b0`, `adrc_limit`), re-applied by bareConfig.

| Address | Name | Type | Access | Description |
|:---:|---|---|---|---|
| `0x264..0x267` | `OuterController{i}Mode` | u8 x4 | RW | Per-joint outer loop selector: `0`=PID (default), `1`=ADRC |
| `0x268 + 16i` | `AdrcOmegaC{i}` | f32 | RW | ADRC controller bandwidth $\omega_c$ (rad/s), joint `i` |
| `0x26C + 16i` | `AdrcOmegaO{i}` | f32 | RW | ADRC observer bandwidth $\omega_o$ (rad/s), joint `i` |
| `0x270 + 16i` | `AdrcB0{i}` | f32 | RW | ADRC nominal control gain $b_0$, joint `i` |
| `0x274 + 16i` | `AdrcLimit{i}` | f32 | RW | ADRC symmetric output limit (0 = unlimited), joint `i` |

Joint `i` ranges over `0..3`; the ADRC block ends at `0x2A8`
(`CONTROL_TABLE_ADRC_END`). Factory defaults select PID on every
joint with the conservative ADRC staging $\omega_c=15$, $\omega_o=60$,
$b_0=1$, limit $=50$ already in place, so selecting ADRC is a single
mode-byte write. See [Active Disturbance Rejection Control](/theory/adrc/)
for the control law and tuning guards.

## 7. Raw HIL Diagnostic Telemetry (Extended Space, `0x2A8..0x2C0`)

Read-only diagnostics published by the firmware runner on every
control tick for the automated HIL harness (see
[Automated HIL Test Harness](/simulation/hil_test_harness/)). The
512-byte table already carries a legacy `LoopTimeUs` at `0x1D0`; this
extended block mirrors it so one burst read returns a synchronized
sample. No existing register is renumbered: the block starts exactly
at the ADRC block end (`0x2A8`, the mask/ADRC allocation precedent)
and extends the extended space to `0x2C0`
(`CONTROL_TABLE_EXTENDED_SIZE`). Telemetry is never staged through
the transactional `CMD_APPLY_CONFIG` path and never persisted.

| Address | Name | Type | Access | Description |
|:---:|---|---|---|---|
| `0x2A8` | `SampleTimestampUs` | u32 | RO | MCU µs timestamp of the latest control-loop sample (wrapping); enables synchronized $(\theta_{mot}, \theta_{out}, t_{us})$ capture and jitter measurement |
| `0x2AC` | `SampleLoopTimeUs` | u16 | RO | Measured execution duration of that tick in µs (mirror of `REG_LOOP_TIME_US` at `0x1D0`); `0x2AE..0x2B0` reserved padding |
| `0x2B0` | `RawSensorAngle` | f32 | RO | Uncalibrated raw sensor angle in $[0,\ 2\pi)$ from the sensor read path, before `zero_angle` / `sensor_dir` transforms (`0.0` when no sensor is fitted or readable) |
| `0x2B4` | `PhaseCurrentA` | f32 | RO | Phase-A current (A) where shunt/mirror sensing is equipped; `NaN` otherwise |
| `0x2B8` | `PhaseCurrentB` | f32 | RO | Phase-B current (A); `NaN` when unequipped |
| `0x2BC` | `PhaseCurrentC` | f32 | RO | Phase-C current (A); `NaN` when unequipped |

Single-phase current-mirror backends (e.g. DRV8411A IPROPI) report the
sensed phase signed in `PhaseCurrentA` and `0.0` in `B`/`C` (best
available, degraded). The whole block is one burst span,
`BURST_BLOCK_HIL_TELEMETRY` (`0x2A8`, 24 bytes). On the packed
firmware MultiBus map the same values are exposed read-only as
`RegisterId::SampleTimestampUs` (`0xEF`), `SampleLoopTimeUs` (`0xF0`),
`RawSensorAngle` (`0xF1`) and `PhaseCurrentA/B/C` (`0xF2..0xF4`),
appended after `OuterControllerBeta` so every prior packed offset is
unchanged; packed offsets are 784, 788, 792, 796, 800, 804.
