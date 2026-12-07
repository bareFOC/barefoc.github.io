---
layout: default
title: "Integration"
nav_order: 3
parent: "BareBoot"
permalink: /bareboot/integration/
description: "Integrating BareBoot handsfree entry into application firmware with the transport-agnostic bareboot-helper crate"
---

# Integration

This section covers integrating BareBoot handsfree entry into application
firmware — building the bootloader, wiring the application-side entry
triggers, and guaranteeing recovery paths that never lock the device out
of updates. The mechanism is the `bareboot-helper` crate: a
transport-agnostic client library that works unchanged whether the host
bus is I2C, I3C, CAN, UART, USB, or BLE.

## App Helper (`bareboot-helper`)

The `bareboot-helper` crate is the application-side client library for
BareBoot. Running firmware uses it to recognize host "enter bootloader"
triggers on **any** transport, hand off to the bootloader through the SRAM
mailbox, and recover from crashes without ever locking the device out of
in-system updates. It is deliberately transport-agnostic: no bus drivers,
no per-transport configuration, and no reset implementation live in the
crate — those remain HAL responsibilities.

- Crate: [github.com/bareFOC/bareboot-helper](https://github.com/bareFOC/bareboot-helper)
- Wire format authority: `bareboot-protocol` (mailbox type, magic tokens,
  `BUS_TYPE_*` encodings — re-exported by the helper, defined once)

## Architecture

```mermaid
flowchart TD
    APP["Application firmware"] -->|"decoded frames"| HLP["bareboot-helper<br/>(decoders, facade, traits)"]
    HLP -->|"BootloaderHandoff"| HAL["HAL implementation<br/>(stm32 / esp32 / rp / py32 / ch32)"]
    HAL -->|"disarm + mailbox + cookie + reset"| BL["BareBoot bootloader"]
    BL -->|"REQUEST_APP mailbox at 0x20007FE0"| APP
    APP -.->|"panic / HardFault"| FS["HAL failsafe recovery"]
    FS --> BL
```

Responsibility split:

| Layer | Owns |
|---|---|
| `bareboot-helper` | Trigger decoders (pure functions), `BootTarget`, cookie write/clear, `BareBootHelper` facade, `BootloaderHandoff`/`BootGuard` traits, `NotPresent` |
| `bareboot-protocol` | Wire framing, `SoftResetMailbox` layout, magic tokens, `BUS_TYPE_*` encodings (single source of truth) |
| HAL crates | Reset sequence, output disarm, DCache maintenance, IWDG registers, failsafe recovery, bus-target strobe arming |
| Application | Panic/HardFault wiring, watchdog feeding points, feeding frames to decoders, boot-loop guard clear after healthy init |

## Adding it to your firmware

```toml
# Cargo.toml
bareboot-helper = { path = "../bareboot-helper" }
# External projects: pin a git revision or version instead, e.g.
# bareboot-helper = { git = "https://github.com/bareFOC/bareboot-helper", tag = "v0.1.0" }
```

In BareFOC-based firmware the HAL's `bareboot` feature enables the helper
transitively (`barefoc-stm32/bareboot`, `barefoc-esp32/bareboot`, …); the
dc runner already wires entry through the facade. Standalone apps depend
on the helper directly and implement `BootloaderHandoff` for their board
(or use the HAL's implementation via the trait).

## Quick start

```rust
use bareboot_helper::{BareBootHelper, BootTarget, BUS_TYPE_I2C};

let mut boot = BareBootHelper::new(BootTarget::new(
    0x0800_0000, // bootloader flash base
    0x0800_6000, // application base (after bootloader + commit journal)
    0x2000_8000, // SRAM top
));

// Once the bus address is resolved (re-call if it changes, e.g. after
// dynamic assignment). The pair is forwarded to the handoff at entry.
boot.set_active_bus(BUS_TYPE_I2C, 0x20);

// In the bus ISR/task, feeding frames from your transport:
if boot.triggered_i2c(frame) {
    boot.enter(&mut my_handoff); // disarm + mailbox + reset; never returns
}

// After successful init (target armed, control loop about to run):
boot.healthy_start_completed(&mut my_watchdog);
```

All examples are `#![no_std]`; the helper performs no allocation and no
bus I/O — decoders are pure functions over caller-supplied frames.

## Trigger decoders

Each transport has one pure decoder; the helper is not configured for a
specific one — call the decoder matching the bus your firmware runs.

| Transport | Trigger | Helper method |
|---|---|---|
| I2C target | Single-byte `0xF0` strobe | `triggered_i2c(frame)` |
| I3C | CCC `RSTACT` (broadcast/direct, defining byte `0x02`) | `triggered_i3c_ccc(ccc, def)` |
| I3C (legacy data) | Raw `0xF0` byte | `triggered_i3c_byte(byte)` |
| CAN / CAN-FD | Admin frame ID `0x3F0`, opcode `0x02`, UID match | `triggered_can(id, payload, uid)` |
| UART | In-band magic string | `triggered_uart(buf)` |
| SPI | 8-byte sync prefix | `triggered_spi(frame)` |
| USB | Vendor request `0xBB/0x0001`, 1200-baud touch, DFU detach | `triggered_usb_vendor(…)`, `triggered_usb_1200_baud(baud)`, `triggered_usb_dfu_detach(brequest)` |
| BLE | `OTA_CONTROL` write of `0x01` | `triggered_ble_ctrl(value)` |

Multi-byte register traffic that merely *contains* `0xF0` is not a
trigger (the I2C decoder requires an exactly one-byte frame); in-band
register forms (`0xF0` written to the reboot register) are decoded by
the bus-target adapters in the HAL, which then call into the same entry
sequence.

## Entry policies

| Policy | Helper call | Behavior |
|---|---|---|
| Unconditional | `enter(handoff)` | Disarm + mailbox + reset, never returns. Use on production units provisioned with BareBoot. |
| Checked | `enter_checked(handoff)` | Verifies bootloader presence first; returns `Err(NotPresent)` without resetting when absent. Use for apps that may run standalone (no bootloader flashed). |

The reset itself is never performed by the helper: `BootloaderHandoff`
implementations in each HAL execute the arch-specific sequence
(interrupts masked → mailbox/cookie stores → cache maintenance →
`SYSRESETREQ`), optionally running an application-registered disarm hook
first so entry is safe from task, ISR, or panic context.

## Crash recovery contract

Lockouts are fatal in production (enclosed actuators have no SWD), so
every application failure path must land in a listening bootloader:

```mermaid
stateDiagram-v2
    [*] --> Running
    Running --> Panic: panic / HardFault
    Running --> Hung: loop starved / wedged
    Panic --> Failsafe: outputs disarmed, mailbox + cookie written
    Hung --> WatchdogReset: independent watchdog expires
    Failsafe --> Bootloader: system reset
    WatchdogReset --> Bootloader: reset, guard attempt recorded
    Bootloader --> Running: COMPLETE with valid app vector + CRC
    Bootloader --> Bootloader: boot-loop guard trapped (3 strikes)<br/>stays listening indefinitely
```

| Failure | Recovery path | Lockout prevented |
|---|---|---|
| Rust panic | Panic handler → HAL failsafe recovery → reset into BareBoot listening | Dead bus after fault |
| HardFault | Exception handler → same failsafe path | Wedged core with live outputs |
| Hang (no fault) | Independent watchdog (bootloader-started, ~8 s) → reset; boot-loop guard records the attempt | Infinite hang without recovery |
| Repeated crash loop | Guard traps after 3 fault resets → bootloader parks in listening indefinitely | Crash loop starving the host of windows to flash |
| Missed strobe (busy control loop) | Strobe decoded in ISR context by the bus target before register processing | Host cannot regain flash access |
| Failed bus-target init | Loud failure (`expect`) → panic → failsafe → BareBoot | Silently dead bus with IRQs armed |
| Expecting a bootloader that isn't there | `enter_checked` refuses (`NotPresent`), app keeps running | Reset loop on standalone-flashed units |

The panic/HardFault handlers themselves live in the application (Rust
permits one per binary); the HAL provides the recovery function they
call — three lines in the app crate:

```rust
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    barefoc_stm32::bootloader::barefoc_failsafe_recovery()
}
```

## Mailbox and bus encoding

The 32-byte `SoftResetMailbox` at `0x2000_7FE0` (magic, dynamic node id,
`bus_type`, flags, CAN id, CRC32-IEEE) is defined **once** in
`bareboot-protocol` and re-exported by the helper and the HALs:

| `BUS_TYPE_*` | Value | Transport |
|---|---:|---|
| `BUS_TYPE_I2C` | 0 | I2C |
| `BUS_TYPE_I3C` | 1 | MIPI I3C |
| `BUS_TYPE_CAN` | 2 | CAN / CAN-FD |
| `BUS_TYPE_UART` | 3 | UART |
| `BUS_TYPE_USB` | 4 | USB CDC/DFU |

On jump, the bootloader writes `REQUEST_APP` with its active node/bus;
the app adopts it (Tier 1) and persists it to NVM (Tier 2), so cold
boots ACK at the provisioned address with no dynamic enumeration.
See [Handsfree Entry](/bareboot/handsfree/) for the full mailbox
contract and [I2C static addressing](</bareboot/protocols/i2c/>) for the
`0x20` single-board verification.

## HAL implementations

| HAL crate | `BootloaderHandoff` | Failsafe recovery | Checked entry |
|---|---|---|---|
| `barefoc-stm32` | `Stm32H5Bootloader` (disarm hook support) | `barefoc_failsafe_recovery` | Yes (`request_bootloader_checked`) |
| `barefoc-esp32` | Free-function entry + checked variant | — | Yes |
| `barefoc-ch32` | Free-function entry + checked variant | — | Yes |
| `barefoc-rp` | `RpBootloaderHandoff` | — | via helper default (`NotPresent`) |
| `barefoc-py32` | `Py32BootloaderHandoff` | — | via helper default (`NotPresent`) |

> **Stack budget note (32 KiB SRAM parts):** building the multi-KiB
> register map by value through nested constructor frames can overflow
> the thread stack into `.bss`. The BareFOC dc runner therefore builds
> maps/motors/sensors in place in statics — keep new init-path
> temporaries map-sized or smaller, and never nest two.
