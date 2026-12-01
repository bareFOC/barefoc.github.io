---
layout: default
title: "Targets"
nav_order: 4
parent: "BareBoot"
has_children: true
permalink: /bareboot/targets/
description: "Hardware targets, memory layout partitions, vector offsets, and flashing contracts"
---

# Target MCUs

BareBoot provides optimized, hardware-specific bootloader builds tailored to specific silicon architectures and embedded bus controllers.

[STM32H503](/bareboot/targets/stm32h5/){: .btn .btn-docs }
[RP2350 / RP2040](/bareboot/targets/rp2350/){: .btn .btn-docs }
[CH32V203](/bareboot/targets/ch32v203/){: .btn .btn-docs }
[PY32F072](/bareboot/targets/py32f072/){: .btn .btn-docs }

---

## Supported Target Platforms

| Target MCU | Architecture | Flash Size | Bootloader Slot | User App Base | Primary Bus Transports |
|---|---|---|---|---|---|
| <i class="fa fa-microchip bfoc-ico-blue" aria-hidden="true"></i> [**STM32H503**](/bareboot/targets/stm32h5/) | ARM Cortex-M33 (250 MHz) | 128 KB (16 sectors x 8 KB) | `0x08000000` (16 KB) | `0x08004000` (Sector 2) | I2C, MIPI I3C, UART |
| <i class="fa fa-microchip bfoc-ico-green" aria-hidden="true"></i> [**RP2350 / RP2040**](/bareboot/targets/rp2350/) | Dual ARM Cortex-M33 / Cortex-M0+ | 2 MB – 16 MB External XIP | `0x10000000` (32 KB incl. `COMMIT_STATE_XIP`) | `0x10008000` (App Slot) | USB CDC, UART, SWD Mailbox |
| <i class="fa fa-microchip bfoc-ico-amber" aria-hidden="true"></i> **STM32F103** | ARM Cortex-M3 (72 MHz) | 64 KB – 128 KB (1 KB/2 KB pages) | `0x08000000` (4 KB – 8 KB) | `0x08002000` | Classic bxCAN, UART |
| <i class="fa fa-microchip bfoc-ico-cyan" aria-hidden="true"></i> **STM32G0B1** | ARM Cortex-M0+ (64 MHz) | 128 KB – 512 KB (2 KB pages) | `0x08000000` (8 KB) | `0x08002000` | FDCAN, UART, USB |
| <i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> [**CH32V203**](/bareboot/targets/ch32v203/) | QingKe RISC-V (144 MHz) | 64 KB (Page size: 256 bytes) | `0x08000000` (8 KB) | `0x08002000` | USB 2.0 FS, UART, CAN |
| <i class="fa fa-microchip bfoc-ico-ok" aria-hidden="true"></i> [**PY32F072**](/bareboot/targets/py32f072/) | ARM Cortex-M0+ | 128 KB (4 KB sectors / 128 B pages) | `0x08000000` (16 KB) | `0x08004000` (112 KB slot) | UART, I2C, SWD Mailbox |

---

## Architecture Selection Principles

Each target platform guide details:
1. **Memory Partition Layout**: Visual flash and SRAM layouts with exact sector, bank, and offset boundaries.
2. **Interrupt Vector Relocation**: Configuration of `SCB->VTOR` (Cortex-M) or `mtvec` (RISC-V) for clean application startup.
3. **Cross-Reset Cookie derived from `bl_vectors[0]`**: Dynamic resolution of the 64-bit boot request signature.
4. **Persistent Configuration Protection**: Dedicated storage sectors isolated from application flash writes (e.g. dual ping-pong config journals).
5. **Peripheral Pin Multiplexing**: Exact GPIO and alternate function assignments for bootloader communication ports.
