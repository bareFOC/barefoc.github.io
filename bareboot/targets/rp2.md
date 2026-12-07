---
layout: default
title: "RP2 (RP2040 / RP2350)"
nav_order: 2
parent: "Targets"
grand_parent: "BareBoot"
permalink: /bareboot/targets/rp2/
description: "BareBoot target guide for RP2350 and RP2040: 32 KiB bootloader, COMMIT_STATE_XIP, SRAM-top cookie mailbox, and RP2040 boot2"
---

# RP2350 & RP2040

The **RP2350** (`rp2350-usb`, dual ARM Cortex-M33, 520 KiB SRAM) and **RP2040** (`rp2040-usb`, dual ARM Cortex-M0+, 264 KiB SRAM) targets share a unified 32 KiB BareBoot XIP flash layout with a dedicated commit-state sector (`COMMIT_STATE_XIP`), an SRAM-top cookie mailbox, and ROM BOOTSEL/UF2 hardware fallback.

---

## Supported MCUs

| MCU | SRAM (physical) | Bootloader | Application base | Status |
|---|---|---|---|---|
| **RP2350A** | 520 KiB | `0x10000000` (28 KiB + 4 KiB commit at `0x10007000`) | `0x10008000` | In-tree target (`rp2350-usb`, embassy-rp `rp235xa`) |
| RP2350B | 520 KiB | `0x10000000` (28 KiB + 4 KiB commit) | `0x10008000` | Same die/memory map; needs `rp235xb` feature + pinmux check — untested |
| **RP2040** | 264 KiB | `0x10000000` (BOOT2 256 B + 28 KiB + 4 KiB commit) | `0x10008000` | In-tree target (`rp2040-usb`, embassy-rp `rp2040`) |

The application slot is capped at `0x10140000` (1.25 MiB) on both chips
regardless of attached XIP flash size; on RP2350 the 1 MiB above the cap
is the reserved `SYSTEM_FS` area the bootloader never touches. Linker
`RAM` regions size the *bootloader image only* — app stack validation
and top-of-RAM mailbox placement always derive from physical RAM end
(`0x20042000` RP2040, `0x20082000` RP2350).

---

## 1. Unified 32 KiB Bootloader & XIP Flash Layout

Both `rp2350-usb` and `rp2040-usb` reserve the first 32 KiB of external QSPI/XIP flash (`0x1000_0000 .. 0x1000_8000`) for BareBoot and its commit-state sector, placing the single application slot at `0x1000_8000`:

| XIP Address Range | Size | Region | Target Notes |
|---|---|---|---|
| `0x1000_0000` – `0x1000_00FF` | 256 B | `BOOT2` (`rp2040-usb` only) | RP2040 QSPI stage-2 bootloader (`boot2`) |
| `0x1000_0000` / `0x1000_0100` – `0x1000_6FFF` | 28 KiB (or `28K - 0x100`) | `FLASH` (BareBoot Code) | `rp2350-usb` starts at `0x1000_0000`; `rp2040-usb` starts at `0x1000_0100` after `BOOT2` |
| `0x1000_7000` – `0x1000_7FFF` | 4 KiB | `STATE` (`COMMIT_STATE_XIP`) | Dedicated commit-state sector (last 4 KiB of the 32 KiB bootloader slot) |
| `0x1000_8000` – `0x1013_FFFF` | 1248 KiB (`0x13_8000`) | `APP_BASE` .. `APP_END` | Single user application slot |
| `0x1014_0000` – `0x1023_FFFF` | 1024 KiB | `SYSTEM_FS` | Filesystem region never touched by BareBoot |

### Flash Partition Diagram

```mermaid
flowchart TD
    subgraph FlashXIP ["RP2350 / RP2040 External XIP Flash (0x1000_0000)"]
        direction TB
        B2["0x1000_0000 – 0x1000_00FF (256 B)<br/><b>BOOT2</b> (rp2040-usb only)"]
        BL["0x1000_0000 / 0x1000_0100 – 0x1000_6FFF (28 KiB)<br/><b>BareBoot USB Bootloader</b>"]
        CS["0x1000_7000 – 0x1000_7FFF (4 KiB)<br/><b>COMMIT_STATE_XIP</b> (BBST record)"]
        APP["0x1000_8000 – 0x1013_FFFF (1248 KiB)<br/><b>Application Slot</b> (APP_BASE .. APP_END)"]
        SYS["0x1014_0000 – 0x1023_FFFF (1024 KiB)<br/><b>SYSTEM_FS</b> (Never touched by BareBoot)"]
    end

    B2 --> BL
    BL -- "should_enter_recovery() == false" --> APP
    BL -. "Reads via XIP_NOCACHE (0x1400_0000)" .-> CS
    APP -. "Writes COOKIE to SRAM-top mailbox + sys_reset()" .-> BL
```

---

## 2. `COMMIT_STATE_XIP` (`0x1000_7000`) & Torn-Update Protection

The commit record lives in the last 4 KiB sector of BareBoot's 32 KiB slot (`COMMIT_STATE_XIP = 0x1000_7000`), outside the application slot so a failed or interrupted transfer cannot corrupt commit metadata.

- **Uncached Read**: On hardware, `commit_state::read()` reads 16 bytes through the `XIP_NOCACHE` alias (`0x1400_0000 + 0x7000`) to bypass XIP cache lines.
- **16-Byte Record Format** (one flash page write):
  - Word 0: `MAGIC` (`0x4242_5354`, `"BBST"`)
  - Word 1: `state` (`STATE_VALID = 1`, `STATE_UPDATE_IN_PROGRESS = 2`)
  - Word 2: `!state` (bitwise complement)
  - Word 3: `!MAGIC` (`MAGIC ^ 0xFFFF_FFFF`)
- **Conservative Recovery**: Any mismatch in magic, complement, or state (including erased `0xFF` flash or a torn write) decodes to `CommitState::Invalid`, keeping the device in bootloader recovery mode.

---

## 3. SRAM-Top Cookie Mailbox & Boot Decision

Both `rp2350-usb` and `rp2040-usb` use an SRAM-top cookie mailbox derived dynamically from the bootloader's initial stack pointer (`mailbox_from_initial_sp(initial_sp)`):

- **Cookie Value**: `REQUEST_BOOTLOADER = 0x5984_E3FA_6CA1_589B`
- **SRAM Bounds**:
  - `rp2040-usb`: `RAM_BASE = 0x2000_0000`, `RAM_END = 0x2004_2000` (264 KiB SRAM; bootloader `memory.x` reserves 16 KiB starting at `0x2000_0000`)
  - `rp2350-usb`: `RAM_BASE = 0x2000_0000`, `RAM_END = 0x2008_2000` (520 KiB SRAM; bootloader `memory.x` reserves 16 KiB starting at `0x2000_0000`)
- **Mailbox Alignment**: `mailbox_from_initial_sp()` validates that the initial SP lies within `[RAM_BASE, RAM_END)` and is 8-byte aligned (`(initial_sp & 7) == 0`).

### Boot Decision (`should_enter_recovery`)

On reset, BareBoot enters recovery mode if **any** of the following hold:
1. `cookie_present(cookie)` is true (`cookie == 0x5984_E3FA_6CA1_589B`).
2. `!valid_app_vector(sp, pc)`: Application SP must be within `[RAM_BASE, RAM_END]`, and reset PC must have the Thumb bit set (`pc & 1 == 1`) within `[0x1000_8000, 0x1020_8000)`.
3. `!commit.is_valid()`: `COMMIT_STATE_XIP` at `0x1000_7000` is not `CommitState::Valid`.

---

## 4. RP2040 `BOOT2` Stage-2 Note

Unlike RP2350, the RP2040 bootrom requires a 256-byte `BOOT2` XIP stage-2 image at `0x1000_0000 .. 0x1000_00FF` to configure QSPI flash before executing from XIP. In `rp2040-usb/memory.x`, `BOOT2` occupies the first `0x100` bytes and BareBoot's vector table and code (`FLASH`) begin at `0x1000_0100` (`LENGTH = 28K - 0x100`), keeping `COMMIT_STATE_XIP` aligned at `0x1000_7000` and `APP_BASE` at `0x1000_8000` across both chips.

---

## 5. Hardware Fallback: BOOTSEL / ROM UF2

If both the application and BareBoot partitions are blank or corrupted, the RP2350/RP2040 on-chip ROM bootloader serves as the immutable hardware fallback. Entering BOOTSEL mode mounts a standard USB Mass Storage device presenting virtual UF2 files for initial provisioning without specialized hardware programmers.
