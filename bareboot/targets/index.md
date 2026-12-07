---
layout: default
title: "Targets"
nav_order: 5
parent: "BareBoot"
has_children: true
permalink: /bareboot/targets/
description: "Hardware targets by vendor: memory layout partitions, vector offsets, and flashing contracts"
---

# Target MCUs

BareBoot provides optimized, hardware-specific bootloader builds organized
by silicon vendor. Each vendor page covers its supported microcontrollers,
memory partitions, vector relocation, and bus transports.

[STM32](/bareboot/targets/stm32/){: .btn .btn-docs }
[RP2](/bareboot/targets/rp2/){: .btn .btn-docs }
[CH32](/bareboot/targets/ch32/){: .btn .btn-docs }
[PY32](/bareboot/targets/py32/){: .btn .btn-docs }

---

## All Supported MCUs & Transports

Legend: `[x]` verified on hardware, `[~]` supported / in progress,
`[ ]` pending, `[-]` not available for this family. Mirrors the
support matrix in `bareBoot/README.md`.

### STM32

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| STM32F0 | [~] | [~] | [~] | [-] | [ ] |
| STM32F1 | [~] | [x] | [~] | [-] | [~] |
| STM32F2 | [~] | [~] | [~] | [-] | [~] |
| STM32F4 | [~] | [~] | [~] | [-] | [~] |
| STM32F7 | [~] | [~] | [~] | [-] | [~] |
| STM32G0 | [ ] | [~] | [~] | [~] | [~] |
| STM32G4 | [~] | [~] | [~] | [ ] | [~] |
| STM32H5 | [~] | [x] | [x] | [~] | [~] |
| STM32H7 | [~] | [~] | [~] | [~] | [~] |
| STM32L4/L5 | [~] | [~] | [~] | [ ] | [~] |
| STM32U5 | [~] | [~] | [~] | [~] | [~] |

### WCH (CH32 / CH57x / CH58x / CH59x / CH64x)

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| CH32F1 family | [ ] | [~] | [ ] | [-] | [ ] |
| CH32V00x family | [-] | [~] | [ ] | [-] | [ ] |
| CH32V103 | [~] | [~] | [~] | [-] | [~] |
| CH32V203 / CH32V205 / CH32V208 | [~] | [~] | [~] | [-] | [~] |
| CH32V303 / V305 / V307 | [~] | [~] | [~] | [-] | [~] |
| CH32V317 | [~] | [~] | [~] | [-] | [~] |
| CH32V4X7 / CH32H41X | [ ] | [~] | [~] | [ ] | [-] |
| CH32L103 / X0 / X3 | [ ] | [~] | [ ] | [-] | [ ] |
| CH641 / CH643 / CH645 | [ ] | [?] | [?] | [ ] | [ ] |
| CH56x / CH57x / CH58x / CH59x | [ ] | [~] | [-] | [-] | [ ] |

### Puya (PY32)

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| PY32F0xx (PY32F002A / F003 / F030) | [-] | [~] | [~] | [-] | [-] |
| PY32F072 | [~] | [~] | [~] | [-] | [~] |

### Raspberry Pi

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| RP2040 | [~] | [~] | [~] | [ ] | [~] |
| RP2350 | [x] | [~] | [~] | [ ] | [ ] |

---

## STM32

<i class="fa fa-microchip bfoc-ico-blue" aria-hidden="true"></i> [**STM32 (ARM Cortex-M)**](/bareboot/targets/stm32/):
STM32H5 (Cortex-M33) targets with sectorized flash, `VTOR` relocation,
I2C/I3C/UART/USB transports, and dual ping-pong config storage. STM32F1/F0
family devices (STM32F103, STM32G0B1) are on the roadmap.

| Target MCU | Architecture | Flash Size | Bootloader Slot | User App Base | Primary Bus Transports |
|---|---|---|---|---|---|
| **STM32H503** | ARM Cortex-M33 (250 MHz) | 128 KB (16 sectors × 8 KB) | `0x08000000` (16 KB) | `0x08006000` (Sector 3, after commit journal) | I2C, MIPI I3C, UART |
| STM32F103 | ARM Cortex-M3 (72 MHz) | 64 KB – 128 KB | `0x08000000` (4–8 KB) | `0x08002000` | Classic bxCAN, UART |
| STM32G0B1 | ARM Cortex-M0+ (64 MHz) | 128 KB – 512 KB | `0x08000000` (8 KB) | `0x08002000` | FDCAN, UART, USB |

## RP2 (RP2040 / RP2350)

<i class="fa fa-microchip bfoc-ico-green" aria-hidden="true"></i> [**RP2**](/bareboot/targets/rp2/):
Raspberry Pi RP2040/RP2350 targets with external XIP flash, the
`COMMIT_STATE_XIP` dual-image boundary, USB CDC / UART transports, and
the SRAM-top cookie mailbox.

| Target MCU | Architecture | Flash Size | Bootloader Slot | User App Base | Primary Bus Transports |
|---|---|---|---|---|---|
| **RP2350 / RP2040** | Dual ARM Cortex-M33 / Cortex-M0+ | 2 MB – 16 MB External XIP | `0x10000000` (32 KB incl. `COMMIT_STATE_XIP`) | `0x10008000` (App Slot) | USB CDC, UART, SWD Mailbox |

## CH32

<i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> [**CH32**](/bareboot/targets/ch32/):
WCH CH32V203 (QingKe RISC-V) targets with page-erase flash, `mtvec`
relocation, and USB/UART/CAN transports.

| Target MCU | Architecture | Flash Size | Bootloader Slot | User App Base | Primary Bus Transports |
|---|---|---|---|---|---|
| **CH32V203** | QingKe RISC-V (144 MHz) | 64 KB (256-byte pages) | `0x08000000` (8 KB) | `0x08002000` | USB 2.0 FS, UART, CAN |

## PY32

<i class="fa fa-microchip bfoc-ico-ok" aria-hidden="true"></i> [**PY32**](/bareboot/targets/py32/):
Puya PY32 (ARM Cortex-M0+) targets with a compact 16 KB bootloader slot
and UART/I2C transports over the shared Cortex-M architecture layer.

| Target MCU | Architecture | Flash Size | Bootloader Slot | User App Base | Primary Bus Transports |
|---|---|---|---|---|---|
| **PY32F072** | ARM Cortex-M0+ | 128 KB (4 KB sectors / 128 B pages) | `0x08000000` (16 KB) | `0x08005000` (92 KB slot, after commit journal) | UART, I2C, SWD Mailbox |

---

## Architecture Selection Principles

Each vendor guide details:
1. **Memory Partition Layout**: Visual flash and SRAM layouts with exact sector, bank, and offset boundaries.
2. **Interrupt Vector Relocation**: Configuration of `SCB->VTOR` (Cortex-M) or `mtvec` (RISC-V) for clean application startup.
3. **Cross-Reset Cookie derived from `bl_vectors[0]`**: Dynamic resolution of the 64-bit boot request signature.
4. **Persistent Configuration Protection**: Dedicated storage sectors isolated from application flash writes (e.g. dual ping-pong config journals).
5. **Peripheral Pin Multiplexing**: Exact GPIO and alternate function assignments for bootloader communication ports.
