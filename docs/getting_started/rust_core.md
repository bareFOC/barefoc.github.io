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
