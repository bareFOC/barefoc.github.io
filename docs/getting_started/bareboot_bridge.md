---
layout: default
title: "BareBoot"
nav_order: 3
parent: "Getting Started"
permalink: /getting_started/bareboot/
---

# BareBoot

Bootloader and flashing workflow using **BareBoot**, BareFOC's single-slot handsfree bootloader ecosystem. Once flashed to Sector 0, BareBoot lets you update application firmware over **MIPI I3C, I2C, CAN, UART, or USB** without pressing boot buttons or attaching an SWD probe.

---

## How `bareboot.cfg` Relates to `barefoc.cfg`

`barefoc.cfg` and `bareboot.cfg` share the exact same Klipper-style `.cfg` schema. A `bareboot.cfg` file is simply the 4-section bootloader subset of `barefoc.cfg`:

| Section | In `bareboot.cfg` | In `barefoc.cfg` | Purpose |
|---|---|---|---|
| `[board]` | Yes | Yes | MCU target, clock, and `[board] initial_pins` safe boot states |
| `[memory]` | Optional | Optional | Flash/RAM/bootloader/app/NVM boundaries (auto-derived from `mcu` when omitted) |
| `[communication <name>]` | Yes | Yes | Bootloader-facing transport; arbitrary `<name>`, **mandatory `protocol`** (`i2c`\|`i3c`\|`uart`\|`spi`\|`can`\|`fdcan`\|`usb`\|`rtt`), `bootloader: true`, pins, bitrate/address; `peripheral` auto-resolved from `(mcu, protocol, pins)` with optional `peripheral:` override; both `bareboot.cfg` (`parse_bareboot_cfg`) and `barefoc.cfg` reject a missing `protocol` |
| `[bootloader]` | Yes | Yes | Boot window (`boot_window_ms`), NVM preservation, status LED, mailbox |
| `[motor_driver]` / `[sensor]` / `[defaults]` | No | Yes | Motor control hardware; `bareConfig` auto-derives `initial_pins` from `[motor_driver]` |

Because of this shared schema, `bareConfig` automatically synthesizes a complete `bareboot.cfg` profile directly from your board's `barefoc.cfg`.

---

## Safe Boot Pins (`[board] initial_pins`)

Before entering the bootloader wait window, BareBoot drives `[board] initial_pins` immediately at reset so gate drivers stay disabled (`!PB15` for `nSLEEP` low, `!PB1`/`!PB0`/`!PA7` for bridge enables low). When `[motor_driver]` is present in `barefoc.cfg`, these safe states are auto-derived and merged with any explicit `[board] initial_pins` overrides.

---

## Flashing Both with `bareConfig`

1. Open **bareConfig** -> **Setup** -> **Flash**.
2. Flash **BareBoot** once via SWD (`probe-rs`) or your initial programmer.
3. From then on, flash **BareFOC** application firmware handsfree over I3C, I2C, CAN, or UART with **Preserve Calibration & Settings (NVM)** enabled.

For full bootloader architecture, target memory maps (STM32H503, RP2350, CH32V203), and wire protocols, visit the [**BareBoot Documentation Portal**](/bareboot/).

[BareBoot Portal](/bareboot/){: .btn .btn-docs }
[Bootloader Soft-Reset](/platforms/bootloader/){: .btn .btn-docs }
