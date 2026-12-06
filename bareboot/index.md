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
[Handsfree](/bareboot/handsfree/){: .btn .btn-docs }
[App Helper](/bareboot/helper/){: .btn .btn-docs }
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

## Architecture Diagram

```mermaid
flowchart TD
    subgraph Host ["Flashing Host (PC / Gateway)"]
        CLI["bareboot-cli / bareboot-tui"]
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
            APP_Sector["App Slot: User App (0x08004000)"]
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

2. <i class="fa fa-sliders bfoc-ico-cyan" aria-hidden="true"></i> [**Configuration Reference**](/bareboot/config_reference/):
   Klipper-style `.cfg` reference for `bareboot.cfg` (`[board] initial_pins`, `[memory]`, `[communication]`, `[bootloader]`) and `bareboot-engine` `TargetConfig`.

3. <i class="fa fa-bolt bfoc-ico-amber" aria-hidden="true"></i> [**Handsfree Updates**](/bareboot/handsfree/):
   Universal architecture, sequence diagrams, RAM mailbox contracts, ISR-level trigger handling, and multi-drop bus topology recommendations.

4. <i class="fa fa-exchange bfoc-ico-green" aria-hidden="true"></i> [**Protocols & Transports**](/bareboot/protocols/):
   Wire format, handshake sequences, opcodes, and CRC validation across buses:
   - [I2C Target Protocol](/bareboot/protocols/i2c/) (`0xF0` strobe, `NOSTRETCH`, CCITT-CRC16)
   - [MIPI I3C Protocol](/bareboot/protocols/i3c/) (CCC `RSTACT`, dynamic address assignment, SDR speeds)
   - [UART Serial Protocol](/bareboot/protocols/uart/) (In-band magic tokens, framed break commands)
   - [USB CDC & DFU Protocol](/bareboot/protocols/usb/) (1200-baud touch, `DFU_DETACH`, vendor control endpoints)

5. <i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> [**Target MCU Guides**](/bareboot/targets/):
   Microcontroller flash layouts, memory boundaries, vector relocations, and linker scripts:
   - [STM32H503](/bareboot/targets/stm32h5/) (UFQFPN32, 128 KB flash, 16 KB bootloader, 32 KB RAM, dual ping-pong config storage)
   - [RP2350 & RP2040](/bareboot/targets/rp2350/) (Dual-image boundary, recovery bootloader, LittleFS preservation)
   - [CH32V203](/bareboot/targets/ch32v203/) (QingKe RISC-V, 64 KB flash, 8 KB bootloader, bxCAN / I2C / USB)

6. <i class="fa fa-wrench bfoc-ico-blue" aria-hidden="true"></i> [**Tools & Utilities**](/bareboot/tools/):
   - [**GUI Workbench & Flasher**](/bareboot/tools/tui/): Cross-platform graphical workbench, `bareboot-engine` headless pipeline, makeflash orchestration, and integration into `bareConfig`.
   - [**Host Flashtool Reference**](/bareboot/tools/flashtool/): Command-line flashing guide with `bareboot-cli` and `multidrop_flashtool.py`.

7. <i class="fa fa-life-ring bfoc-ico-green" aria-hidden="true"></i> [**App Helper (`bareboot-helper`)**](/bareboot/helper/):
   Transport-agnostic application-side client: per-transport trigger decoders, generic active-bus recording, checked/unchecked entry policies, and the crash-recovery contract (panic/hang → failsafe/watchdog → bootloader listening).
