---
layout: default
title: "CAN / CAN-FD"
nav_order: 5
parent: "Protocols"
grand_parent: "BareBoot"
permalink: /bareboot/protocols/can/
description: "CAN and CAN-FD bootloader protocol: admin reboot frame, UUID addressing, and Katapult-compatible framing"
---

# CAN / CAN-FD

The CAN transport carries the same Katapult-compatible BareBoot framing
as every other bus (header `0x01 0x88`, CRC-16, trailer `0x99 0x03`), so
flashing semantics — `CONNECT`, `RX_BLOCK`, `RX_EOF`, `REQ_BLOCK`,
`COMPLETE` — are identical. CAN differs in how nodes are addressed and
how the running application is asked to enter the bootloader.

---

## 1. Node Addressing (UUID)

CAN nodes are addressed by a 6-byte UUID derived from the MCU's factory
UID (`katapult_can_uuid`, seed `0xA16231A7`). A node can also be given a
static CAN ID assignment (`GET_CANBUS_ID` / assigned-ID flow, admin ID
`0x3F0` broadcast family) for multi-node buses where arbitration-based
addressing replaces I2C-style addressing.

## 2. Bootloader Entry Trigger

To transition a running application into BareBoot over CAN, the host
emits the admin reboot frame:

| Field | Value |
|---|---|
| Arbitration ID | `0x3F0` (`CAN_ADMIN_REBOOT_ID`) |
| Payload[0] | `0x02` (`CAN_CMD_REBOOT`) |
| Payload[1..7] | Target node UUID (6 bytes) |

The application accepts the trigger only when **all three** match —
ID, opcode, and its own UUID — so a broadcast reboot frame for another
node never resets this one. In the helper crate this is the pure
decoder `trigger_can(id, payload, uid)`; the bus-target adapter invokes
the shared entry sequence (disarm → mailbox + cookie → reset) on match.
See [Integration](/bareboot/integration/) for the application-side wiring.

## 3. Framing over CAN FD

| Property | Value |
|---|---|
| Frame format | Katapult framing (`0x01 0x88 … 0x99 0x03`, CRC-16 `0x8408` variant) |
| Max frame | 192 bytes (`MAX_FRAME_BYTES`), chunked over multiple CAN FD frames |
| Classic CAN payload | 8 bytes/frame — multi-frame reassembly by the framing layer |
| CAN FD payload | Up to 64 bytes/frame |
| Responses | `ACK (0xA0)`, `NACK (0xF1)`, `COMMAND_ERROR (0xF2)`, `COMMAND_BUSY (0xF3)` |

The framing layer (`bareboot-framing`) reassembles the byte stream
independently of CAN frame boundaries, so the engine sees the identical
command stream as on I2C/UART/USB. Arbitration provides natural
multi-node coexistence: addressed frames only reach the target node,
and error frames never leave a partial flash committed — the commit
journal stays `UPDATE_IN_PROGRESS` and the bootloader keeps listening
(see the lockout work in [Handsfree Entry](/bareboot/handsfree/)).

## 4. Targets with CAN Transport

| Target | CAN peripheral | Notes |
|---|---|---|
| STM32H503 | FDCAN1 | CAN FD capable; see [STM32 targets](/bareboot/targets/stm32/) |
| CH32V203 | bxCAN | Classic CAN; see [CH32 targets](/bareboot/targets/ch32/) |

## 5. Host Side

Host tooling (`bareboot-cli`) speaks the same command set over a
CAN interface (e.g. SocketCAN on Linux, USB-CAN adapters). The
`CONNECT` response carries the same device-info payload (UUID, version)
as on other transports, so one flashtool flow serves every bus.
