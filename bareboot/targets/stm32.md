---
layout: default
title: "STM32"
nav_order: 1
parent: "Targets"
grand_parent: "BareBoot"
permalink: /bareboot/targets/stm32/
description: "BareBoot target guide for STM32H503: memory layout, sectors, I2C/I3C pinouts, and RAM mailboxes"
---

# STM32

This page covers the STM32H5 family. The in-tree target is the
STM32H503KB (128 KiB flash / 32 KiB SRAM); the partition map below is
derived from `bareboot.cfg [memory]` by the `bareboot-partition` crate,
so other densities differ only in cfg values.

The **STM32H503KBU6** is an ARM Cortex-M33 microcontroller running up to 250 MHz, featuring 128 KB embedded dual-bank flash, 32 KB SRAM, and hardware support for MIPI I3C, high-speed I2C, and USB. It serves as a primary microcontroller target for real-time motor control and multi-drop actuator nodes in the BareFOC ecosystem.

---

## Supported MCUs

| MCU | Flash | SRAM | Bootloader slot | Application base | Status |
|---|---|---|---|---|---|
| **STM32H503KB** | 128 KiB | 32 KiB | `0x08000000` (16 KiB) | `0x08006000` | In-tree target (`stm32h503-i3c`), hardware-verified |
| STM32H503CB | 64 KiB | 32 KiB | `0x08000000` (16 KiB) | `0x08006000` | Cfg resize (`flash_size=65536`); untested |
| STM32H523 / STM32H533 | 128 KiB – 1 MiB | 128–320 KiB | `0x08000000` (16 KiB) | `0x08006000` | Cfg resize (peripheral bases are H5-family); untested |
| STM32F103 | 64–128 KiB | 20 KiB | `0x08000000` (4–8 KiB) | `0x08002000` | Roadmap — no in-tree target |
| STM32G0B1 | 128–512 KiB | 144 KiB | `0x08000000` (8 KiB) | `0x08002000` | Roadmap — no in-tree target |

Layout derivation is size-parameterized: changing `flash_size` /
`reserve_size` in `bareboot.cfg` (both required, sector multiples)
moves only `APP_END`; bootloader, commit, and app bases stay fixed.
Peripheral pin/AF tables in the target `build.rs` are STM32H5-family
addresses — verify pinmux against the candidate part's datasheet
before relying on an untested variant.

---

## 1. Flash & SRAM Partition Map

The STM32H503 flash consists of 16 sectors of 8 KB each (`0x0800_0000` to `0x0801_FFFF`). BareBoot configures a deterministic single-slot partition layout with a 16 KiB bootloader slot. The map is derived from one declarative `[memory]` definition by the `bareboot-partition` crate (bootloader | commit journal | application | explicitly-sized reserve); `reserve_size` is a required config field.

| Memory Region | Size | Purpose / Allocation |
|---|---|---|
| `0x08000000` | 16 KB | Sectors 0–1: BareBoot Bootloader (WRP) |
| `0x08004000` | 8 KB | Sector 2: Monotonic CommitStore + CRC32 (universal layout: journal between bootloader and app) |
| `0x08006000` | 88 KB | Sectors 3–13: User Application (BareFOC) |
| `0x0801C000` | 8 KB | Sector 14: Persistent Config Journal Bank A |
| `0x0801E000` | 8 KB | Sector 15: Persistent Config Journal Bank B |
| `0x20000000` | 32 KB - 48B | SRAM: Application & Bootloader BSS/Data/Stack |
| `0x20007FD0` | 16 Bytes | BootLoopGuard: 3-strike CRC32 crash counter |
| `0x20007FE0` | 32 Bytes | SoftResetMailbox & Legacy Cookie (`0x20007FF8`) |

### Partition Diagram

```mermaid
flowchart TD
    subgraph Flash128K ["STM32H503 Flash (128 KB)"]
        direction TB
        S0["Sectors 0–1 (16 KB)<br/>0x0800_0000<br/><b>BareBoot (WRP)</b>"]
        S2["Sector 2 (8 KB)<br/>0x0800_4000<br/><b>CommitStore Journal</b>"]
        S13["Sectors 3–13 (88 KB)<br/>0x0800_6000<br/><b>User Application Slot</b>"]
        S14["Sector 14 (8 KB)<br/>0x0801_C000<br/>Config Ping-Pong A"]
        S15["Sector 15 (8 KB)<br/>0x0801_E000<br/>Config Ping-Pong B"]
    end

    subgraph RAM32K ["SRAM (32 KB: 0x2000_0000 - 0x2000_7FFF)"]
        direction TB
        RAM_APP["Application & Bootloader Stack / Heap (_stack_start = 0x2000_7FD0)"]
        RAM_GUARD["0x2000_7FD0: 16-byte BootLoopGuard (CRC32)"]
        RAM_BOX["0x2000_7FE0: 32-byte SoftResetMailbox + 0x2000_7FF8 Cookie"]
    end

    S0 -- "Validates CommitStore + VTOR jump" --> S2
    S2 -. "Writes SoftResetMailbox + NVIC_SystemReset()" .-> S0
```

---

## 2. Hardware Pin Mappings

Depending on the target board hardware profile, BareBoot and the application multiplex communications across specific pin configurations:

### Generic STM32H5 Multi-Drop I3C / I2C Target Profile
- **Bus Peripheral**: `I2C2` / `I3C2` (selected at compile time by `bareboot.cfg` `protocol:`)
- **Pins**: `PB3` (`SCL`), `PB4` (`SDA`)
- **Alternate Functions**: `I2C2_SCL`/`I2C2_SDA` = `AF8`; `I3C2_SCL`/`I3C2_SDA` = `AF3`
- **I3C Address**: `0x40` proposed static address used by `SETDASA` (dynamic binding from Sector 14/15 storage)
- **I2C Address**: native static 7-bit `0x08..=0x77` (for example `0x20` / `0x21`), patched per board into the `BBADDR01` flash slot

The pure-Rust STM32H503 BareBoot target emits `host_i2c` or `host_i3c` at build time from `protocol: i2c | i3c` and `peripheral: I2C1 | I2C2 | I3C1 | I3C2`. I2C pins are open-drain with internal pull-ups; the I2C transport decodes the same Katapult framing and `0xF0` strobe as I3C, but restricts idle-window reset to traffic addressed to this node. See [I2C Target](/bareboot/protocols/i2c/) for static-address patching and the mailbox handoff.

### Alternate UART / I2C1 Profile (`PB6` / `PB7`)
- **UART Profile**:
  - `PB6` = `USART1_TX` (MCU TX to Host RX)
  - `PB7` = `USART1_RX` (MCU RX to Host TX)
  - Baud rate: `250,000` baud
- **I2C / I3C Profile**:
  - `PB6` = `I2C1_SCL` (`AF4`) / `I3C1_SCL` (`AF3`)
  - `PB7` = `I2C1_SDA` (`AF4`) / `I3C1_SDA` (`AF3`)
  - Default target address: `0x30` (I2C static address may be patched over `0x08..=0x77` via `BBADDR01`)

> [!IMPORTANT]
> **Protocol Synchronization Requirement**: When switching bootloader modes between UART and I2C/I3C, the application in the application slot must be updated simultaneously to prevent pin function conflicts upon boot timeout.

---

## 3. Interrupt Vector Relocation

Because the Cortex-M33 hardware reset starts execution at `0x0800_0000` (Sector 0), the user application at `0x0800_6000` must configure `SCB->VTOR` immediately upon startup:

```rust
//! In user application main.rs or startup hook
#[cortex_m_rt::pre_init]
unsafe fn pre_init() {
    // Relocate Vector Table to Sector 3 (bootloader 16 KiB + commit 8 KiB)
    const SCB_VTOR: *mut u32 = 0xE000_ED08 as *mut u32;
    core::ptr::write_volatile(SCB_VTOR, 0x0800_6000);
}
```

---

## 4. In-App Handsfree Entry Implementation

The application monitors incoming bytes on the communication bus. When the entry strobe is received, it executes the dynamic handoff:

```rust
//! STM32H503 In-App Reboot Routine
pub const REQUEST_BOOTLOADER: u64 = 0x5984_E3FA_6CA1_589B;

pub unsafe fn reboot_to_bareboot() -> ! {
    // 1. Safe shutdown of motor gate driver
    // Disable DRV8311 PWM and pull DRV_SLEEP low
    
    // 2. Disable interrupts
    cortex_m::interrupt::disable();

    // 3. Resolve mailbox address from bootloader initial SP at 0x0800_0000
    let bl_sp = core::ptr::read_volatile(0x0800_0000 as *const u32);
    let mailbox = bl_sp as *mut u64;
    core::ptr::write_volatile(mailbox, REQUEST_BOOTLOADER);

    // 4. Memory fence & System Reset
    core::sync::atomic::compiler_fence(core::sync::atomic::Ordering::SeqCst);
    cortex_m::peripheral::SCB::sys_reset();
}
```

---

## 5. Zero-Lockout Recovery & Persistent Configuration Protection

- **Monotonic CommitStore (Sector 13, `0x0801_A000..0x0801_BFFF`)**: 16-byte alignment-generic `CommitRecord { magic, state, app_len, app_crc32 }` entries record `IN_PROGRESS` before application slot (Sectors 2–12) erase and `VALID(app_len, app_crc32)` only upon `CMD_COMPLETE`. Boot jumps require `CommitState::Valid`, valid vector table, and full-image IEEE 802.3 CRC32 verification.
- **IWDG & BootLoopGuard (`0x2000_7FD0..0x2000_7FDF`)**: BareBoot starts `IWDG` (~2.0 s) and increments `BootLoopGuard.attempts` before jumping to the application. The application feeds `IWDG` and clears `attempts = 0` after 500 ms of healthy execution; 3 consecutive crashes or hangs trap BareBoot permanently in I3C recovery mode.
- **1500 ms Cold-Boot Window & Hardware WRP/BOR**: On cold boot with a valid image, BareBoot listens on the compile-time host port for `1500 ms` — `I3C2` (`ENTDAA` / `SETDASA` / `EVR_RSTF` cancels auto-boot) or native `I2C2` (only addressed traffic / `0xF0` to the patched static address cancels auto-boot). Bootloader Sectors 0–1 (`0x0800_0000..0x0800_3FFF`) are protected via hardware flash `WRP` (`WRPSGN1R` bits 0–1) with `BOR` Level 3 (~2.7 V).
- **Bootloader-to-App Address Handoff**: Before `JumpToApp`, BareBoot writes `SoftResetMailbox` (`0x2000_7FE0`) with its active `node_id` and `BUS_TYPE_I2C`. BareFOC Tier 1 adopts the address and persists it into Tier 2 `H5FlashStorage` on first boot; cold-boot and brownout resets then bind the `Stm32I2cTarget` directly from NVM at the static address.
- **Persistent NVM Calibration (Sectors 14–15, `0x0801_C000..0x0801_FFFF`)**: BareBoot rejects any `RX_BLOCK` write at or above `0x0801_A000`, keeping Sectors 14–15 bit-exact across all OTA and recovery cycles.
