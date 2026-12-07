---
layout: default
title: "About Project"
nav_order: 8
parent: "BareBoot"
permalink: /bareboot/about/
description: "BareBoot project origin, architecture, Katapult wire compatibility, and BareBoot extensions"
---

# About Project: BareBoot

BareBoot is an open-source Rust bootloader ecosystem for in-system firmware
updates over I2C, MIPI I3C, UART, CAN/CAN-FD, SPI, and USB — designed to
operate alongside the BareFOC motor-control stack and applications
generally. It is an independent implementation that is **wire-compatible
with [Katapult](https://github.com/Klipper3d/katapult)**: existing
Katapult host tooling and flashing flows work against BareBoot targets.

---

## 1. Origin: The Katapult Project

Katapult (formerly CanBoot) is the bootloader of the
[Klipper](https://www.klipper3d.org/) ecosystem, originally written by
**Kevin O'Connor**. Its design — a small single-slot bootloader speaking
a compact framed protocol, entered handsfree over the application bus
via a cross-reset SRAM mailbox — is the foundation BareBoot builds on.

```mermaid
graph TD
    subgraph Upstream ["Katapult / CanBoot (C, Klipper ecosystem)"]
        KAT["Katapult bootloader<br/>Klipper3d/katapult"]
        KHOST["Katapult flashtool<br/>(host flashing)"]
    end

    subgraph BareBoot ["BareBoot Implementation (Rust)"]
        PROTO["bareboot-protocol<br/>(wire format, mailbox)"]
        ENG["bareboot-engine / bareboot-core<br/>(runner, commit journal)"]
        FRAME["bareboot-framing<br/>(I2C / I3C / UART / CAN / USB transports)"]
        TGT["Targets<br/>(STM32H5, RP2, CH32, PY32, ...)"]
        HELP["bareboot-helper<br/>(app-side client crate)"]
        HOST["bareboot-cli / bareboot-tui<br/>(host flashing tools)"]
    end

    KAT -->|"wire-compatible reimplementation"| PROTO
    KAT -->|"behavioral contract"| ENG
    KHOST -->|"host interop preserved"| HOST
    FRAME --> ENG
    TGT --> ENG
    HELP --> PROTO
```

## 2. BareBoot Architecture

| Component | Responsibility |
|---|---|
| `bareboot-protocol` | Wire framing, CRC-16, opcodes, `SoftResetMailbox` — the single definition shared by bootloader and applications |
| `bareboot-core` / `bareboot-engine` | Boot runner: boot window, session state machine, paged flash writer, monotonic commit journal |
| `bareboot-framing` | Transport adapters (I2C target, I3C, UART, CAN, USB CDC) behind one transport trait |
| `bareboot-arch-*` | Architecture layer (Cortex-M, RISC-V): vector validation, jump/handoff, watchdog, boot-loop guard |
| Targets (`bareBoot/targets/`) | Per-MCU builds: linker layouts, pinmux, sector maps |
| `bareboot-helper` | Application-side client: trigger decoders, entry policies, crash recovery (see [Integration](/bareboot/integration/)) |
| Host tools | `bareboot-cli` / `bareboot-tui` host flashing utilities |

Design points carried over from Katapult and kept deliberately:
single-slot layout (maximum application space, no A/B partitioning),
handsfree in-band entry via the SRAM mailbox, and a minimal framed
command set that fits in a few KiB of flash.

## 3. Katapult Compatibility

BareBoot targets accept existing Katapult host tooling. The
compatibility surface, all verified by a byte-level wire-compatibility
test in CI (`katapult_wire_compat_nack_and_command_error_bytes`):

| Aspect | Katapult format | BareBoot |
|---|---|---|
| Frame header / trailer | `0x01 0x88` … `0x99 0x03` | Identical |
| CRC | CRC-16, reflected polynomial `0x8408` (table-less Katapult variant — **not** CCITT-FALSE) | Identical |
| Commands | `CONNECT 0x11`, `RX_BLOCK 0x12`, `RX_EOF 0x13`, `REQ_BLOCK 0x14`, `COMPLETE 0x15` | Identical opcodes and payloads |
| Responses | `ACK 0xA0`, `NACK 0xF1`, `COMMAND_ERROR 0xF2` | Identical |
| CONNECT payload | UUID derived with seed `0xA16231A7`, flash base, block size | Identical derivation (`katapult_can_uuid`) |
| Entry cookie | `0x5984E3FA6CA1589B` at bootloader initial-SP mailbox | Identical derivation from `bl_vectors[0]` |
| CAN reboot | Admin ID `0x3F0`, opcode `0x02`, 6-byte UID | Identical |
| UART entry | `~ \x1c Request Serial Bootloader!! ~` magic string | Identical |

Practical consequence: a Katapult-built host flasher (including the
Klipper flashing flow) can flash application firmware onto a BareBoot
target, and a BareBoot host tool can flash a Katapult target, without
protocol translation.

## 4. BareBoot Extensions

Extensions are additive: unknown opcodes draw `COMMAND_ERROR` from the
other implementation instead of corrupting a session. BareBoot adds:

| Extension | Description |
|---|---|
| `DIAG (0x17)` | Latest commit-journal record + full-app CRC32 verification report |
| `GET_CANBUS_ID (0x16)` | Returns the node's 6-byte UUID for CAN addressing |
| Commit journal | Monotonic records at the app slot end; torn/abandoned updates stay `UPDATE_IN_PROGRESS` and never boot |
| `COMPLETE` validation | Arch-specific vector-table validation before commit+jump; invalid images are rejected (`0xF2`) and the bootloader keeps listening |
| Always-on IWDG + boot-loop guard | Watchdog starts unconditionally in the bootloader; three fault resets without healthy-start clear trap into stable listening |
| Static I2C addressing | `BBADDR01` patchable slot (`0x08..=0x77`) for native-I2C targets, with mailbox address handoff to the app |
| I3C dynamic addressing | `ENTDAA`/`SETDASA` transports for multi-drop I3C buses |
| USB CDC transport | Pure-sync DWC2 bootloader transport (VID:PID `1d50:6177`) |
| `bareboot-helper` | Transport-agnostic app-side client crate (see [Integration](/bareboot/integration/)) |

Intentional behavior differences from Katapult, in the interest of
lockout safety: strict `NOSTRETCH` on I2C target mode, and `COMPLETE`
refuses to jump to an invalid vector table (the device stays in flash
mode for re-flashing instead of booting a corrupt image).

## 5. Repositories & License

| Repository | Contents |
|---|---|
| [bareFOC/bareBoot](https://github.com/bareFOC/bareBoot) | Bootloader engine, protocol, framing, targets, host tools |
| [bareFOC/bareboot-helper](https://github.com/bareFOC/bareboot-helper) | Application-side client crate |
| [bareFOC/barefoc-project](https://github.com/bareFOC/barefoc-project) | Umbrella workspace (BareFOC stack + BareBoot integration) |
| [Klipper3d/katapult](https://github.com/Klipper3d/katapult) | Upstream Katapult bootloader (wire-protocol origin) |

BareBoot is licensed under **MIT OR Apache-2.0**.
