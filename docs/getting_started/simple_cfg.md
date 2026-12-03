---
layout: default
title: "Quick Config"
parent: "Getting Started"
nav_order: 1
has_children: true
permalink: /getting_started/simple_cfg/
---

# Quick Config

Declarative `barefoc.cfg` quickstart: bring up and tune any supported or custom motor controller board without writing Rust firmware code. You describe your MCU, pins, gate driver, and sensors in a Klipper-style `barefoc.cfg` file, and `bareFOC/build.rs` + `bareConfig` synthesize `memory.x`, `$OUT_DIR/bsp_generated.rs`, and PWM timer assignments automatically.

```mermaid
flowchart LR
    Cfg["barefoc.cfg (Board / Pins / Limits)"] --> Build["bareFOC/build.rs + bare-bsp"]
    Build --> Mem["memory.x (Flash / RAM)"]
    Build --> Gen["bsp_generated.rs (Timers / DMA / Pins)"]
    Mem & Gen --> Bin["Compiled Firmware Binary"]
    Bin -->|"UART / I2C / I3C / CAN"| Tune["bareConfig Live Tuning"]
```

---

## 1. Create or Pick a `barefoc.cfg`

Start from one of the built-in examples (`bareFOC/examples/microspora/barefoc.cfg`, `fishyservo/barefoc.cfg`, or `miniata/barefoc.cfg`) or create your own `barefoc.cfg`:

```ini
[board]
name: my-actuator
description: Custom STM32G4 BLDC Driver
mcu: stm32g431cbu6
universal_led: PC6

[communication host_bus]
protocol: fdcan
tx_pin: PB9
rx_pin: PB8
bitrate: 1000000
# peripheral omitted: resolved to FDCANx; set `peripheral: FDCAN1` to override

[safety]
max_voltage: 24.0
max_current: 8.0
max_velocity_rad: 100.0

[defaults]
velocity_limit: 50.0

[motor_driver]
type: drv8316
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
cs_pin: !PC4
spi_bus: SPI3

[sensor motor]
type: mt6701
bus: SPI1
cs_pin: !PA4
```

See the [Config Reference](/config_reference/) for every section and Klipper pin modifier (`!`, `^`, `~`).

---

## 2. Build & Flash

Run from `bareFOC/` with `BAREFOC_BOARD` pointing to your `.cfg` file:

```bash
# MicroSpora (STM32G431, FDCAN)
BAREFOC_BOARD=examples/microspora/barefoc.cfg \
  cargo run --release --target thumbv7em-none-eabihf --features stm32g4

# Miniata (STM32H503, DRV8311H)
BAREFOC_BOARD=examples/miniata/barefoc.cfg \
  cargo run --release --target thumbv8m.main-none-eabihf --features stm32h5
```

---

## 3. Tune Live Without Recompiling

Once flashed, open **bareConfig** (Desktop or WebAssembly) to connect over UART, I2C, I3C, or CAN, tune PID gains and limits live, persist to non-volatile flash, or export updated settings back to `barefoc.cfg`.

---

## Next Steps

[Step 1: Config Reference](/config_reference/){: .btn .btn-step }
[Step 2: BareBoot Flashing](/getting_started/bareboot/){: .btn .btn-step }
[Step 3: bareConfig Workbench](/tools/bareconfig/){: .btn .btn-step }
