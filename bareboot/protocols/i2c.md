---
layout: default
title: "I2C"
nav_order: 1
parent: "Protocols"
grand_parent: "BareBoot"
permalink: /bareboot/protocols/i2c/
description: "I2C target bootloader protocol: 0xF0 entry strobe, NOSTRETCH compliance, framing, and CCITT-CRC16"
---

# I2C Target

The I2C transport allows flashing slave microcontrollers over standard two-wire bus lines (SCL and SDA) at 100 kHz (Standard Mode), 400 kHz (Fast Mode), or 1 MHz (Fast Mode Plus).

On the pure-Rust STM32H503 `BareBoot` target, I2C is a first-class **compile-time** transport: `protocol: i2c` in `bareboot.cfg` selects a native hardware I2C target (`I2C2` on `PB3`/`PB4` AF8, or `I2C1` on `PB6`/`PB7` AF4) with a patchable static 7-bit address, while `protocol: i3c` retains the existing `I3C1`/`I3C2` dynamic-addressing transport. See [Compile-Time Transport Selection](#4-compile-time-i2c-vs-i3c-selection), [Static Address Provisioning](#5-static-address-provisioning-bbaddr01--addr), and [Bootloader-to-App Handoff](#6-bootloader-to-app-static-address-handoff).

---

## 1. The 0xF0 Handsfree Entry Strobe

To transition an operational application into BareBoot mode without a hardware reset line or debug probe:

1. **Host Action**: The host flashing utility issues a 1-byte master write transaction to the target node's 7-bit slave address:
   ```text
   START -> [Addr + W] -> ACK -> [0xF0] -> ACK -> STOP
   ```
2. **Interrupt Interception**: The running application detects `0xF0` inside its I2C event interrupt service routine (ISR).
3. **Mailbox Handoff**: The application writes `REQUEST_BOOTLOADER = 0x5984E3FA6CA1589B` to `bl_vectors[0]` and triggers `NVIC_SystemReset()`.
4. **Bootloader Initialization**: On reboot, BareBoot initializes its I2C peripheral as a target at the same address, disables the autoboot countdown timer, and waits for `CMD_CONNECT`.

```mermaid
sequenceDiagram
    autonumber
    actor Host as Flashtool Host
    participant ISR as Application I2C ISR
    participant RAM as SRAM Mailbox (bl_vectors[0])
    participant BL as BareBoot Target

    Host->>ISR: I2C Write to Addr: [0xF0]
    ISR->>RAM: Write 0x5984E3FA6CA1589B
    ISR->>ISR: NVIC_SystemReset()
    Note over RAM,BL: Hardware Reset
    BL->>RAM: Inspect Mailbox
    BL->>BL: Clear Cookie & Cancel Auto-boot Timer
    Host->>BL: CONNECT (0x11)
    BL-->>Host: ACK (0x01)
```

---

## 2. Strict Clock-Stretching Prohibition (`NOSTRETCH`)

On shared multi-drop buses, holding the SCL line low (clock stretching) freezes bus traffic for all connected slave nodes, blocking real-time telemetry or sister actuator communications.

### Rules for BareBoot I2C Implementations:
- The `NOSTRETCH` bit must be enabled in the microcontroller's I2C control registers (e.g. `I2C_CR1_NOSTRETCH` on STM32).
- Data buffering occurs asynchronously: when a `CMD_SEND_BLOCK` (64 bytes) is received, the bootloader returns an immediate ACK over I2C and initiates flash sector programming in the background, or returns `0xFF` if read before ready.
- Host flashtool inserts a 1 ms to 5 ms delay between block writes to accommodate internal flash charge-pump write cycles without relying on hardware clock stretching.

---

## 3. Frame Layout & CCITT-CRC16 Checksum

Block write packets (`CMD_SEND_BLOCK = 0x12`) are structured as follows:

| Opcode | Address (4B) | Length (2B) | Payload Data (N B) | CRC16 (2B) |
|---|---|---|---|---|
| `0x12` | Little-Endian | Little-Endian | Up to 64 bytes | CCITT-FALSE |

### CCITT-CRC16 Verification

The checksum is computed across all bytes including Opcode, Address, Length, and Payload:
- **Polynomial**: `0x1021` ($x^{16} + x^{12} + x^5 + 1$)
- **Initial Value**: `0xFFFF`
- **RefIn / RefOut**: `false`
- **XorOut**: `0x0000`

```rust
//! Rust CCITT-CRC16 calculation for Katapult/BareBoot framing
pub fn compute_crc16(data: &[u8]) -> u16 {
    let mut crc: u16 = 0xFFFF;
    for &byte in data {
        crc ^= (byte as u16) << 8;
        for _ in 0..8 {
            if (crc & 0x8000) != 0 {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc <<= 1;
            }
        }
    }
    crc
}
```

---

## 4. Compile-Time I2C vs I3C Selection

`bareBoot/targets/stm32h503-i3c/build.rs` reads `protocol` and `peripheral` from `bareboot.cfg` (or the synthesized profile from `barefoc.cfg`) and emits `cargo:rustc-cfg=host_i2c` / `cargo:rustc-cfg=host_i3c` plus the register base, RCC enable/reset bits, and pin alternate-function constants. Both transports decode the same Katapult wire framing (`0x01 0x88 ... 0x99 0x03`, CRC-16 `0x8408`) through the shared `BusTransport`, so host tooling is unchanged.

| `protocol` | `peripheral` | Pins | Alternate Function | Addressing |
|---|---|---|---|---|
| `i2c` | `I2C2` | `PB3` (SCL) / `PB4` (SDA) | `AF8` | Native static 7-bit `0x08..=0x77` via `I2C2_OAR1` |
| `i2c` | `I2C1` | `PB6` (SCL) / `PB7` (SDA) | `AF4` | Native static 7-bit `0x08..=0x77` via `I2C1_OAR1` |
| `i3c` | `I3C2` | `PB3` (SCL) / `PB4` (SDA) | `AF3` | `ENTDAA` / `SETDASA` dynamic address (`0xF0` strobe) |
| `i3c` | `I3C1` | `PB6` (SCL) / `PB7` (SDA) | `AF3` | `ENTDAA` / `SETDASA` dynamic address |

```ini
# bareboot.cfg — FishyServo host port, native I2C (PB3/PB4 shared with I3C2)
[communication host]
protocol: i2c
peripheral: I2C2
role: target
bootloader: true
scl_pin: PB3
sda_pin: PB4
address: 0x20
```

Both pins are configured as open-drain alternate-function outputs with internal pull-ups (`OTYPER |= 1 << pin`, `PUPDR` pull-up). The I2C target initializes `I2C_TIMINGR` from the 32 MHz HSI (`SYSCLK_HZ`), sets `I2C_OAR1 = (1 << 15) | ((node_addr as u32 & 0x7F) << 1)` for 7-bit addressing, and enables `I2C_CR1.PE`. The transport polls `ADDR`, `RXNE`, `TXIS`, and `STOPF`, and recovers from `BERR` / `OVR` by cycling `PE = 0 -> 1` plus stuck-SDA recovery. Bootloader flash bounds are unchanged: `0x0800_0000..0x0800_3FFF` (Sectors 0–1, 16 KiB) with `APP_BASE = 0x0800_4000`.

### Addressed-Only Idle-Window Reset

On a shared bus, the I2C build restricts idle-window reset to **addressed traffic**: a transaction that does not match `I2Cx_OAR1` (or the general-call/`0xF0` strobe to this node) is ignored and does not cancel the auto-boot countdown. This prevents a neighboring joint's flashing session from parking every other node in recovery mode. A matched `0xF0` strobe cancels auto-boot and parks this node in permanent recovery, as described in [Handsfree Entry](/bareboot/handsfree/).

---

## 5. Static Address Provisioning (`BBADDR01` / `--addr`)

A single compiled BareBoot binary is provisioned per joint by patching a fixed, magic-tagged flash slot rather than recompiling. The slot is a `#[used]` structure in a dedicated link section:

```rust
#[repr(C)]
#[used]
#[link_section = ".rodata.bareboot_addr"]
pub struct HostStaticAddrSlot {
    pub magic: [u8; 8],   // *b"BBADDR01"
    pub addr: u8,          // static 7-bit address, 0x08..=0x77
    pub reserved: [u8; 3],
}
```

At boot the I2C transport reads `addr` from the slot, validates the `BBADDR01` magic and the `0x08..=0x77` range, and falls back to the compile-time `HOST_STATIC_ADDR` or a deterministic UID-derived address when the slot is unpatched (`0x00`/`0xFF`). `flash_bareboot_swd.py --addr 0x20` locates `b"BBADDR01"` in the `.bin`, patches the byte at offset `+8`, and flashes Sectors 0–1 over SWD.

| Board | Physical Location | `flash_bareboot_swd.py --addr` | Bound Peripheral |
|---|---|---|---|
| Board A | Left upper leg (Bus 0) | `0x20` | `I2C2_OAR1 = 0x20` |
| Board B | Left lower leg (Bus 1) | `0x21` | `I2C2_OAR1 = 0x21` |

```bash
# Same compiled .bin, two per-board static addresses
python3 bareBoot/scripts/flash_bareboot_swd.py --chip stm32h503kbu6 \
  --firmware build/bareboot_i2c.bin --addr 0x20
python3 bareBoot/scripts/flash_bareboot_swd.py --chip stm32h503kbu6 \
  --firmware build/bareboot_i2c.bin --addr 0x21
```

---

## 6. Bootloader-to-App Static Address Handoff

Immediately before `RunnerAction::JumpToApp` (jump to `APP_BASE = 0x0800_4000`), BareBoot writes `SoftResetMailbox` (`0x2000_7FE0`) with its active `node_id` and `bus_type = BUS_TYPE_I2C`, using a non-bootloader magic (`REQUEST_APP` / `REQUEST_START_APP`) so that the next reset is **not** mistaken for a bootloader request. `BareFOC` Tier 1 reads the mailbox via `read_soft_reset_mailbox()`, validates it with `SoftResetMailbox::is_valid()`, and adopts the address on its very first boot:

```mermaid
sequenceDiagram
    autonumber
    participant BL as BareBoot (I2C2 @ 0x20)
    participant MB as SoftResetMailbox (0x2000_7FE0)
    participant APP as BareFOC (Tier 1)
    participant NVM as H5FlashStorage (Tier 2)

    BL->>MB: Write node_id=0x20, bus_type=BUS_TYPE_I2C, REQUEST_APP, CRC32
    BL->>APP: JumpToApp (0x0800_4000)
    APP->>MB: read_soft_reset_mailbox() / is_valid()
    MB-->>APP: 0x20 (Tier 1)
    APP->>NVM: Persist 0x20 to ping-pong Sectors 14-15 (Tier 2)
    Note over APP: Stm32I2cTarget binds OAR1 = 0x20 immediately
```

On subsequent cold boots and brownout resets (`!mailbox_valid`), `BareFOC` loads `active_node_id` from Tier 2 `NVM FlashStorage` (or Tier 3 UID fallback) and ACKs at the static address without waiting for I3C `ENTDAA`. See [Bootloader](/platforms/bootloader/) and [FishyServo](/examples/fishyservo/).
