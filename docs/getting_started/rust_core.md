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

- **`barefoc-core`**: `#![no_std]` motor control, FOC/DC loops, `motor::UniversalSensorless` (`SensorlessMode`), `sensors::SharedSpiDevice`, `kinematics::{SharedServoState, DcRunnerState, MotorChannel, build_dynamic_transmission}`, `current_sense::dc::DcCurrentSense`, and `control_table`.
- **`barefoc-drivers`**: Extended IC drivers, `universal_sensor::UniversalSensor` (feature `universal-sensor`), and `comms::bridge::{read_servo_register, write_servo_register}` (`RegisterBridge` for `SharedServoState` under `kinematics`).
- **`barefoc-comms`**: `barefoc_commander::kinematics::parse_unified_command` (`UnifiedCommand`) and `barefoc_multibus::seed_kinematics_boot_state`.
- **`barefoc-stm32`**: STM32 HAL peripherals, `Stm32Uid`/`bootloader::derive_uid_node_id`, and the re-exported `bootloader::{write_soft_reset_mailbox, REQUEST_APP, REQUEST_BOOTLOADER, REQUEST_CANBOOT, REQUEST_START_APP}` tokens.
- **`bareFOC/`**: Thin board-glue runner (`runners/board.rs`, `runners/comms.rs`, `runners/commands.rs`, `runners/foc.rs`, `runners/dc/mod.rs`) wiring generated `bare-bsp` peripherals into the library crates.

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
