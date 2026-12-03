---
layout: default
title: "Getting Started"
nav_order: 1
parent: "BareBoot"
has_children: true
permalink: /bareboot/getting_started/
description: "Quickstart guide for building, configuring, and flashing BareBoot"
---

# Getting Started

BareBoot is a single-slot, handsfree bootloader designed for zero-button, zero-probe firmware updates over **I2C, MIPI I3C, UART, CAN, and USB**.

[Step 1: Config Reference](/bareboot/config_reference/){: .btn .btn-step }
[Step 2: Handsfree Entry](/bareboot/handsfree/){: .btn .btn-step }
[Targets](/bareboot/targets/){: .btn .btn-docs }
[Tools](/bareboot/tools/){: .btn .btn-docs }

---

## 1. Define Your Target (`bareboot.cfg` or `barefoc.cfg`)

You can configure BareBoot either with a standalone `bareboot.cfg` or directly from an existing `barefoc.cfg` (BareBoot reads `[board]`, `[memory]`, `[communication <name>]`, `[bootloader]`, and auto-derives safe pins from `[motor_driver]`):

```ini
[board]
name: stm32h503-actuator
mcu: stm32h503kbu6
universal_led: !PA1
comm_led: !PA0
initial_pins: !PB15, !PB1, !PB0, !PA7

[communication i3c2]
bootloader: true
scl_pin: PB3
sda_pin: PB4
bitrate: 1000000
address: 0x40

[bootloader]
boot_window_ms: 250
preserve_nvm: true
```

See the [Configuration Reference](/bareboot/config_reference/) for all options.

---

## 2. Build & Flash the Bootloader

### Option A: Using `bareConfig` (Recommended)
Open **bareConfig** -> **Setup** -> **Flash**, select your board or `bareboot.cfg`, and flash the bootloader over SWD (`probe-rs`).

### Option B: Command Line (`cargo`)
```bash
# STM32H503 (I3C / I2C, 16 KB slot at 0x08000000)
BAREBOOT_CONFIG=configs/bareboot-stm32h503.cfg \
  cargo build --release --target thumbv8m.main-none-eabihf -p bareboot-stm32h503-i3c

# CH32V203 (CAN / I2C / USB)
BAREBOOT_CONFIG=configs/bareboot.cfg \
  cargo build --release --target riscv32imac-unknown-none-elf -p bareboot-ch32v203
```

---

## 3. Flash Application Firmware Handsfree

Once BareBoot is installed in Sector 0, flash application `.bin` images without touching the board:

```bash
bareboot-cli flash --transport i3c --addr 0x40 firmware.bin
```

Or click **Flash** in **bareConfig** with **Preserve Calibration & Settings** enabled.

---

## Next Steps

- [Configuration Reference](/bareboot/config_reference/)
- [Handsfree Updates Architecture](/bareboot/handsfree/)
- [Target MCUs](/bareboot/targets/) (STM32H503, RP2350/RP2040, CH32V203)
- [Protocols & Transports](/bareboot/protocols/)
