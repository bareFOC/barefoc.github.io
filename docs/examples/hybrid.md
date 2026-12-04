---
layout: default
title: "Hybrid Multi-Topology"
nav_order: 4
parent: "Examples"
permalink: /examples/hybrid/
---

# Hybrid Multi-Topology Runner

The `hybrid` example (`examples/hybrid/barefoc.cfg`) demonstrates the unified
BareFOC runner driving two different motor topologies from **one** firmware
image: a brushed DC motor on a DRV8411A H-bridge and a 3-PWM BLDC motor on a
DRV8311 half-bridge gate driver. The target is an STM32G431CB, chosen because
the hybrid layout requires three distinct timer instances and the H503KB lacks
`TIM2`/`PA10`.

## Configuration

Each physical driver is declared as its own named block. Kinematics reference
motors by **symbolic name**, not by a hard-coded channel index:

```ini
[board]
name: hybrid-g431
mcu: stm32g431cb
vbus_adc_peripheral: ADC1
vbus_adc_pin: PB1

[communication sensor_bus]
protocol: i2c
role: master
scl_pin: PB8
sda_pin: PB9

[motor_driver dc0]
type: drv8411a
topology: h_bridge
high_pwm_pin: PA6
low_pwm_pin: PB6
sleep_pin: !PB15
fault_pin: ^PA3
current_sense: lowside
current_adc_pin: PA5
ripropi_ohms: 1000.0

[motor_driver bldc0]
type: drv8311
topology: half_bridge
pwm_pin: PA8, PA9, PA10

[kinematics arm]
type: 2dof
motors: dc0, bldc0
sensor: 0, 1

[sensor s0]
type: tmag5273
bus: sensor_bus
motor: 0

[sensor s1]
type: tmag5273
bus: sensor_bus
motor: 1
```

## What the runner does

- `bareFOC/src/runners/foc.rs` performs a single `embassy_stm32::init`,
  ADC and storage bring-up, and initialises one `MultiBus` router for all
  host and sensor buses.
- `build_motor_channels!` expands the generated per-slot BSP into one
  `barefoc_core::kinematics::MotorChannel` per declared slot. DC slots become `MotorChannel::Dc`
  (1 kHz supervisor tier); BLDC 3-PWM/6-PWM and stepper slots become
  `MotorChannel::Foc` (high-rate FOC tier, `FOC_SUBSTEPS` iterations per
  supervisor tick).
- Shared control pins (`sleep_pin`, driver-level `en_pin`, `fault_pin`)
  are instantiated exactly once in `SharedDriverPins`; each driver gates the
  pin through its `SHARED_SLEEP_HANDLE_BITS` bit.

## Building

```sh
cd bareFOC
BAREFOC_BOARD=examples/hybrid/barefoc.cfg \
  cargo build --release --target thumbv7em-none-eabihf --features stm32g4
```

The release image is ~33 KB of flash, well inside the G431CB memory map.

## Related

- [Configuration Reference](/config_reference/)
- [Drivers & Inverters](/drivers/)
- [Kinematics](/kinematics/)
