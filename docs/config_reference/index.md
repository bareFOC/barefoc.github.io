---
layout: default
title: "Configuration Reference"
nav_order: 4
has_children: false
permalink: /config_reference/
---

# `barefoc.cfg` Quick Reference

BareFOC uses a Klipper-style INI `.cfg` format (`[section name]`, `key: value`, `#` comments, unquoted pin modifiers `^` / `~` / `!`, and comma-separated lists). It is parsed at compile time by [`bare-bsp`](https://github.com/bareFOC/barefoc-project) (`bareFOC/build.rs`) and at runtime by `bareConfig` and `bareBoot`.

---

## Section Map (Where Each Section Is Documented)

| Section | Purpose | Detailed Guide |
| :--- | :--- | :--- |
| `[board]` | MCU target, board name, `status_leds`, `vbus_adc_*`, and shared `initial_pins` | [Bootloader & Flashing](/getting_started/bareboot/) / [BareBoot Config](/bareboot/config_reference/) |
| `[memory]` | Optional flash/RAM/app/NVM overrides (auto-derived from `board.mcu` + `[bootloader]`) | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[bootloader]` | `enabled`, `type` (`bareboot` / `katapult`), `boot_window_ms`, `mailbox_address` | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[communication <name>]` | Host & internal buses (`uart1`, `i2c1`, `i3c2`, `fdcan1`, `spi1`) | [Communication & GUI](/communication/) |
| `[gate_driver]` | Inverter topology, PWM/enable/sleep/fault pins, auto-solved timers | [Drivers & Inverters](/drivers/) |
| `[sensor <name>]` | Rotary angle sensors (`mt6701_ssi`, `tmag5273`, `as5048`, shared SPI/I2C) | [Sensors & Encoders](/sensors/) |
| `[safety]` | Hard voltage, current, velocity, and MOSFET thermal bounds | [Actuators & Motors](/actuators/) |
| `[defaults]` | Factory node ID, pole pairs, PID gains, and LPF time constants | [Actuators & Motors](/actuators/) |
| `[kinematics]` | Optional gear ratio and transmission presets | [Actuators & Motors](/actuators/) |

---

## Compile-Time BSP Codegen (`bareFOC/build.rs`)

`bareFOC/build.rs` reads `BAREFOC_BOARD` (defaulting to `examples/microspora/barefoc.cfg`) via `bare_bsp::parse_barefoc_cfg()` and generates:
1. **`$OUT_DIR/memory.x`**: Linker script derived from `[board]` + `[memory]`.
2. **`$OUT_DIR/bsp_generated.rs`**: Typed `embassy_bsp` bindings, `INITIAL_PINS`, `INITIAL_PIN_METAS`, and `create_default_control_table()` (backed by `barefoc-registers`).
3. **Capability `--cfg` Flags**: `mcu_*`, `has_bootloader`, `bus_*`, `drv_*`, and `sensor_*`.

---

## Complete Example (`examples/miniata/barefoc.cfg`)

```ini
[board]
name: miniata-stm32h5
description: Miniata Ultra-Compact Integrated FOC Actuator (STM32H503KB)
mcu: stm32h503kbu6
status_leds: PC14, PB8
# initial_pins is auto-derived from [gate_driver] and merged with any explicit entries

[communication uart1]
bootloader: true
alt_i2c_peripheral: I2C1
tx_pin: PB6
rx_pin: PB7
bitrate: 250000

[bootloader]
type: katapult
mailbox_address: 0x20007FF8

[safety]
max_voltage_v: 12.6
max_current_a: 5.0
max_velocity_rad_s: 200.0
temp_limit_mosfet_c: 85.0

[defaults]
node_id: 1
pole_pairs: 7
voltage_limit: 6.0
current_limit: 2.0
velocity_limit: 100.0
pid_velocity_p: 0.25
pid_velocity_i: 3.5
pid_velocity_d: 0.001
pid_velocity_output_ramp: 100.0
pid_angle_p: 25.0
pid_angle_i: 0.0
pid_angle_d: 0.05
lpf_velocity_tf: 0.015
lpf_angle_tf: 0.0

[gate_driver]
type: drv8311
topology: half_bridge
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
