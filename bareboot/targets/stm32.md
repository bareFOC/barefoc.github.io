---
layout: default
title: "STM32"
nav_order: 1
has_children: true
parent: "Targets"
grand_parent: "BareBoot"
permalink: /bareboot/targets/stm32/
description: "BareBoot STM32 targets by model: STM32H503 (in-tree) and STM32G431"
---

# STM32

BareBoot targets are documented **per MCU model** — one page per model below, with package/density variants listed under their model (variants share the die and memory map; only package pinouts and cfg sizes differ). The partition map on each model page is derived from `bareboot.cfg [memory]` by the `bareboot-partition` crate (bootloader | commit journal | application | explicitly-sized reserve), so densities differ only in cfg values: changing `flash_size` / `reserve_size` (both required, sector multiples) moves only `APP_END`, while bootloader, commit, and app bases stay fixed.

## Supported models

| Model | Flash / SRAM | BareBoot status | Page |
|---|---|---|---|
| [**STM32H503**](/bareboot/targets/stm32/stm32h503/) | 128 KiB / 32 KiB (H503KB in-tree; family 64 KiB–1 MiB) | ✅ In-tree target (`stm32h503-i3c`), H503KB hardware-verified | [STM32H503](/bareboot/targets/stm32/stm32h503/) |
| [**STM32G431**](/bareboot/targets/stm32/stm32g431/) | 128 KiB / 32 KiB | 🔶 BareFOC HAL/app supported (`stm32g431cb`); BareBoot target pending | [STM32G431](/bareboot/targets/stm32/stm32g431/) |

Peripheral pin/AF tables are per-model (and per-package) — verify pinmux against the candidate part's datasheet before relying on an untested variant; each model page calls out its own caveats.
