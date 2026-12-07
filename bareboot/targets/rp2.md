---
layout: default
title: "RP2 (RP2040 / RP2350)"
nav_order: 2
has_children: true
parent: "Targets"
grand_parent: "BareBoot"
permalink: /bareboot/targets/rp2/
description: "BareBoot RP2 targets by model: RP2040 and RP2350 XIP layouts"
---

# RP2 (RP2040 / RP2350)

BareBoot targets are documented **per MCU model** — package variants are listed under their model page, not paged separately. Both models share the unified 32 KiB BareBoot XIP flash layout, the core monotonic commit journal in `COMMIT_STATE_XIP`, an SRAM-top cookie mailbox, and ROM BOOTSEL/UF2 hardware fallback; the model pages carry the concrete maps (the RP2040 additionally needs its 256-byte `BOOT2` stage).

## Supported models

| Model | SRAM (physical) | BareBoot status | Page |
|---|---|---|---|
| [**RP2040**](/bareboot/targets/rp2/rp2040/) | 264 KiB | ✅ In-tree target (`rp2040-usb`, embassy-rp `rp2040`) | [RP2040](/bareboot/targets/rp2/rp2040/) |
| [**RP2350**](/bareboot/targets/rp2/rp2350/) | 520 KiB | 🔶 In-tree target (`rp2350-usb`, embassy-rp `rp235xa`); B package needs `rp235xb` + pinmux check | [RP2350](/bareboot/targets/rp2/rp2350/) |

The application slot is capped at `0x10140000` (1.25 MiB) on both chips regardless of attached XIP flash size; on RP2350 the 1 MiB above the cap is the reserved `SYSTEM_FS` area the bootloader never touches. Linker `RAM` regions size the *bootloader image only* — app stack validation and top-of-RAM mailbox placement always derive from physical RAM end (`0x20042000` RP2040, `0x20082000` RP2350).
