---
layout: default
title: "Expert: Rust Core"
nav_order: 3
has_children: true
permalink: /getting_started/
---

# Expert: Rust Core (`barefoc-core`)

For custom `#![no_std]` Rust firmware, bespoke control loops, or direct `BLDCMotor` APIs, import `barefoc-core`, `barefoc-drivers`, and `barefoc-hal` directly:

- [**Cargo Setup**](/getting_started/cargo_setup/): Crate dependencies, Cargo feature flags, and HAL bridges.
- [**Minimal Example**](/getting_started/quickstart/): Complete `#![no_std]` Embassy `BLDCMotor` control loop.

*(Prefer zero-code declarative board bring-up? See [Simple: Quick Config](/getting_started/simple_cfg/).)*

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

## Getting Started Sections

- [**Simple: `barefoc.cfg` Quickstart**](/getting_started/simple_cfg/): Zero-code board bring-up using Klipper-style `barefoc.cfg` (`BAREFOC_BOARD=... cargo run`).
- [**Expert (`barefoc-core`): Cargo Configuration & Features**](/getting_started/cargo_setup/): Setting up `Cargo.toml`, choosing feature flags, linking hardware platforms, and memory layout.
- [**Expert (`barefoc-core`): Minimal Working Example**](/getting_started/quickstart/): Step-by-step walkthrough of instantiating drivers, configuring sensors, and running velocity control loops in Rust.
- [**Bootloader & Flashing (`bareBoot`)**](/getting_started/bareboot/): How `bareboot.cfg` shares `barefoc.cfg`, `[board] initial_pins` safe startup, and handsfree flashing via `bareConfig`.
