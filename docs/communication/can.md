---
layout: default
title: "CAN"
nav_order: 5
parent: "Communication"
permalink: /communication/can/
---

# CAN

The `barefoc::communication::can` module defines standardized 8-byte Controller Area Network (CAN 2.0A/B) frame structures for high-speed deterministic robotic buses. It enables host controllers to stream motion targets, monitor high-rate telemetry, and trigger bootloader hand-offs with zero dynamic allocation.

---

## 1. CAN Frame Architecture

All motion and telemetry frames use standard 11-bit identifiers partitioned by function and motor index:

```mermaid
flowchart LR
    Host["Host Controller / Robot Master"]
    Bus{{"CAN Bus (1 Mbps / 500 kbps)"}}
    Node["BareFOC Actuator Node"]

    Host -->|"Setpoints Frame (0x100 + mot_id)<br/>[Pos: f32 (4B) | VelLimit: f32 (4B)]"| Bus
    Bus --> Node
    Node -->|"Telemetry Frame (0x200 + mot_id)<br/>[PresentPos: f32 (4B) | PresentCurr: f32 (4B)]"| Bus
    Bus --> Host
    Host -->|"Admin Bootloader Frame (0x07F)<br/>[Cookie: 0x5984E3FA6CA1589B (8B)]"| Bus
    Bus --> Node
```

### Identifier Map

| Frame Identifier | Range | Direction | Payload Size | Purpose |
|:---:|:---:|:---:|:---:|---|
| `CAN_ID_SETPOINT_BASE` | `0x100` – `0x103` | Host $\to$ Node | 8 bytes | Goal position (f32) + Velocity limit (f32) for motor $0..3$ |
| `CAN_ID_TELEMETRY_BASE` | `0x200` – `0x203` | Node $\to$ Host | 8 bytes | Present position (f32) + Present current (f32) for motor $0..3$ |
| `CAN_ID_REBOOT_BOOTLOADER` | `0x07F` | Host $\to$ Node | 8 bytes | Administrative reset into Katapult recovery bootloader |

---

## 2. Frame Payload Formats

### A. Motion Setpoint Frame (`0x100` + `mot_id`)

Command frame sent periodically by the master motion controller:

| Byte Offset | Field | Data Type | Encoding | Description |
|:---:|---|---|:---:|---|
| `0..=3` | `position_target` | `f32` | Little-Endian IEEE 754 | Commanded shaft angle target (rad) |
| `4..=7` | `velocity_limit` | `f32` | Little-Endian IEEE 754 | Maximum velocity ceiling for this step (rad/s) |

### B. Telemetry Feedback Frame (`0x200` + `mot_id`)

Feedback frame transmitted by the actuator at regular telemetry intervals:

| Byte Offset | Field | Data Type | Encoding | Description |
|:---:|---|---|:---:|---|
| `0..=3` | `present_position` | `f32` | Little-Endian IEEE 754 | Measured shaft position (rad) |
| `4..=7` | `present_current` | `f32` | Little-Endian IEEE 754 | Measured motor phase current (A) |

### C. Bootloader Reboot Frame (`0x07F`)

Administrative trigger commanding the actuator to disarm PWM and reset into Katapult:

| Byte Offset | Field | Value | Description |
|:---:|---|---|---|
| `0..=7` | `cookie` | `0x5984_E3FA_6CA1_589B` | 64-bit Katapult bootloader request token |

---

## 3. Rust Encoding & Decoding APIs

**barefoc.cfg:**

```ini
[communication host_bus]
protocol: fdcan
tx_pin: PB9
rx_pin: PB8
can_enable_pin: PC13
bitrate: 1000000
# peripheral omitted: resolved to FDCANx from (mcu, protocol, tx_pin, rx_pin); set `peripheral: FDCAN1` to override
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::communication::can::{
    encode_can_position_frame, decode_can_position_frame,
    encode_can_telemetry_frame, decode_can_reboot_frame,
    CAN_ID_SETPOINT_BASE, CAN_ID_TELEMETRY_BASE, CAN_ID_REBOOT_BOOTLOADER,
};
use barefoc_core::control_table::ControlTable;

// 1. Host encoding a setpoint frame for motor 0
let frame_data = encode_can_position_frame(3.14159, 25.0);
// Send CAN frame with ID = CAN_ID_SETPOINT_BASE + 0 (0x100)

// 2. Actuator decoding incoming frame
let (target_pos, vel_limit) = decode_can_position_frame(&frame_data);
table.set_goal_position(target_pos);
table.set_velocity_limit(vel_limit);

// 3. Actuator transmitting telemetry response
let telem_data = encode_can_telemetry_frame(table.present_position(), table.present_current());
// Transmit CAN frame with ID = CAN_ID_TELEMETRY_BASE + 0 (0x200)

// 4. Checking for administrative bootloader request
if rx_id == CAN_ID_REBOOT_BOOTLOADER && decode_can_reboot_frame(&rx_payload) {
    bootloader.enter_bootloader();
}
```

---

## 4. MultiBus CAN Target Stream (`barefoc-multibus`)

Sections 1–3 describe the fixed 8-byte frame API in `barefoc-core::communication::can`. The device-side **MultiBus CAN target** (`barefoc_multibus::can_target::CanMultibusTarget`) is a separate, segmented framing that carries the Dynamixel v1/v2 servo-protocol byte stream over Classic CAN or CAN-FD. It shares its CAN identifiers with the BareBoot/Katapult bootloader so one node address serves both the application and the bootloader.

### Identifier assignment

For a node id $n$:

$$
\text{RX}_{\text{host}\to n} = 0x100 + (n \ll 1), \qquad
\text{TX}_{n\to\text{host}} = 0x100 + (n \ll 1) + 1
$$

This matches `bareboot_framing::can_admin::DATA_ID_BASE` and `TX_OFFSET`.

### Framing

- **RX:** packets are concatenated into one byte stream with no per-packet header; `StreamingServoParser` extracts complete, checksummed frames.
- **TX:** response packets are chopped into 8-byte (Classic) or 64-byte (CAN-FD) chunks.
- **Instructions dispatched:** `PING`, `READ`, `WRITE`, `SYNC_WRITE`, `ACTION`, `REBOOT`. Register accesses use the same 16-bit pointer idiom as the I2C / I3C / SPI targets, so one register map serves every bus.

```mermaid
sequenceDiagram
    participant H as Host (bareConfig / barefoc-master)
    participant N as BareFOC node n
    H->>N: CAN 0x100+(n<<1) · DXL2 READ [addr, len]
    N->>N: RegMap read_phase
    N-->>H: CAN 0x100+(n<<1)+1 · DXL2 status [err, data…]
    H->>N: CAN 0x100+(n<<1) · DXL2 WRITE [addr, data]
    N->>N: RegMap write_phase
    N-->>H: CAN 0x100+(n<<1)+1 · DXL2 status [err]
    H->>N: CAN 0x100+(n<<1) · DXL2 REBOOT
    N->>N: write SoftResetMailbox (BUS_TYPE_CAN, n)
    N-->>N: reset into BareBoot
```

### Bootloader hand-off

On `INST_REBOOT`, or on a write of `CMD_REBOOT_BOOTLOADER` (`0xF0`) to `REG_REBOOT_CMD` / `CMD_BOOTLOADER_REBOOT` to `REG_CMD_REBOOT_BOOTLOADER`, an armed target writes a `SoftResetMailbox` with `BUS_TYPE_CAN` and the active node id, then performs a system reset. The bootloader re-uses the same node id and CAN identifiers.

### Platform surfaces

| Surface | Type | CAN peripheral |
|---|---|---|
| `barefoc-stm32::bus_target_can` | `Stm32CanMultibusTarget` | FDCAN (Classic 8 B / FD 64 B) |
| `barefoc-ch32::bus_target_can` | `Ch32CanMultibusTarget` | bxCAN (Classic 8 B) |

Both are compile-checked; CAN timing, filtering, and the reset hand-off require hardware verification.
