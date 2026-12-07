---
layout: default
title: "BareBoot"
nav_order: 99
has_children: true
permalink: /bareboot/
description: "Single-slot handsfree bootloader ecosystem for embedded microcontrollers"
---

# BareBoot

BareBoot is a lightweight, single-slot bootloader ecosystem engineered for deterministic, handsfree in-system firmware updates across multi-drop and point-to-point buses. Designed to operate alongside the BareFOC real-time motor control stack, BareBoot provides zero-probe, zero-button firmware deployment over I2C, MIPI I3C, UART, CAN/CAN-FD, SPI, and USB CDC/DFU.

[Getting Started](/bareboot/getting_started/){: .btn .btn-primary }
[Integration](/bareboot/integration/){: .btn .btn-docs }
[Protocols](/bareboot/protocols/){: .btn .btn-docs }
[Targets](/bareboot/targets/){: .btn .btn-docs }
[Tools](/bareboot/tools/){: .btn .btn-docs }

<div class="bfoc-viz" data-viz="bareboot_handoff"></div>

BareBoot maintains protocol framing compatibility with upstream Katapult (formerly CanBoot) while introducing enhanced multi-architecture target support, non-volatile ping-pong configuration storage, blank-vector failsafe parking, and unified tooling across CLI and GUI environments.

---

## Core Architectural Principles

1. **Zero-Physical-Intervention Updates (Handsfree Entry)**:
   Firmware upgrades do not require hardware reset switches, BOOT0/BOOT1 jumpers, or SWD/JTAG debug probes. Host flashing utilities emit in-band bus strobes or common command codes that are detected in-app to coordinate a graceful reboot directly into the bootloader.

2. **Cross-Reset SRAM Token Mailbox**:
   Bootloader entry requests are passed across hardware resets via a 64-bit cookie stored at the bootloader's initial stack boundary:
   ```rust
   pub const REQUEST_BOOTLOADER: u64 = 0x5984_E3FA_6CA1_589B;
   ```
   When detected on reset, the bootloader cancels its automatic timeout and remains parked in flash mode indefinitely.

3. **Strict Elimination of Bus Lockups**:
   On shared multi-drop buses (such as I2C and I3C), clock stretching is strictly disabled (`NOSTRETCH`). Target nodes buffer block payloads and process flash page write operations asynchronously, ensuring sibling nodes on the bus never experience stalled bus clocks.

4. **Blank-Vector & Torn-Flash Failsafe Parking**:
   If flashing is aborted mid-stream or flash sectors are left blank, BareBoot inspects the application vector table (validating initial stack pointer bounds and reset vector alignment). An unpopulated or invalid application vector automatically cancels the auto-boot countdown, parking the bootloader permanently for recovery without bricking the device.

5. **Single-Slot Memory Efficiency**:
   Unlike complex dual-bank A/B partitioning schemes that cut usable application memory in half, BareBoot utilizes a minimal footprint single-slot design. The bootloader occupies only the initial bootloader region (e.g. 16 KB / Sectors 0–1 on STM32H503 or 8 KB on CH32V203), leaving maximum flash available for application logic.

---

## Handsfree Entry

This document specifies the universal architecture, memory contracts, communication protocols, and code implementations for **handsfree application updates** using the BareBoot bootloader across all supported hardware interfaces.

<div class="bfoc-viz" data-viz="bareboot_handoff"></div>

[I2C Target](/bareboot/protocols/i2c/){: .btn .btn-docs }
[I3C Target](/bareboot/protocols/i3c/){: .btn .btn-docs }
[UART Serial](/bareboot/protocols/uart/){: .btn .btn-docs }
[USB CDC & DFU](/bareboot/protocols/usb/){: .btn .btn-docs }

Supported Interfaces:
1. **USB** (CDC 1200-baud touch, DFU Detach, Vendor Control Transfers)
2. **UART / Serial** (In-band magic tokens, framed break commands)
3. **CAN & CAN-FD** (Admin reboot broadcast, UUID addressing, 64-byte FD frames)
4. **I2C Target** (Host single-byte strobe `0xF0`, SMBus General Call, register writes)
5. **I3C Target** (MIPI CCC `RSTACT` Target Reset, ENTDAA/SETDASA, dynamic address `0xF0` strobe)
6. **SPI Target** (Chip-select strobes, magic sync command sequences)
7. **Debug Probe / SWD Mailbox** (Non-intrusive memory poke via CMSIS-DAP, ST-Link, WCH-Link)
8. **Wireless / BLE** (GATT OTA Control Point on CH58x / CH59x)

---

### 1. High-Level Architecture

Handsfree flashing allows updating device firmware over existing communication buses without requiring:
- Physical access to BOOT0 / BOOT1 pins or DIP switches.
- Hardware reset or boot buttons.
- External SWD/JTAG debug probes (ST-Link, WCH-Link, J-Link).

#### Update Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Host as Flashing Host (bareboot-cli / bareConfig)
    participant App as User Application (Running)
    participant RAM as SoftResetMailbox (SRAM)
    participant BL as BareBoot Bootloader

    Note over Host,App: Normal Application Runtime
    Host->>App: Request Bootloader Entry (I2C 0xF0 / I3C RSTACT / UART / USB)
    App->>RAM: Write REQUEST_BOOTLOADER magic (0x5984E3FA6CA1589B)
    App->>App: NVIC_SystemReset()
    Note over RAM,BL: Hardware Reset (SRAM preserved)
    BL->>RAM: Bootloader magic check
    alt Magic == REQUEST_BOOTLOADER
        BL->>RAM: Clear mailbox magic (0x0)
        BL->>BL: Cancel auto-boot window (Stay in recovery)
        Host->>BL: CMD_CONNECT (0x11)
        BL-->>Host: ACK (protocol version, app_base, block_size, mcu)
        loop Flash Programming
            Host->>BL: CMD_SEND_BLOCK (0x12)
            BL-->>Host: ACK
        end
        Host->>BL: CMD_COMPLETE (0x15)
        BL-->>Host: ACK (CommitStore = VALID)
        BL->>App: Jump to App (VTOR / mtvec -> app_base)
    else No Magic (Cold Boot)
        BL->>BL: Run boot window countdown
        BL->>App: Jump to App at app_base
    end
```

---

### 2. Katapult Protocol Compatibility

BareBoot maintains wire and protocol compatibility with Katapult (formerly CanBoot). Support across different transports is structured as follows:

| Interface | Katapult Mechanism | Payload / Command |
|---|---|---|
| **USB CDC** | 1200-baud touch | `termios.B1200` + DTR toggle |
| **UART Serial** | Magic string | `~ \x1c Request Serial Bootloader!! ~` |
| **CAN Bus** | Admin reboot frame | Frame on ID `0x3F0`, payload `[0x02, uuid_0..5]` |
| **I2C Target** | Host strobe | Single byte `0xF0` written to target address |
| **I3C Target** | Dynamic strobe or CCC | Dynamic address write `0xF0` or CCC `RSTACT` (`0x2A`/`0x9A`) |

#### Cross-Reset RAM Mailbox

Katapult and BareBoot coordinate handoff between application and bootloader using a 64-bit token stored at the top of SRAM:
- **Magic Request Token**: `REQUEST_CANBOOT = 0x5984E3FA6CA1589B`
- **Application Exit Token**: `REQUEST_START_APP = 0x7b06ec45a9a8243d`

##### Dynamic Mailbox Location Calculation
In linker scripts, BareBoot reserves an 8-byte section immediately following the bootloader's stack:
```ld
_stack_start = CONFIG_RAM_START + CONFIG_RAM_SIZE - CONFIG_STACK_SIZE - 8;
.stack _stack_start (NOLOAD) : {
    . = . + CONFIG_STACK_SIZE;
    _stack_end = .;
} > ram
.reserved (NOLOAD) : {
    . = . + 8;
} > ram
```

The bootloader's initial stack pointer (`bl_vectors[0]`) points to `_stack_end`. An application can locate this token dynamically without hardcoding physical RAM boundaries:

```rust
//! Rust dynamic mailbox derivation
pub unsafe fn write_bootloader_cookie(flash_boot_address: usize) {
    let bl_vectors = flash_boot_address as *const usize;
    let initial_sp = core::ptr::read_volatile(bl_vectors);
    let cookie_ptr = initial_sp as *mut u64;
    core::ptr::write_volatile(cookie_ptr, 0x5984_E3FA_6CA1_589B);
}
```

---

### 3. Universal Interface Specifications

| Interface | Trigger Format / Command | Application Action |
|---|---|---|
| USB CDC | Baud rate changed to 1200 bps | Write token to RAM & issue System Reset |
| USB DFU | `DFU_DETACH` request (`bRequest = 0`) | Write token to RAM & issue System Reset |
| USB Vendor | Control transfer (`bRequest = 0xBB`) | Write token to RAM & issue System Reset |
| UART / Serial | ASCII `"~ \x1c Request Serial Bootloader!! ~"` | Write token to RAM & issue System Reset |
| CAN (Classic) | ID `0x3F0`, data: `[0x02, UUID(6 bytes)]` | Match UUID, write token & System Reset |
| CAN-FD | ID `0x3F0` (or FD frame), `[0x02, UUID]` | Match UUID, write token & System Reset |
| I2C Target | Write byte `0xF0` to target address | Write token to RAM & issue System Reset |
| I3C Target | CCC RSTACT (`0x2A`/`0x9A`) or byte `0xF0` | Write token to RAM & issue System Reset |
| SPI Target | CS low + byte sequence `[0xF0, 0x59...]` | Write token to RAM & issue System Reset |
| SWD / Probe Poke | Direct memory write to `bl_vectors[0]` | No app code needed (handled by debugger) |
| BLE / Wireless | Write `0x01` to OTA Control Point Char | Write token to RAM & issue System Reset |

---

### 4. Application-Side Trigger Robustness (Critical Contract)

The single most critical implementation requirement for handsfree entry is **where the trigger is detected**. The application firmware must recognize the entry strobe in **interrupt context**, not inside a cooperative or polled background task.

#### Why Task-Context Polling Fails

On cooperative asynchronous runtimes (such as Embassy or cooperative event loops), a busy computational task (such as FOC motor commutations, calibration routines, or logging) can starve the background task servicing communication endpoints. If the `0xF0` check runs at task level, the strobe is silently dropped whenever the task is not scheduled. This causes the host flashtool to time out, forcing developers to resort to physical power cycling or SWD recovery.

#### Implementation Requirements

1. **Preemptive Interrupt Context**:
   Decode the strobe at the peripheral hardware interrupt level (e.g. `I2C_EV` / `I3C_EV` ISR or an interrupt-driven executor priority).
2. **Dedicated Single-Byte Matching**:
   Detect exactly a one-byte write `[0xF0]` to the target address. Do not consume bytes belonging to standard register reads/writes.
3. **Atomic Mailbox Commit**:
   On match:
   - Write `REQUEST_BOOTLOADER` (`0x5984E3FA6CA1589B`) to the address read from `bl_vectors[0]`.
   - Issue a compiler barrier / memory fence.
   - Trigger `NVIC_SystemReset()`.
4. **No Application Register Coupling**:
   Do not assign `0xF0` as a command register index inside your normal protocol register table. Doing so keeps the trigger bound to the application state machine's health.

---

### 5. Multi-Architecture In-App Integration Guide

#### Universal `#![no_std]` Rust Helper (`bareboot-app-helper`)

```rust
//! Universal BareBoot Application Integration Helper
#![no_std]

pub const BAREBOOT_MAGIC: u64 = 0x2174_6F6F_426E_6143; // "CanBoot!"
pub const REQUEST_BOOTLOADER: u64 = 0x5984_E3FA_6CA1_589B;

/// Detects whether BareBoot is present in flash.
pub fn is_bareboot_present(flash_base: u32, app_base: u32) -> bool {
    unsafe {
        let initial_sp = core::ptr::read_volatile(flash_base as *const u32);
        let reset_vec = core::ptr::read_volatile((flash_base + 4) as *const u32);
        (initial_sp >= 0x2000_0000 && initial_sp <= 0x2008_0000)
            && (reset_vec >= flash_base && reset_vec < app_base)
    }
}

/// Handsfree reboot into BareBoot (ARM Cortex-M: STM32F1/G0/H5, RP2040, RP2350).
pub unsafe fn enter_bareboot_cortex_m(flash_base: u32) -> ! {
    core::arch::asm!("cpsid i"); // Disable all interrupts

    // Mailbox is located at bootloader's initial stack pointer
    let bl_sp = core::ptr::read_volatile(flash_base as *const u32);
    let mailbox = bl_sp as *mut u64;
    core::ptr::write_volatile(mailbox, REQUEST_BOOTLOADER);

    core::sync::atomic::compiler_fence(core::sync::atomic::Ordering::SeqCst);

    // Trigger Cortex-M SYSRESETREQ via SCB_AIRCR
    const SCB_AIRCR: *mut u32 = 0xE000_ED0C as *mut u32;
    core::ptr::write_volatile(SCB_AIRCR, (0x05FA << 16) | (1 << 2));

    loop {
        core::hint::spin_loop();
    }
}

/// Handsfree reboot into BareBoot (WCH RISC-V: CH32V203, CH592).
pub unsafe fn enter_bareboot_ch32v(sram_top: u32) -> ! {
    core::arch::asm!("csrci mstatus, 8"); // Disable interrupts

    let mailbox = (sram_top - 8) as *mut u64;
    core::ptr::write_volatile(mailbox, REQUEST_BOOTLOADER);

    // Trigger PFIC CFGR System Reset
    const PFIC_CFGR: *mut u32 = 0xE000_E048 as *mut u32;
    core::ptr::write_volatile(PFIC_CFGR, 0x5AA5_0000 | (1 << 7));

    loop {
        core::hint::spin_loop();
    }
}
```

---

### 6. Multi-Drop Bus Topology Architecture

In multi-actuator robotics, robotic hands, and multi-joint industrial arms, multiple BareBoot target nodes share a common communication bus (e.g., I2C or I3C lines driven by a Host Controller / Bus Adapter).

```mermaid
flowchart TD
    Host["Host Controller / Bus Adapter"]
    SCL["Clock: SCL"]
    SDA["Data: SDA"]

    Host --- SCL
    Host --- SDA

    subgraph Joint1 ["Joint 1 (Node 0x40)"]
        J1_BL["BareBoot (STM32H503)"]
    end
    subgraph Joint2 ["Joint 2 (Node 0x41)"]
        J2_BL["BareBoot (STM32H503)"]
    end
    subgraph Joint3 ["Joint 3 (Node 0x42)"]
        J3_BL["BareBoot (STM32H503)"]
    end

    SCL --- Joint1
    SDA --- Joint1
    SCL --- Joint2
    SDA --- Joint2
    SCL --- Joint3
    SDA --- Joint3
```

#### Multi-Drop Safeguards

1. **Sequential Node Rollouts with Pre-Flight Inventory**:
   Updates must proceed sequentially ($Node_1 \rightarrow Node_2 \rightarrow \dots$). A pre-flight inventory scan validates connectivity to all nodes before entering the flashing phase. If any node fails to respond, the update aborts before rebooting any device.
2. **Strict `NOSTRETCH` Enforcement**:
   Target hardware must never assert clock stretching on shared multi-drop buses. If a flash page erase requires 20 ms, the bootloader commits data after the bus transaction STOP condition or responds immediately with busy status.
3. **Addressed In-Band Triggers**:
   The `0xF0` strobe is transmitted only within a transaction addressed to the target node's address. Unaddressed nodes ignore the transaction completely.
4. **Indefinite Timeout Override**:
   When entered via the `0xF0` strobe, the node disables its autoboot countdown timer (`boot_window_active = 0`), remaining in bootloader mode until the flashing session completes.

---

### 7. 3-Strike `BootLoopGuard` & Watchdog (`IWDG`) Hardening

To prevent a faulty or misconfigured application image from locking out bus recovery in an endless reset loop, BareBoot and BareFOC coordinate a persistent SRAM `BootLoopGuard` counter alongside the hardware Independent Watchdog (`IWDG`):

1. **Boot-Count Latch (`BootLoopGuard`)**: Before jumping to the application slot, BareBoot increments a CRC-protected strike counter in retained SRAM (e.g. `0x2000_7FD0` on STM32H503).
2. **Health-Gated Watchdog Feed & Clear**: The running BareFOC firmware feeds the hardware `IWDG` (~2.0 s timeout) only while the communication bus and control loop remain healthy, and clears `BootLoopGuard` only after sustained healthy execution (e.g. 50 ms / 50 control-loop ticks).
3. **Automatic 3-Strike Recovery**: If the application crashes, panics, or triggers an `IWDG` reset three consecutive times before clearing `BootLoopGuard`, BareBoot intercepts the fourth boot and remains in recovery mode indefinitely for reflashing.
4. **Intentional Reboot Bypass**: Intentional bootloader requests — single-byte `0xF0` strobe (`bootloader_write_hook`), MIPI I3C `EVR_RSTF` / `CCC RSTACT` (`0x2A`/`0x9A`/`0xAA`, defining byte `0x02`), `barefoc_failsafe_recovery()`, or writing `0x02` to `REG_REBOOT_CMD` (`0xDE`) — clear `BootLoopGuard` and write `SoftResetMailbox` before resetting so recovery entry is immediate.

---

## Architecture Diagram

```mermaid
flowchart TD
    subgraph Host ["Flashing Host (PC / Gateway)"]
        CLI["bareboot-cli / bareConfig GUI"]
        GUI["bareConfig Workbench"]
    end

    subgraph Bus ["Communication Fabric"]
        I2C["I2C Bus (0xF0 Strobe)"]
        I3C["MIPI I3C (CCC RSTACT)"]
        UART["UART / Serial (In-Band Break)"]
        USB["USB CDC (1200-Baud Touch)"]
        CAN["CAN / CAN-FD (Admin Frame)"]
    end

    subgraph MCU ["Target Microcontroller"]
        subgraph Flash ["Flash Memory Map"]
            BL_Sector["Bootloader Slot: BareBoot (0x08000000)"]
            APP_Sector["App Slot: User App (0x08006000)"]
            Storage_Sector["End Sectors: Persistent Config (Ping-Pong)"]
        end
        subgraph SRAM ["Static RAM"]
            Mailbox["bl_vectors[0]: SRAM Cookie Mailbox"]
        end
    end

    CLI --> Bus
    GUI --> Bus
    Bus --> MCU
    MCU --> BL_Sector
    MCU --> APP_Sector
    MCU --> Storage_Sector
    APP_Sector -. Writes 0x5984E3FA6CA1589B .-> Mailbox
    BL_Sector -. Reads Cookie on Reset .-> Mailbox
```

---

## Documentation Sections

1. <i class="fa fa-rocket bfoc-ico-blue" aria-hidden="true"></i> [**Getting Started**](/bareboot/getting_started/):
   Quickstart guide for defining `bareboot.cfg` (or `barefoc.cfg`), building, flashing Sector 0, and updating applications handsfree.

2. <i class="fa fa-plug bfoc-ico-green" aria-hidden="true"></i> [**Integration**](/bareboot/integration/):
   Integrating handsfree entry into application firmware with the `bareboot-helper` crate — transport-agnostic trigger decoding, entry policies, crash-recovery contract, and the app integration checklist.

3. <i class="fa fa-sliders bfoc-ico-cyan" aria-hidden="true"></i> [**Configuration Reference**](/bareboot/config_reference/):
   Klipper-style `.cfg` reference for `bareboot.cfg` (`[board] initial_pins`, `[memory]`, `[communication]`, `[bootloader]`) and `bareboot-engine` `TargetConfig`.

4. <i class="fa fa-exchange bfoc-ico-green" aria-hidden="true"></i> [**Protocols & Transports**](/bareboot/protocols/):
   Wire format, handshake sequences, opcodes, and CRC validation across buses:
   - [I2C Target Protocol](/bareboot/protocols/i2c/) (`0xF0` strobe, `NOSTRETCH`, CCITT-CRC16)
   - [MIPI I3C Protocol](/bareboot/protocols/i3c/) (CCC `RSTACT`, dynamic address assignment, SDR speeds)
   - [UART Serial Protocol](/bareboot/protocols/uart/) (In-band magic tokens, framed break commands)
   - [USB CDC & DFU Protocol](/bareboot/protocols/usb/) (1200-baud touch, `DFU_DETACH`, vendor control endpoints)
   - [CAN / CAN-FD Protocol](/bareboot/protocols/can/) (Admin reboot frame, UUID addressing)

5. <i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> [**Target MCU Guides**](/bareboot/targets/):
   Per-vendor flash layouts, memory boundaries, vector relocations, and linker scripts — guides are organized by silicon vendor:
   - [STM32](/bareboot/targets/stm32/) (STM32H503: UFQFPN32, 128 KB flash, 16 KB bootloader, 32 KB RAM, dual ping-pong config storage)
   - [RP2 (RP2040 / RP2350)](/bareboot/targets/rp2/) (Dual-image boundary, recovery bootloader, LittleFS preservation)
   - [CH32](/bareboot/targets/ch32/) (QingKe RISC-V, 64 KB flash, 8 KB bootloader, bxCAN / I2C / USB)
   - [PY32](/bareboot/targets/py32/) (ARM Cortex-M0+, 128 KB flash, 16 KB bootloader)

6. <i class="fa fa-wrench bfoc-ico-blue" aria-hidden="true"></i> [**Tools & Utilities**](/bareboot/tools/):
   - [**GUI Workbench & Flasher**](/bareboot/tools/gui/): Cross-platform graphical workbench, `bareboot-engine` headless pipeline, makeflash orchestration, and integration into `bareConfig`.
   - [**Host Flashtool Reference**](/bareboot/tools/flashtool/): Command-line flashing guide with `bareboot-cli` and `multidrop_flashtool.py`.

7. <i class="fa fa-info-circle bfoc-ico-amber" aria-hidden="true"></i> [**About Project**](/bareboot/about/):
   Project origin (Katapult heritage), architecture components, the documented Katapult wire-compatibility surface, and BareBoot extensions.
