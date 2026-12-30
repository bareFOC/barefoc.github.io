---
layout: default
title: "Rust Core"
parent: "Getting Started"
nav_order: 2
has_children: true
permalink: /getting_started/rust_core/
---

# Rust Core

For custom `#![no_std]` Rust firmware, bespoke control loops, or direct `BLDCMotor` APIs, import `barefoc-core`, `barefoc-drivers`, and `barefoc-hal` directly.

*(Prefer zero-code declarative board bring-up? See [Quick Config](/getting_started/simple_cfg/).)*

---

## Crate Architecture & Thin Runner Layer

Reusable control, sensing, kinematics, and protocol logic lives in the library crates so downstream firmware can depend on them without the `bareFOC` binary runner:

- **`barefoc-core`**: `#![no_std]` motor control, FOC/DC loops, `motor::UniversalSensorless` (`SensorlessMode`), `motor::dc::commissioning::{enter_calibration_probe, restore_calibration_probe, step_supervisor}`, `sensors::SharedSpiDevice`, `kinematics::{SharedServoState, DcRunnerState, KinematicsConfig, MotorChannel, build_dynamic_transmission}`, `current_sense::dc::DcCurrentSense`, and `control_table`.
- **`barefoc-drivers`**: Extended IC drivers, `universal_sensor::UniversalSensor` (feature `universal-sensor`), and `comms::bridge::{read_servo_register, write_servo_register}` (`RegisterBridge` for `SharedServoState` under `kinematics`).
- **`barefoc-comms`**: `barefoc_commander::kinematics::parse_unified_command` (`UnifiedCommand`) and `barefoc_multibus::seed_kinematics_boot_state`.
- **`barefoc-stm32`**: STM32 HAL peripherals, `Stm32Uid`/`bootloader::derive_uid_node_id`, and the re-exported `bootloader::{write_soft_reset_mailbox, REQUEST_APP, REQUEST_BOOTLOADER, REQUEST_CANBOOT, REQUEST_START_APP}` tokens.
- **`bareFOC/`**: Thin board-glue runner (`runners/board.rs`, `runners/comms.rs`, `runners/commands.rs`, `runners/foc.rs`, `runners/motor_channel.rs`) wiring generated `bare-bsp` peripherals into the library crates. `runners/foc.rs` is the single unified supervisor for FOC, hybrid, and DC-only boards; there is no separate DC runner module.

---

## Unified Multi-Topology Supervisor

`bareFOC/src/runners/foc.rs` is the only supervisor task. Capability flags emitted from `barefoc.cfg` select which channel variants exist, so there are no per-board runner modules:

| Board shape | Capability flags | Channel set |
|---|---|---|
| BLDC 3-PWM sensorless (Miniata) | `has_foc`, `has_bldc_3pwm`, `has_spi_sensors` | `MotorChannel::Foc` |
| BLDC 6-PWM smart driver (MicroSpora) | `has_foc`, `has_bldc_6pwm`, `drv_drv8316` | `MotorChannel::Foc` |
| Hybrid DC + BLDC (G431) | `has_foc`, `has_dc`, `has_bldc_3pwm` | `MotorChannel::Dc` + `MotorChannel::Foc` |
| DC-only (FishyServo) | `has_dc`, `not(has_foc)` | `MotorChannel::Dc` |

Two execution tiers share the loop:

1. **1 kHz supervisor tier** — command handling, safety evaluation, telemetry publication, `MotorControl::move_motor`, and `ActuatorAssembly` joint-to-motor mapping.
2. **PWM-rate FOC tier** — `MotorControl::loop_foc` for BLDC channels, run between supervisor ticks so modulation updates far faster than the DC/H-bridge path.

DC-only boards run the same task loop as hybrid boards instead of a separate runner: `runners/motor_channel.rs::dc_channel_views` hands `MotorChannel<&mut DCMotor, ()>` views to `ActuatorAssembly::step_motors`, while probe setup/restore, per-axis limit policy, and 2-DOF result application come from `barefoc_core::motor::dc::commissioning`.


## Unit Convention: Radians Internally, Degrees at the Human Boundary

BareFOC follows SimpleFOC and SI units strictly inside firmware and protocols:

- **Radians (`rad`, `rad/s`) everywhere internal:** FOC math, transforms, observers, PIDs, kinematics, LUTs, `ControlTable` registers, MultiBus/I2C/I3C/UART/CAN/Fibre wire formats, and core SimpleFOC-compatible APIs always use radians. This eliminates $57.2958\times$ gain/setpoint mismatch bugs across the control stack.
- **Degrees (`°`, `deg/s`) at human-facing boundaries:** GUIs (`bareConfig`), operator readouts, and convenience host accessors convert at the edge.

Canonical helpers:

- **`barefoc-core`**: `barefoc_core::math::{_RAD_TO_DEG, _DEG_TO_RAD, rad_to_deg, deg_to_rad}` (re-exported at the crate root).
- **`barefoc-master`**: `barefoc_master::{_RAD_TO_DEG, _DEG_TO_RAD, rad_to_deg, deg_to_rad}` plus non-breaking `*_deg` / `*_deg_per_s` helpers on `FishyServoNode` and `BldcFocNode` (`set_joint_target_deg`, `set_angle_deg`, `set_position_deg`, `set_velocity_deg_per_s`, `present_position_deg`, `present_velocity_deg_per_s`, `set_position_limits_deg`).

---

## Prerequisites

To use BareFOC, ensure your development environment includes:

1. **Rust Toolchain**:
   A modern stable Rust toolchain (Rust 1.75+ or newer) with the appropriate cross-compilation target:
   ```bash
   # For ARM Cortex-M4F / Cortex-M7F (e.g., STM32F4, STM32G4, STM32H7)
   rustup target add thumbv7em-none-eabihf

   # For ARM Cortex-M33F (e.g., STM32H5)
   rustup target add thumbv8m.main-none-eabihf

   # For RISC-V (e.g., WCH CH32V307)
   rustup target add riscv32imac-unknown-none-elf
   ```

2. **Probe Flashing & Debugging Tools**:
   `probe-rs` or `cargo-flash` for flashing and inspecting RTT debug output:
   ```bash
   cargo install probe-rs-tools
   ```

---

## Step-by-Step Guide

[Step 1: Cargo Setup](/getting_started/cargo_setup/){: .btn .btn-step }
[Step 2: Minimal Example](/getting_started/quickstart/){: .btn .btn-step }
