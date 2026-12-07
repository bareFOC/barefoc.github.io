---
layout: default
title: "Protocols"
nav_order: 4
parent: "BareBoot"
has_children: true
permalink: /bareboot/protocols/
description: "Wire framing, opcodes, CRC verification, and physical transports supported by BareBoot"
---

# Protocols

BareBoot implements a lean, packet-oriented command protocol derived from Katapult, supporting multiple physical transport layers.

[I2C](/bareboot/protocols/i2c/){: .btn .btn-docs }
[I3C](/bareboot/protocols/i3c/){: .btn .btn-docs }
[UART](/bareboot/protocols/uart/){: .btn .btn-docs }
[USB](/bareboot/protocols/usb/){: .btn .btn-docs }
[CAN](/bareboot/protocols/can/){: .btn .btn-docs }

---

## Katapult Wire Protocol Overview

All flashing sessions follow a standardized packet sequence:

```mermaid
sequenceDiagram
    autonumber
    actor Host as Flashtool Host
    participant BL as BareBoot Target

    Host->>BL: CONNECT (0x11)
    BL-->>Host: ACK (0x01, Proto Ver, Flash Base, Block Size, MCU Type)
    
    loop Block Writes (64-byte payload chunks)
        Host->>BL: SEND_BLOCK (0x12, Addr, Len, Data, CCITT-CRC16)
        BL-->>Host: ACK (0x01)
    end

    opt Verification Readback
        Host->>BL: REQUEST_BLOCK (0x14, Addr, Len)
        BL-->>Host: ACK (0x01, Data, CCITT-CRC16)
    end

    Host->>BL: COMPLETE (0x15)
    BL-->>Host: ACK (0x01)
    Note over BL: Soft Reset / Jump to Application
```

---

## Protocol Opcode Definitions

| Opcode | Hex | Name | Payload Arguments | Description |
|---|---|---|---|---|
| `CMD_CONNECT` | `0x11` | Connect | None | Handshake query; returns hardware capabilities |
| `CMD_SEND_BLOCK` | `0x12` | Send Block | Address (4B), Length (2B), Data ($N$), CRC16 (2B) | Writes a block of binary data to target flash |
| `CMD_REQUEST_BLOCK` | `0x14` | Request Block | Address (4B), Length (2B) | Reads back flash contents for host verification |
| `CMD_COMPLETE` | `0x15` | Complete | None | Commits flashing session and issues system reset |
| `RESP_ACK` | `0x01` | Acknowledge | Optional response payload | Target success response |
| `RESP_NACK` | `0x02` | Negative Acknowledge | Error Code | Target error indication |

---

## Transport Guides

1. <i class="fa fa-exchange bfoc-ico-blue" aria-hidden="true"></i> [**I2C Target (0xF0 Strobe)**](/bareboot/protocols/i2c/):
   1-byte strobe entry, `NOSTRETCH` compliance, multi-drop addressing, and CCITT-CRC16 framing.
2. <i class="fa fa-bolt bfoc-ico-amber" aria-hidden="true"></i> [**MIPI I3C (CCC RSTACT)**](/bareboot/protocols/i3c/):
   Dynamic address allocation (ENTDAA/SETDASA), Common Command Code `RSTACT`, and high-speed SDR transfers up to 12.5 MHz.
3. <i class="fa fa-terminal bfoc-ico-green" aria-hidden="true"></i> [**UART Serial Protocol**](/bareboot/protocols/uart/):
   In-band magic tokens, framed serial break commands, and streaming flash transfers over RS-485 / TTL.
4. <i class="fa fa-usb bfoc-ico-purple" aria-hidden="true"></i> [**USB CDC & DFU Touch**](/bareboot/protocols/usb/):
   Standard 1200-baud touch reset, USB DFU Detach requests, and vendor control endpoint transfers.
5. <i class="fa fa-car bfoc-ico-cyan" aria-hidden="true"></i> [**CAN / CAN-FD**](/bareboot/protocols/can/):
   Admin reboot frame (`0x3F0` + UUID), UUID node addressing, and identical Katapult framing over classic CAN and CAN FD.
