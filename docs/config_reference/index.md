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
| `[board]` | MCU target, board name, `status_leds`, `vbus_adc_*`, and shared `initial_pins` | [Bootloader & Flashing](/getting_started/bareboot/) / [BareBoot Config](/bareboot/config_reference/) |
| `[memory]` | Optional flash/RAM/app/NVM overrides (auto-derived from `board.mcu` + `[bootloader]`) | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[bootloader]` | Optional BareBoot overrides (`enabled`, `boot_window_ms`, `mailbox_address`, `status_led` — all auto-inferred) | [BareBoot Config Reference](/bareboot/config_reference/) |
| `[communication <name>]` | Host & internal buses (`uart1`, `i2c1`, `i3c2`, `fdcan1`, `spi1`) | [Communication & GUI](/communication/) |
| `[gate_driver]` | Inverter `type`, optional `topology` (inferred for `drv8311`/`drv8316`/`drv8411a`), PWM/enable/sleep/fault pins | [Drivers & Inverters](/drivers/) |
| `[sensor <name>]` | Rotary angle sensors (`mt6701_ssi`, `tmag5273`, `as5048`, shared SPI/I2C) | [Sensors & Encoders](/sensors/) |
| `[safety]` | Required safety bounds: mandatory `max_voltage`, optional `max_current`, `max_velocity` (RPM) or `max_velocity_rad` (rad/s), `temp_limit_mosfet` | [Actuators & Motors](/actuators/) |
| `[defaults]` | Optional factory overrides (`node_id`, `pole_pairs`, PID gains, LPF time constants) | [Actuators & Motors](/actuators/) |
| `[kinematics]` | Optional gear ratio and transmission presets | [Actuators & Motors](/actuators/) |

---

## BareBoot-Only Model & Safe Inference

`bare-bsp` standardizes on the **BareBoot** 16 KiB bootloader layout (`app_origin = 0x08004000`, 16 KiB ping-pong NVM, 8 KiB CommitStore) whenever a bootloader is enabled. Legacy `bootloader.type` and `alt_i2c_peripheral` fields have been removed.

| Field | Inference / Requirement |
| :--- | :--- |
| `[bootloader] enabled` | Auto-inferred `true` if any `[communication ...]` sets `bootloader: true`; otherwise `false`. |
| `[bootloader] mailbox_address` | Auto-inferred as `ram_origin + ram_size - 8` (e.g. `0x20007FF8` for 32 KiB STM32H5/G4). |
| `[bootloader] status_led` | Auto-inferred from `board.status_leds[0]`. |
| `[gate_driver] topology` | Auto-inferred from `type`: `drv8411a` -> `h_bridge`; `drv8311`, `drv8316`, `generic_3pwm`, `generic_6pwm` -> `half_bridge`. |
| `[safety]` | **Required section** with **mandatory `max_voltage`** (V). `max_current` defaults to `5.0` A, `temp_limit_mosfet` defaults to `85.0` C. Velocity limit accepts either `max_velocity` (RPM) or `max_velocity_rad` (rad/s), defaulting to `200.0` rad/s. |
| `[defaults]` | **Optional section**. Omit entirely for safe defaults, or override only the fields that differ (`node_id`, `pole_pairs`, `voltage_limit`, `current_limit`, `velocity_limit`, PID/LPF gains). |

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
tx_pin: PB6
rx_pin: PB7
bitrate: 250000

# [bootloader] is omitted: enabled=true, mailbox_address=0x20007FF8, status_led=PC14 are auto-inferred

[safety]
max_voltage: 12.6
max_current: 5.0
max_velocity_rad: 200.0
temp_limit_mosfet: 85.0

[defaults]
pid_angle_p: 25.0

[gate_driver]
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
