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

BareBoot provides optimized, hardware-specific bootloader builds tailored to specific silicon architectures and embedded bus controllers. The table below lists every supported MCU family and its transport availability; follow the family link for the vendor guide (memory map, pinmux, and flashing details).

Legend: `[x]` verified on hardware, `[~]` supported / in progress, `[ ]` pending, `[-]` not available for this family. Mirrors the support matrix in `bareBoot/README.md`.

---

## All Supported MCUs & Transports

### STM32

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| STM32F0 | [~] | [~] | [~] | [-] | [ ] |
| STM32F1 | [~] | [x] | [~] | [-] | [~] |
| STM32F2 | [~] | [~] | [~] | [-] | [~] |
| STM32F4 | [~] | [~] | [~] | [-] | [~] |
| STM32F7 | [~] | [~] | [~] | [-] | [~] |
| STM32G0 | [ ] | [~] | [~] | [~] | [~] |
| STM32G431 | [~] | [~] | [~] | [-] | [~] |
| [**STM32H5**](/bareboot/targets/stm32/) | [~] | [x] | [x] | [~] | [~] |
| STM32H7 | [~] | [~] | [~] | [~] | [~] |
| STM32L4/L5 | [~] | [~] | [~] | [ ] | [~] |
| STM32U5 | [~] | [~] | [~] | [~] | [~] |

### WCH (CH32 / CH57x / CH58x / CH59x / CH64x)

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| CH32F1 family | [ ] | [~] | [ ] | [-] | [ ] |
| CH32V00x family | [-] | [~] | [ ] | [-] | [ ] |
| CH32V103 | [~] | [~] | [~] | [-] | [~] |
| [**CH32V203 / CH32V205 / CH32V208**](/bareboot/targets/ch32/) | [~] | [~] | [~] | [-] | [~] |
| CH32V303 / V305 / V307 | [~] | [~] | [~] | [-] | [~] |
| CH32V317 | [~] | [~] | [~] | [-] | [~] |
| CH32V4X7 / CH32H41X | [ ] | [~] | [~] | [ ] | [-] |
| CH32L103 / X0 / X3 | [ ] | [~] | [ ] | [-] | [ ] |
| CH32L102 | [ ] | [ ] | [ ] | [-] | [ ] |
| CH641 / CH643 / CH645 | [ ] | [?] | [?] | [ ] | [ ] |
| CH56x / CH57x / CH58x / CH59x | [ ] | [~] | [-] | [-] | [ ] |

### Puya (PY32)

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| PY32F0xx (PY32F002A / F003 / F030) | [-] | [~] | [~] | [-] | [-] |
| [**PY32F072**](/bareboot/targets/py32/) | [~] | [~] | [~] | [-] | [~] |

### Raspberry Pi

| MCU family | USB | UART | I2C | I3C | CAN |
|---|---:|---:|---:|---:|---:|
| [**RP2040**](/bareboot/targets/rp2/) | [~] | [~] | [~] | [ ] | [~] |
| [**RP2350**](/bareboot/targets/rp2/) | [x] | [~] | [~] | [ ] | [ ] |

---

## Architecture Selection Principles

Each target platform guide details:
1. **Memory Partition Layout**: Visual flash and SRAM layouts with exact sector, bank, and offset boundaries.
2. **Interrupt Vector Relocation**: Configuration of `SCB->VTOR` (Cortex-M) or `mtvec` (RISC-V) for clean application startup.
3. **Cross-Reset Cookie derived from `bl_vectors[0]`**: Dynamic resolution of the 64-bit boot request signature.
4. **Persistent Configuration Protection**: Dedicated storage sectors isolated from application flash writes (e.g. dual ping-pong config journals).
5. **Peripheral Pin Multiplexing**: Exact GPIO and alternate function assignments for bootloader communication ports.
