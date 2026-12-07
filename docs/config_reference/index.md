---
layout: default
title: "Config Reference"
parent: "Quick Config"
nav_order: 1
has_children: false
permalink: /config_reference/
---

# Config Reference

Quick reference for the Klipper-style INI `.cfg` format (`barefoc.cfg` / `bareboot.cfg`: `[section name]`, `key: value`, `#` comments, unquoted pin modifiers `^` / `~` / `!`, and comma-separated lists). It is parsed at compile time by [`bare-bsp`](https://github.com/bareFOC/barefoc-project) (`bareFOC/build.rs`) and at runtime by `bareConfig` and `bareBoot`.

---

## Section Map (Where Each Section Is Documented)

| Section | Purpose | Detailed Guide |
| :--- | :--- | :--- |
| `[board]` | MCU target, board name, `universal_led`, `power_led`, `warning_led`, `comm_led`, `vbus_adc_pin`, optional `vbus_adc_peripheral` override, `vbus_divider_scale`, and shared `initial_pins` | [Bootloader & Flashing](/getting_started/bareboot/) / [BareBoot Config](/bareboot/config_reference/) |
| `[memory]` | Optional flash/RAM/app/NVM overrides (auto-derived from `board.mcu` + `[bootloader]`) | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[bootloader]` | Optional BareBoot overrides (`enabled`, `boot_window_ms`, `mailbox_address` — all auto-inferred) | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[communication <name>]` | Host & internal buses; arbitrary `<name>`, mandatory `protocol:`, automatic `peripheral` resolution (optional `peripheral:` override) | [Communication & GUI](/communication/) |
| `[motor_driver <name>]` | Named driver slot: inverter `type`, optional `topology` (inferred for `drv8311`/`drv8316`/`drv8411a`), PWM/enable/sleep/fault pins; multiple slots per board | [Drivers & Inverters](/drivers/) |
| `[sensor <name>]` | Rotary angle sensors (`mt6701_ssi`, `tmag5273`, `as5048`, `sensorless_bemf`, `sensorless_ortega`, `sensorless_hfi`, shared SPI/I2C) | [Sensors & Encoders](/sensors/) |
| `[safety]` | Required safety bounds: mandatory `max_voltage`, optional `max_current`, `max_velocity` (RPM) or `max_velocity_rad` (rad/s), `temp_limit_mosfet` | [Actuators & Motors](/actuators/) |
| `[defaults]` | Optional factory overrides (`node_id`, `pole_pairs`, PID gains, LPF time constants) | [Actuators & Motors](/actuators/) |
| `[kinematics <name>]` | Named `1dof` / `2dof` joints (`type`, `motor`/`motors`, `sensor`/`sensors`, `transmission`, `gear_ratio`, `diff_matrix`, `linkage_lengths`, soft limits) | [Kinematics](/kinematics/) |

---

## Bus Voltage ADC (`vbus_adc_peripheral`)

When `[board] vbus_adc_pin` is set and `vbus_adc_peripheral` is omitted, `bare-bsp` resolves `vbus_adc_peripheral` automatically from `board.mcu` + `vbus_adc_pin`. The per-MCU ADC table maps the pin to its ADC peripheral (`ADC1`, `ADC2`, or `ADC`); emitted `VbusAdcPeripherals` / `take_vbus_adc_peripherals!` use `peripherals::<ADCx>` and `peripherals::<pin>`.

- **STM32H503**: `PA0..PA7`, `PB0`, `PB1`, `PC0..PC5` -> `ADC1`.
- **STM32G431**: `PA0..PA3`, `PB11`, `PA4..PA7`, `PB0`..`PB2`, `PB12`, `PB14`, `PB15`, `PC0..PC5` -> `ADC1`/`ADC2` (shared pins default to `ADC1`; `PB11` on `ADC1`/`ADC2` defaults `ADC1`).
- **STM32F4**: `PA0..PA7`, `PB0`, `PB1`, `PC0..PC5` -> `ADC1`.
- **RP2040 / RP2350**: `GP26..GP29` (`PIN_26..PIN_29`) -> `ADC`.
- **PY32F072 / PY32F403**: `PA0..PA7`, `PB0`, `PB1` -> `ADC1`.

**Optional `vbus_adc_peripheral: <ADCx>` override**: keep an explicit `vbus_adc_peripheral` (for example `ADC2` on a pin shared across `ADC1`/`ADC2` on STM32G4); an explicit value is kept (normalized uppercase). Omit it where `board.mcu` + `vbus_adc_pin` uniquely determine the ADC peripheral.

**Invalid ADC pin error**: if `vbus_adc_pin` has no ADC capability on `board.mcu` and no explicit `vbus_adc_peripheral` is provided, `parse_barefoc_cfg` returns a validation error reporting the unsupported ADC pin and instructs you to check the pin or specify `vbus_adc_peripheral` explicitly.

---

## Communication Buses (`[communication <name>]`)

`[communication <name>]` sections are **semantic**: `<name>` is a free-form, user-chosen identifier (for example `[communication host_bus]`, `[communication sensor_bus]`, `[communication enc_bus]`, `[communication debug_uart]`, `[communication console_link]`). The section name carries **no hardware meaning**.

**BREAKING**: There is no inference of `protocol` or `peripheral` from the section key. Section names are no longer parsed for peripheral prefixes or trailing digits, and peripheral-named headers such as `[communication i2c1]`, `[communication i3c2]`, `[communication uart1]`, `[communication spi1]`, `[communication fdcan1]`, `[communication uart]`, or `[communication usb]` are not special-cased. Nothing is inferred from `<name>`.

### Mandatory `protocol`

Every `[communication <name>]` block **must** declare `protocol` explicitly. Accepted values:

| `protocol` | Transport | Pin-backed peripheral solved from `(board.mcu, protocol, pins)` |
| :--- | :--- | :--- |
| `i2c` | I2C | `scl_pin` + `sda_pin` -> `I2Cx` |
| `i3c` | I3C | `scl_pin` + `sda_pin` -> `I3Cx` (on shared pins, `i3c` vs `i2c` disambiguates, e.g. STM32H503 `PB3`/`PB4` -> `I3C2` vs `I2C2`) |
| `uart` | UART / USART | `tx_pin` + `rx_pin` -> `USARTx` / `UARTx` |
| `spi` | SPI | `sck_pin` + `miso_pin` + `mosi_pin` -> `SPIx` |
| `can` | Classic CAN 2.0 | `tx_pin` + `rx_pin` -> `CANx` / `FDCANx` |
| `fdcan` | CAN-FD | `tx_pin` + `rx_pin` -> `FDCANx` |
| `usb` | USB | non-pin; no peripheral solved |
| `rtt` | SEGGER RTT | non-pin; no peripheral solved |

A `[communication <name>]` block missing `protocol`, or using an unknown value, is rejected: `"[communication.<name>]: 'protocol' is required"`. Both `barefoc.cfg` (`parse_barefoc_cfg`) and `bareboot.cfg` (`parse_bareboot_cfg`) enforce this. `bitrate` is required for async `uart`, `can`, and `fdcan`. `role` is `target` (default), `master`, or `both`; `bootloader: true` marks the BareBoot hand-off port (only with `role: target`/`both`).

### Automatic `peripheral` resolution

The hardware peripheral instance is resolved automatically from `(board.mcu, protocol, pins)`. `bare-bsp` keys per-MCU alternate-function tables by `(mcu, protocol, pin)`, collects the configured bus pins per protocol, and takes the set intersection across all provided pins:

- `i2c` / `i3c`: `scl_pin`, `sda_pin`
- `uart`: `tx_pin`, `rx_pin`
- `spi`: `sck_pin`, `miso_pin`, `mosi_pin`
- `can` / `fdcan`: `tx_pin`, `rx_pin`
- `usb`, `rtt`: no pins, no peripheral solved

Exactly one common instance assigns `peripheral` (for example `I3C2`, `I2C1`, `USART1`, `UART0`, `SPI1`, `FDCAN1`). Supported MCUs include `stm32h503*`, `stm32g431*`, `stm32f4*`, `py32f072*`, `py32f403*`, `rp2040*`, `rp2350*`, `esp32*`, and `ch32*`. A pin-backed port never resolves `peripheral: None`.

**Optional `peripheral: <INST>` override**: `peripheral` may be set explicitly when pins are multiplexed across multiple peripheral instances or require disambiguation. An explicit `peripheral` is honored (normalized uppercase) and skips pin solving. Omit it where the pins uniquely determine the instance.

**Errors**: if no common instance matches, validation fails naming the MCU, protocol, and pins; if more than one candidate matches (ambiguous pin multiplexing), validation fails listing the candidates and instructs you to set `peripheral: <INST>`. Unknown or unmapped pins direct you to set `peripheral:` explicitly. 

### Strict `sensor.bus` validation

`[sensor <name>]` `bus:` must name either (a) the exact `<name>` key of a declared `[communication <name>]` block, or (b) a real hardware peripheral identifier for the target MCU (for example `SPI1`..`SPI4`, `I2C1`..`I2C4`, `I3C1`/`I3C2`, `SPI2`). Unknown strings and typos are rejected before codegen; no `peripherals::<TYPO>` is emitted. A referenced `[communication <name>]` must have `role: master` or `role: both`, and its peripheral must be resolvable. Peripheral-named sections are not implicitly created.

### Dynamic `CommIrqs`

`bare-bsp` codegen emits `embassy_stm32::bind_interrupts!(pub struct CommIrqs { ... })` **dynamically** for whichever peripheral `peripheral` resolves to (`FDCAN1` -> `FDCAN1_IT0`/`FDCAN1_IT1`, `I2Cx` -> `I2Cx_EV`/`I2Cx_ER`, `I3Cx` -> `I3Cx_EV`/`I3Cx_ER`, `USARTx`/`UARTx` -> `USARTx`, etc.). `CommIrqs` is not restricted to a hardcoded `FDCAN1`/`I2C1`/`USART1` list; any auto-resolved or explicit peripheral gets correct interrupt bindings (e.g. `I2C2`, `I3C2`, `USART2`).

```ini
[communication host_bus]
protocol: i3c
bootloader: true
scl_pin: PB3
sda_pin: PB4
bitrate: 1000000
address: 0x40
# peripheral omitted: resolved to I3C2 on stm32h503; set `peripheral: I3C2` to override
```

### Compile-Time I2C / I3C Host Selection & Static Addressing

For the pure-Rust STM32H503 BareBoot target and the unified BareFOC supervisor, `protocol` is a **compile-time** choice: `i2c` emits `host_i2c` in BareBoot and `bus_i2c` in BareFOC, while `i3c` emits `host_i3c` / `bus_i3c`. On shared `PB3`/`PB4` pins, `i2c` resolves to `I2C2` (AF8) and `i3c` to `I3C2` (AF3); on `PB6`/`PB7`, `i2c` resolves to `I2C1` (AF4). Set `peripheral:` explicitly to override pin solving.

```ini
[communication host_bus]
protocol: i2c
peripheral: I2C2       # PB3/PB4 AF8 (omit to auto-resolve)
bootloader: true
scl_pin: PB3
sda_pin: PB4
address: 0x20          # static 7-bit address, 0x08..=0x77 (Board A); 0x21 for Board B
```

In native I2C mode `address` is a real static target address held in the `BBADDR01` magic flash slot and patchable per board with `flash_bareboot_swd.py --addr` — a single compiled bootloader binary serves all joints. BareBoot passes its `node_id` and `BUS_TYPE_I2C` through `SoftResetMailbox` on `JumpToApp`; BareFOC Tier 1 persists it to Tier 2 `H5FlashStorage` and, under `#[cfg(bus_i2c)]`, binds `Stm32I2cTarget` directly at cold boot / brownout with `I2C2_EV`/`I2C2_ER` ISR servicing and `0xF0` re-entry. See [BareBoot I2C Target](/bareboot/protocols/i2c/) and [FishyServo](/examples/fishyservo/).

---

## BareBoot-Only Model & Safe Inference

`bare-bsp` standardizes on the **BareBoot** 16 KiB bootloader layout (`app_origin = 0x08004000`, 16 KiB ping-pong NVM, 8 KiB CommitStore) whenever a bootloader is enabled. Legacy `bootloader.type` and `alt_i2c_peripheral` fields have been removed.

| Field | Inference / Requirement |
| :--- | :--- |
| `[bootloader] enabled` | Auto-inferred `true` if any `[communication ...]` sets `bootloader: true`; otherwise `false`. |
| `[bootloader] mailbox_address` | Auto-inferred as `ram_origin + ram_size - 8` (e.g. `0x20007FF8` for 32 KiB STM32H5/G4). |
| `[board] universal_led` / `power_led` / `warning_led` / `comm_led` | Optional role-based indicator LEDs (`!<PIN>` active-low, `<PIN>` active-high). `warning_led` may share the same pin and polarity as `power_led` (solid ON when healthy, 10 Hz rapid blink on fault). |
| `[motor_driver] topology` | Auto-inferred from `type`: `drv8411a` -> `h_bridge`; `drv8311`, `drv8316`, `generic_3pwm`, `generic_6pwm` -> `half_bridge`. |
| `[board] vbus_adc_peripheral` | Auto-resolved from `board.mcu` + `vbus_adc_pin` when `vbus_adc_pin` is set; explicit `vbus_adc_peripheral` overrides; invalid ADC pin without override is rejected. |
| `[communication <name>] peripheral` | Auto-assigned from `(board.mcu, protocol, pins)`; explicit `peripheral:` overrides; unknown/ambiguous pins error toward `peripheral:`. |
| `[safety]` | **Required section** with **mandatory `max_voltage`** (V). `max_current` defaults to `5.0` A, `temp_limit_mosfet` defaults to `85.0` C. Velocity limit accepts either `max_velocity` (RPM) or `max_velocity_rad` (rad/s), defaulting to `200.0` rad/s. |
| `[defaults]` | **Optional section**. Omit entirely for safe defaults, or override only the fields that differ (`node_id`, `pole_pairs`, `voltage_limit`, `current_limit`, `velocity_limit`, PID/LPF gains). |

---

## Compile-Time BSP Codegen (`bareFOC/build.rs`)

`bareFOC/build.rs` reads `BAREFOC_BOARD` (defaulting to `examples/microspora/barefoc.cfg`) via `bare_bsp::parse_barefoc_cfg()` and generates:
1. **`$OUT_DIR/memory.x`**: Linker script derived from `[board]` + `[memory]`. The layout follows the universal BareBoot partition contract (`bootloader | commit journal | application | NVM reserve`, guard at `RAM_END-48`, mailbox at `RAM_END-32`); `bare-bsp` validates page alignment and non-overlap of all regions at parse time, and the same derivation is cross-checked against `bareboot-partition` by host tests (STM32H503 golden: app at `0x0800_6000`, 90,112 B).
2. **`$OUT_DIR/bsp_generated.rs`**: Partition constants (`BOOTLOADER_ORIGIN`/`BOOTLOADER_SIZE`, `COMMIT_ORIGIN`/`COMMIT_LENGTH`, `APP_ORIGIN`/`APP_LENGTH`, `NVM_ORIGIN`/`NVM_LENGTH`, `GUARD_ADDR`, `MAILBOX_ADDR`, `RAM_END`, `FLASH_PAGE_SIZE`), typed `embassy_bsp` bindings, dynamic `CommIrqs` interrupt bindings for the resolved communication peripheral, `INITIAL_PINS`, `INITIAL_PIN_METAS`, `create_default_control_table()` (backed by `barefoc-registers`), and kinematics constants derived from the named `[kinematics <name>]` blocks (`KINEMATICS_JOINT_COUNT`, `KINEMATICS_COUPLING_MASK`, `KINEMATICS_SENSOR_MAP`, and per-joint `KINEMATICS_JOINTS`).
3. **Capability `--cfg` Flags**: `mcu_*`, `has_bootloader`, `bus_*`, `drv_*`, `sensor_*`, and `comm_rtt` (emitted only when a `[communication ...]` port declares `protocol: rtt` or the `rtt` cargo feature is enabled; without it, RTT initialization and logging compile out — see [RTT](/communication/rtt/)).

---

## Kinematics Joint Blocks

Each joint is a separate named section. `1dof` takes one `motor` and optional `sensor` (defaults to the motor index); `2dof` takes two distinct `motors` and optional `sensors` (defaults to the motors). Supported coupled pairs are `(0, 1)`, `(2, 3)`, and `(1, 2)`; other pairs are rejected at build time.

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 10.0
soft_limit_min_rad: -3.14159
soft_limit_max_rad: 3.14159

[kinematics wrist]
type: 2dof
motors: 1, 2
sensors: 1, 2
transmission: differential
diff_matrix: 0.5, 0.5, 0.5, -0.5
linkage_lengths: 1.0, 1.0, 1.0, 1.0
```

The build derives `KINEMATICS_COUPLING_MASK` and `KINEMATICS_SENSOR_MAP` from these declarations. At runtime the same coupling is exposed as the `CouplingMask` register (`0xE3`, u8 R/W, default `0x00`): bit `0x01` = motors `(0, 1)`, `0x02` = motors `(2, 3)`, `0x04` = motors `(1, 2)`. `0xE2` is reserved. Commander `KX <mask>` and Fibre `servo.assembly.config.coupling_mask` write the same register.

---

## Complete Example (`examples/miniata/barefoc.cfg`)

```ini
[board]
name: miniata-stm32h5
description: Miniata Ultra-Compact Integrated FOC Actuator (STM32H503KB)
mcu: stm32h503kbu6
universal_led: PC14
comm_led: PB8
# initial_pins is auto-derived from [motor_driver] and merged with any explicit entries

[communication host_bus]
protocol: uart
bootloader: true
tx_pin: PB6
rx_pin: PB7
bitrate: 250000
# peripheral omitted: resolved from (mcu, protocol, tx_pin, rx_pin); set `peripheral: USART1` to override

# [bootloader] is omitted: enabled=true, mailbox_address=0x20007FF8 are auto-inferred

[safety]
max_voltage: 12.6
max_current: 5.0
max_velocity_rad: 200.0
temp_limit_mosfet: 85.0

[defaults]
pid_angle_p: 25.0

[motor_driver]
type: drv8311
pwm_pin: PB5, PA9, PA8
en_pin: PB1, PB0, PA7
sleep_pin: PB15
fault_pin: ^!PB12

[sensor motor]
type: mt6701_ssi
bus: SPI2
clk_pin: PA12
data_pin: PA15
cs_pin: !PA11

[sensor output]
type: mt6701_ssi
bus: SPI2
cs_pin: !PC15
```

For sensorless BEMF commutation (`sensorless_bemf`), omit `bus:` and specify the ADC divider pins and optional slow-start / BEMF tuning keys (see [Sensorless BEMF](/sensors/sensorless_bemf/)):

```ini
[sensor motor]
type: sensorless_bemf
common_pin: PA0
phase_pins: PA1, PA2, PA3
bemf_divider_gain: 11.0
sine_start_mode: current
start_voltage_vf: 1.5
start_current_if: 1.0
changeover_elec_velocity: 250.0
reentry_elec_velocity: 180.0
timing_advance_deg: 0.0
blanking_fraction: 0.25
filter_samples: 3
bemf_timeout_us: 25000
```
---

## Multiple Motor Driver Slots

A board may declare **several** named `[motor_driver <name>]` sections. Each
block is one physical driver and occupies a contiguous range of motor channel
indices in declaration order; the generated BSP exposes one
`DriverSlot{i}Peripherals` struct and one `DriverSlotMeta` entry per block.

```ini
[motor_driver dc0]
type: drv8411a
topology: h_bridge
high_pwm_pin: PA6
low_pwm_pin: PB6

[motor_driver bldc0]
type: drv8311
topology: half_bridge
pwm_pin: PA8, PA9, PA10

[kinematics arm]
type: 2dof
motors: dc0, bldc0
```

### Symbolic kinematics references

`[kinematics <name>]` `motor` / `motors` fields accept either a numeric
channel index or a symbolic reference:

- `motor: 0` — classic numeric channel index.
- `motor: dc0` — all channels of the `dc0` block (must resolve to exactly one).
- `motor: dc0:1` — a specific channel inside a multi-channel block.

Symbolic references are resolved at parse time to canonical channel indices, so
runtime code and the control table are unchanged.

### Shared control pins

`sleep_pin`, driver-level `en_pin`, and `fault_pin` may be **the same physical
pin** across multiple `[motor_driver]` blocks (a common gate-driver `nSLEEP` or
`nFAULT` line). The shared pin is emitted once in `SharedDriverPins`, and each
slot receives a `SHARED_SLEEP_HANDLE_BITS` bit so it can enable/disable only
its own contribution without disturbing the other drivers.

The parser rejects:

- shared pins with mismatched **polarity** (`^` / `!`) or pull configuration,
- duplicate PWM / ADC / CS pins across slots,
- two slots claiming the same timer instance with incompatible frequency
  (board-wide `ClaimedTimers` validation).

### Capability flags

`bareFOC/build.rs` emits additive cfgs from the parsed board:
`has_dc`, `has_bldc_3pwm`, `has_bldc_6pwm`, `has_stepper`, `has_foc`,
`has_i2c_sensors`, `has_spi_sensors`, plus per-bus sensor cfgs. The unified
runner gates a slot arm on these flags, so a DC-only, BLDC-only, or mixed board
compiles from the same source tree with no per-board modules.
