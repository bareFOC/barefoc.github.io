---
layout: default
title: "FishyServo"
nav_order: 1
parent: "Examples"
permalink: /examples/fishyservo/
---

# FishyServo

The FishyServo board (`examples/fishyservo/barefoc.cfg`) is the canonical BareFOC reference implementation for 4-axis multi-topology closed-loop brushed DC servo control, built via the unified `bareFOC` firmware runner crate (`barefoc`). It runs on the [FishyServo hardware platform](https://github.com/rambros3d/FishyServo), pairing an STM32H503KBU6 microcontroller with dual Texas Instruments DRV8411A dual H-bridge motor drivers.

---

## Hardware Architecture

```mermaid
flowchart TD
    Host["Host Controller / USB-I2C"] -->|"I3C2 @ 0x40 (PB3/PB4 AF3) OR I2C2 @ static 0x20/0x21 (PB3/PB4 AF8)"| Stm32["STM32H503KBU6 (Arm Cortex-M33 @ 250 MHz)"]
    Console["Serial Terminal / RTT"] <-->|"USART1 / Segger RTT"| Stm32
    
    subgraph stm32_peripherals ["On-Chip Peripherals"]
        I2CTarget["I3C2_EV/ER ISR (P1) or I2C2_EV/ER ISR (cfg bus_i2c) + TIM6 Housekeeping (P2) - MultiBus Server"]
        MotorTask["1 kHz Thread Executor - Kinematics & PID"]
        AdcTask["ADC1 (ThreadModeRawMutex) - Low-Side Current Sense & Bus Voltage"]
        FlashStore["H5FlashStorage - Ping-Pong Flash Sectors 14-15"]
    end
    
    Stm32 -->|"I2C1 Sensor Bus (PB6/PB7)"| Tmag["TI TMAG5273 3D Hall Sensor (FPC)"]
    Stm32 -->|"TIM1/TIM2/TIM3 PWM"| DrvU1["TI DRV8411A (Channels A & B)"]
    Stm32 -->|"TIM1/TIM3 PWM"| DrvU2["TI DRV8411A (Channels C & D)"]
    
    DrvU1 -->|"Motor A / B"| MotorsAB["DC Motors / Micro N20 Actuators"]
    DrvU2 -->|"Motor C / D"| MotorsCD["DC Motors / Micro N20 Actuators"]
```

### Core Hardware Specifications

| Subsystem | Component | Pin Mapping | Description |
|---|---|---|---|
| **MCU** | STM32H503KBU6 | UFQFPN-32 | Arm Cortex-M33 @ up to 250 MHz, 128 KB Flash, 32 KB SRAM |
| **Bridge Drivers** | 2 × TI DRV8411ARTE | IN/IN Timer Channels | 4 full H-bridge channels, up to 1.5 A peak per bridge |
| **Angle Sensor** | TI TMAG5273 | `PB6` (SCL) / `PB7` (SDA) | 3D Hall-effect sensor on dedicated internal `I2C1` |
| **Host Bus** | MultiBus Target | `PB3` (SCL) / `PB4` (SDA) | I3C target at dynamic `0x40` on `I3C2` (AF3), **or** native I2C target at static `0x20`/`0x21` on `I2C2` (AF8) with compile-time selection |
| **Current Sense** | Low-Side Current Mirrors | `PA2`, `PA3`, `PA4`, `PA5` | $A_{IPROPI} = 200\ \mu\text{A/A}$ into 1 k$\Omega$ shunt ($0.2\text{ V/A}$) via ADC1 |
| **Bus Voltage** | Resistor Divider | `PB1` (VSENS) | 12-bit ADC1 bus voltage telemetry |
| **Debug & CLI** | USART1 / RTT | `PA11` (RX) / `PA12` (TX) | 115200 baud ASCII Commander & telemetry |
| **Status LEDs** | Dual LEDs | `PA0` (Blue), `PA1` (Red) | Active-low boot and error status indicators |

---

## Key Firmware Capabilities

### 1. 1-DOF / 2-DOF Joint Kinematics (`ActuatorAssembly`)

The firmware instantiates BareFOC's `ActuatorAssembly<4, 4>` to map joint targets into motor setpoints at 1 kHz with outer-loop decimation. Every joint is declared in `barefoc.cfg` as a named `[kinematics <name>]` block of `type: 1dof` (one motor, one sensor) or `type: 2dof` (two motors, two sensors); the stock manifest declares four independent `1dof` joints:

- **`[kinematics j0]` .. `[kinematics j3]`**: four independent 1-DOF joints, each with its own transmission, gear ratio, and soft limits.
- **Optional 2-DOF joints**: declare `type: 2dof`, `motors: a, b`, `sensors: a, b`, `transmission: differential`, and `diff_matrix` to couple a motor pair (supported pairs: `(0, 1)`, `(2, 3)`, `(1, 2)`).

`bare-bsp` derives `KINEMATICS_COUPLING_MASK`, `KINEMATICS_SENSOR_MAP`, and `KINEMATICS_JOINTS` at build time. The live coupling can be changed at runtime without resetting through MultiBus register `0xE3` (`CouplingMask`) or Commander command `KX <mask>` (`0x01` = motors `(0, 1)`, `0x02` = motors `(2, 3)`, `0x04` = motors `(1, 2)`). Register `0xE2` is reserved.

### 2. TMAG5273 Zero-Config Auto-Discovery

At startup, the firmware runs `Tmag5273::discover(&mut i2c1, &CLOCK)` across candidate addresses (`0x35`, `0x22`, `0x78`, `0x44`) at both 400 kHz and 100 kHz bus speeds. Once discovered, the sensor is configured in continuous angle mode and bound to the primary closed-loop axis. If no sensor is detected on the FPC ribbon, the firmware falls back safely to open-loop voltage/velocity control.

### 3. ISR-Driven MultiBus Server & Zero-Lockout Recovery

Host communications on `I3C2` are serviced directly inside the `I3C2_EV` and `I3C2_ER` interrupt handlers (`Priority::P1`) via `Stm32I3cTarget::service_once()`, eliminating `TIM6` task-switch latency on back-to-back `W [reg] -> R [data]` transactions under `1 kHz` closed-loop load. On `WritePhase`, the ISR latches updated motor commands into `SHARED_DC` and immediately re-arms `TGTTDR` via `preload_read()`. `Stm32I3cTarget::desired_ier()` (`desired_ier_for_tx()`) enables `EVR_TXFNFF` only while `read_pos < read_len` so multi-byte reads (`> 8` bytes) refill in ISR without FIFO underruns or idle interrupt storms. `Stm32I3cTarget::preload_read()` clamps read-prefetch lengths to the remaining map extent, skips `CFGR_TXFLUSH` when `EVR_TXFEF` is already set, and arms `TGTTDR` without toggling `I3C2_CFGR.EN`.

Meanwhile, `i3c_target_task` runs on an Embassy `InterruptExecutor` bound to `TIM6` (`Priority::P2`) every `1 ms`, masking `I3C2_EV` and `I3C2_ER` (`with_i3c2_target()`) while running `sync_telemetry_into_target()` (when `is_frame_idle()`) and `check_and_recover_stuck_sda()` (which pulses `RCC_APB3RSTR.I3C2RST` if `PB4` (`SDA`) remains low continuously for 50 ms), and feeding `IWDG` when `I3C2_BUS_HEALTHY` holds. `ADC1` uses `ThreadModeRawMutex` so analog conversions never mask bus interrupts.

Supported Control Table registers include:

- `0x00`..`0x07`: Model identifier (`0x0201`), firmware version, node ID, baud rates.
- `0x24`: `TORQUE_ENABLE` (1 = active drive, 0 = safe Hi-Z coast).
- `0xE3`: `CouplingMask` runtime 2-DOF joint selector (`u8`, default `0x00`); `0xE2` is reserved.
- `0x80`..`0x8F`: Goal joint positions and velocities.
- `0x98`..`0xAF`: Real-time measured joint positions, velocities, and currents.
- `0xDC`: `REG_SAVE_CONFIG` (write `0x01` to trigger `H5FlashStorage` ping-pong write).
- `0xDE`: `REG_REBOOT_CMD` (write `0x01` for system reset, `0x02` for BareBoot).

#### Native I2C Host-Bus Option (`#[cfg(bus_i2c)]`)

FishyServo exposes `I2C2` (AF8) and `I3C2` (AF3) on the same physical `PB3` (SCL) / `PB4` (SDA) pins. The I3C configuration above remains the default; the **I2C option** is selected at compile time through `[communication host_bus]` (`protocol: i2c`, `peripheral: I2C2`) and emits `bus_i2c` for the unified BareFOC supervisor:

- `bareFOC/src/runners/foc.rs` (DC-only supervisor) and `runners/comms.rs` instantiate `Stm32I2cTarget` (`barefoc-stm32/src/bus_target_i2c.rs`) on `I2C2` with `I2C2_EV` / `I2C2_ER` interrupt servicing at `Priority::P1`, mirroring the I3C ISR path. A matched single-byte `0xF0` strobe still triggers the bootloader re-entry hook.
- **Static cold-boot addressing**: under `#[cfg(bus_i2c)]` the runner sets `target_node_id = active_node_id` directly. On cold boot or brownout (`!mailbox_valid`) it loads the static address (`0x20` or `0x21`) from `NVM FlashStorage` (Tier 2) and immediately ACKs I2C transactions at that address — there is no `DAVAL = 0` placeholder and no `ENTDAA` wait.
- **Address provisioning**: BareBoot's `I2C2_OAR1` binds to a per-board 7-bit address held in the `BBADDR01` magic flash slot (`0x08..=0x77`). `flash_bareboot_swd.py --addr 0x20` / `--addr 0x21` patch one compiled bootloader binary for the two robot joints. Before `JumpToApp`, BareBoot writes `SoftResetMailbox` with `node_id` and `BUS_TYPE_I2C`; BareFOC Tier 1 adopts it and persists to Tier 2 on first boot. See [Bootloader](/platforms/bootloader/) and [I2C Target](/bareboot/protocols/i2c/).

### 4. FishyServo Bootloader & Memory Map

FishyServo uses the standard universal BareBoot hands-free entry (`0xF0` strobe, I3C `EVR_RSTF` / `CCC RSTACT` `0x02`, `REG_REBOOT_CMD` `0xDE`, `barefoc_failsafe_recovery()`) and 3-strike `BootLoopGuard` + `IWDG` hardening, configured for the STM32H503KB hardware layout. With the I2C option, the `0xF0` strobe is accepted only in a transaction addressed to the board's static address (`0x20` / `0x21`), so one joint's flashing session does not park its neighbors:

- **Bus & Watchdog Gate**: `fishyservo_stm32h5` runs recovery entry on `I3C2` (`PB3`/`PB4`, dynamic address `0x40`) or, with `#[cfg(bus_i2c)]`, on `I2C2` (`PB3`/`PB4` AF8, static address `0x20` / `0x21`). It feeds the ~2.0 s `IWDG` only while the host bus is healthy (withholding feeds if `SDA` stays stuck low after peripheral reset recovery), and clears `BootLoopGuard` (`0x2000_7FD0`) after 50 ms (50 ticks) of healthy execution.
- **Static Address Handoff**: BareBoot writes `node_id` and `BUS_TYPE_I2C` into `SoftResetMailbox` (`0x2000_7FE0`) before jumping to `0x0800_4000`; BareFOC persists the address into `H5FlashStorage` on first boot and rebinds it directly after cold boot / brownout.
- **Sector 15 Auto-Provisioning**: When Sector 15 (`0x0801_E000`) is blank (`0xFFFF_FFFF`) on first boot, `load_boot_config()` auto-provisions default `ControlTable` settings to `H5FlashStorage` and clears `FLASH_CORRUPT` (`0x80`) so `HwErr` boots at `0x00`.
- **STM32H503 Memory Map**: 16 KiB `bareBoot` (`0x0800_0000..0x0800_3FFF`, Sectors 0–1), 88 KiB application (`0x0800_4000..0x0801_9FFF`, Sectors 2–12, `_stack_start = 0x2000_7FD0`, `SoftResetMailbox` at `0x2000_7FE0`), Sector 13 `CommitStore` (`0x0801_A000..0x0801_BFFF`), and Sectors 14–15 `H5FlashStorage` (`0x0801_C000..0x0801_FFFF`).

[Hands-Free BareBoot Guide](/bareboot/handsfree/){: .btn .btn-docs } [Bootloader Architecture](/platforms/bootloader/){: .btn .btn-docs }

---

## Board Manifest (`barefoc.cfg`)

`examples/fishyservo/barefoc.cfg` omits inferred fields (`bootloader.enabled`, `mailbox_address`, `motor_driver.topology`) and specifies only board-specific overrides:

```ini
[board]
name: fishyservo-stm32h5
description: FishyServo Quad H-Bridge Multi-Topology Servo (STM32H503KB)
mcu: stm32h503kbu6
universal_led: !PA1
comm_led: !PA0
# vbus_adc_peripheral omitted: resolved to ADC1 on stm32h503 from vbus_adc_pin PB1; set `vbus_adc_peripheral: ADC1` to override
vbus_adc_pin: PB1
vbus_divider_scale: 4.703704

[communication host_bus]
protocol: i3c
bootloader: true
scl_pin: PB3
sda_pin: PB4
bitrate: 1000000
address: 0x40
# peripheral omitted: resolved to I3C2; set `peripheral: I3C2` to override

[communication sensor_bus]
protocol: i2c
role: master
scl_pin: PB6
sda_pin: PB7
# peripheral omitted: resolved to I2C1; set `peripheral: I2C1` to override

[safety]
max_voltage: 6.0
max_current: 2.0
max_velocity_rad: 50.0
temp_limit_mosfet: 85.0

[defaults]
node_id: 64
pole_pairs: 1
voltage_limit: 5.0
current_limit: 1.0
velocity_limit: 50.0
pid_velocity_p: 0.5
pid_velocity_i: 1.0
pid_velocity_d: 0.0
pid_angle_d: 0.1
lpf_velocity_tf: 0.02

[kinematics j0]
type: 1dof
motor: 0
sensor: 0

[kinematics j1]
type: 1dof
motor: 1
sensor: 1

[kinematics j2]
type: 1dof
motor: 2
sensor: 2

[kinematics j3]
type: 1dof
motor: 3
sensor: 3

[motor_driver]
type: drv8411a
high_pwm_pin: PA9, PA8, PA6, PA15
low_pwm_pin: PB0, PB15, PA7, PB5
current_sense: lowside
current_adc_pin: PA5, PA3, PA4, PA2
ripropi_ohms: 1000.0

[sensor s0]
type: tmag5273
bus: sensor_bus
motor: 0

[sensor s1]
type: tmag5273
bus: sensor_bus
motor: 1

[sensor s2]
type: tmag5273
bus: sensor_bus
motor: 2
```

To build the native I2C variant, change only the host port (the rest of the manifest is unchanged):

```ini
[communication host_bus]
protocol: i2c
peripheral: I2C2        # PB3/PB4 AF8; omit to auto-resolve from pins + protocol
bootloader: true
scl_pin: PB3
sda_pin: PB4
address: 0x20           # Board A (left upper leg); patch to 0x21 for Board B
# Bit rate is a host hint only: 100000 (Standard), 400000 (Fast), or 1000000 (Fast+)
```

`protocol` selects the compile-time transport: `i3c` emits `host_i3c` / `bus_i3c` for the existing dynamic-addressing path, `i2c` emits `host_i2c` in BareBoot and `bus_i2c` in BareFOC. `peripheral` is optional when `(mcu, protocol, pins)` uniquely determines the instance; on `PB3`/`PB4`, `i2c` resolves to `I2C2` and `i3c` to `I3C2`.

---

## Building and Flashing

### Directory Location

```sh
cd bareFOC
```

### Standalone Build

For running directly on bare metal without a bootloader:

```sh
BAREFOC_BOARD=examples/fishyservo/barefoc.cfg cargo build --release --target thumbv8m.main-none-eabihf --features stm32h5
```

Flash using SWD:

```sh
BAREFOC_BOARD=examples/fishyservo/barefoc.cfg cargo run --release --target thumbv8m.main-none-eabihf --features stm32h5
```

### Bootloader Relocated Build

When deploying via BareBoot (16 KiB bootloader at `0x0800_0000..0x0800_3FFF`, 88 KiB application slot at `0x0800_4000..0x0801_9FFF`):

```sh
BAREFOC_BOARD=examples/fishyservo/barefoc.cfg cargo build --release --target thumbv8m.main-none-eabihf --features stm32h5,bootloader
```

Extract the raw binary image:

```sh
arm-none-eabi-objcopy -O binary \
  target/thumbv8m.main-none-eabihf/release/barefoc \
  examples/fishyservo/fishyservo_stm32h5_i3c.bin
```

### Native I2C Build & SWD Provisioning

For the I2C variant, set `[communication host_bus] protocol: i2c` / `peripheral: I2C2` in the board config (the I2C profile is provided alongside `barefoc.cfg` in the example directory). Build the same firmware runner; the build script emits `bus_i2c` for the unified supervisor:

```sh
BAREFOC_BOARD=examples/fishyservo/barefoc.cfg cargo build --release \
  --target thumbv8m.main-none-eabihf --features stm32h5,bootloader
arm-none-eabi-objcopy -O binary \
  target/thumbv8m.main-none-eabihf/release/barefoc \
  examples/fishyservo/fishyservo_stm32h5_i2c.bin
```

Provision the I2C BareBoot image once per joint from the same compiled `.bin`, patching the `BBADDR01` static-address slot with `--addr` over SWD:

```sh
python3 bareBoot/scripts/flash_bareboot_swd.py --chip stm32h503kbu6 \
  --firmware build/bareboot_i2c.bin --addr 0x20   # Board A: left upper leg
python3 bareBoot/scripts/flash_bareboot_swd.py --chip stm32h503kbu6 \
  --firmware build/bareboot_i2c.bin --addr 0x21   # Board B: left lower leg
```

Then flash the application handsfree over I2C at each static address (`bareboot-cli --firmware examples/fishyservo/fishyservo_stm32h5_i2c.bin --i2c /dev/i2c-1 --address 0x20`). BareBoot's mailbox handoff persists the address on first boot; cold boots and brownouts then ACK at `0x20` / `0x21` without `ENTDAA`.

---

## ASCII Commander Grammar

Connect an external UART adapter to `PA11` (RX) / `PA12` (TX) at 115200 baud, or open a SEGGER RTT console:

```
A <rad/s>     # Target velocity or angle for Motor A
B <rad/s>     # Target velocity or angle for Motor B
C <rad/s>     # Target velocity or angle for Motor C
D <rad/s>     # Target velocity or angle for Motor D
KT <j> <rad>  # Set Joint target angle (e.g. KT 0 1.5708)
KA <j>        # Read Joint measured angle (rad)
KV <j>        # Read Joint measured velocity (rad/s)
KX <mask>     # Set 2-DOF coupling mask (0x01=(0,1), 0x02=(2,3), 0x04=(1,2))
```

---

## Runtime Kinematics & Config Commissioning (Flash-Once Workflow)

FishyServo separates fixed PCB hardware pinouts (`barefoc.cfg`, auto-deriving `memory.x` in `build.rs` from `board.mcu` and `bootloader`) from per-joint robot kinematics (named `1dof` / `2dof` joint declarations, build-derived `KINEMATICS_COUPLING_MASK` / `KINEMATICS_SENSOR_MAP`, runtime `CouplingMask`, `DynamicTransmission` variant, `CoupledDifferential` matrix, `LinearGear` ratio/backlash, `FourBarLinkage` lengths, `LutTransmission` table, joint zero offsets, and outer joint PIDs).

### Non-Volatile Persistence (`H5FlashStorage` v4)

`H5FlashStorage` (`FLASH_SCHEMA_VERSION = 4`) stores a ping-pong record (32-byte header + 96-byte `ControlTable` EEPROM + a 288-byte `KinematicsFlashConfig` record) protected by IEEE 802.3 CRC32 across Bank 2 Sectors 14 & 15 (`0x0801_C000..0x0802_0000`). The record's in-memory owner is the portable `barefoc_core::kinematics::KinematicsConfig<MAX_FLASH_LUT_POINTS>`; `KinematicsFlashConfig` in `barefoc-stm32` only wraps it and encodes the fixed byte layout. DC-only boards resolve all of this through the same `runners/foc.rs` supervisor as hybrid boards. On `SaveConfig` (`0x55` written to `REG_SAVE_CONFIG` at `0x230`), both motor settings and active joint coupling are committed atomically and restored on every cold boot. The barefoc-core `TopologyConfig` uses the matching 5-byte layout with `FLASH_VERSION = 2`.

### Host Config Commissioning (`configure_fishyservo_i3c.py`)

Boards can be flashed once with `fishyservo_stm32h5_i3c.bin` and commissioned over native `AgentLaI3c` USB from any `.toml` profile using stdlib `tomllib`:

```sh
# 1. Scan I3C bus via RSTDAA + ENTDAA
python3 FishyServo/test-scripts/configure_fishyservo_i3c.py --scan

# 2. Read current kinematics, coupling mask, sensor_map, and PIDs
python3 FishyServo/test-scripts/configure_fishyservo_i3c.py --addr 0x40 --show

# 3. Commission from a TOML profile and persist to Bank 2 Sectors 14 & 15
python3 FishyServo/test-scripts/configure_fishyservo_i3c.py --addr 0x40 --config servo_profile.toml --save --show
```

For I2C-provisioned boards the same control table is reachable at the static address (`0x20` / `0x21`) with an I2C host adapter; there is no `RSTDAA` / `ENTDAA` scan step, and the address comes from the `BBADDR01` slot plus the mailbox/NVM handoff described above.

Supported `.cfg` sections include `[identity]` (`node_id`), named `[kinematics <name>]` blocks (`type: 1dof | 2dof`, `motor` / `motors`, `sensor` / `sensors`, `transmission`, `gear_ratio`, `diff_matrix`, `linkage_lengths`, `soft_limit_min_rad`, `soft_limit_max_rad`, `backlash_delta`, `joint_offset_alpha`, `joint_offset_beta`, `outer_downsample`), `[defaults]` / `[motor]`, plus runtime writes to `CouplingMask` (`0xE3`) and the joint identity registers.
