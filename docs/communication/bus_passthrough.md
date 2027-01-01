---
layout: default
title: "Bus Passthrough"
nav_order: 6
parent: "Communication"
permalink: /communication/bus_passthrough/
---

# Bus Passthrough

Bus passthrough lets a PC running the [Master Controller SDK](/tools/master/) reach
downstream BareFOC actuator nodes through a flight controller's (FC) existing
USB or USART link, without a separate USB-to-I2C/UART adapter. The FC acts as a
transport-to-transport bridge: each framed request is decoded into an ordinary
`barefoc_master::Transport` call on the selected downstream bus.

The feature is split across three crates:

| Crate | Side | Responsibility |
|---|---|---|
| `barefoc-master::passthrough` | Host | Frame codec, constants, `PassthroughTransport<IO>` |
| `barefoc-passthrough` | Device | `PassthroughServer<R, W, B>`, `BusRouter`, safety FSM, local FC table |
| `barefoc-stm32::usb_cdc` | Device | Feature-gated `embedded_io` bridge over embassy-usb CDC ACM |

The central FC example in the repository (`examples/central_fc_stm32h5`) wires
a native USB CDC link to I2C and framed UART downstream buses.

---

## 1. Architecture

```mermaid
flowchart LR
    PC["Host application<br/>ControlTableClient / BusScanner / SyncGroup"]
    PT["PassthroughTransport&lt;IO&gt;<br/>barefoc-master::passthrough"]
    LINK["USB CDC / USART CDC<br/>framed bytes + CRC-16"]
    SVR["PassthroughServer&lt;R, W, B&gt;<br/>barefoc-passthrough"]
    ROUTE["BusRouter<br/>partitioned bus IDs"]
    I2C["I2cTransport&lt;I&gt;<br/>I2C0..I2C15"]
    UART["StreamTransport&lt;RX, TX&gt;<br/>UART0..UART15"]
    LOCAL["LocalControlTable<br/>0xF0"]
    NODE["Actuator nodes<br/>512-byte control table"]

    PC --> PT --> LINK --> SVR --> ROUTE
    ROUTE --> I2C --> NODE
    ROUTE --> UART --> NODE
    ROUTE --> LOCAL
```

Only the transport is swapped in host code; the typed client, scanner and sync
group are unchanged. The device server reuses the same inner transports as a
local master, so register-pointer semantics, bulk reads and atomic
`SYNC_WRITE` dispatch are identical on both sides. The full register map is
described in [Universal Control Table](/communication/control_table/) and the
servo framing in [MultiBus](/communication/multibus/).

---

## 2. Frame format (protocol v2)

```text
[0xA5][version=0x02][opcode][bus][node][hi][lo][len_lo][len_hi][payload ...][crc16_le]
   0        1          2      3    4    5   6     7       8      9..9+len       +2
```

| Field | Size | Meaning |
|---|---|---|
| sync | 1 | `0xA5` |
| version | 1 | `0x02` |
| opcode | 1 | Request opcode; responses set bit 7 (`opcode \| 0x80`) |
| bus | 1 | Partitioned bus ID (§4) |
| node | 1 | Target node address on that bus |
| hi / lo | 1 + 1 | Request: big-endian 16-bit register pointer (or raw-read length for `OP_RAW_READ`). Response: typed status / sub-status flags |
| len | 2 | Little-endian `u16` payload length (`len_lo`, `len_hi`), `0..=512` |
| payload | `len` | Little-endian register values or opcode-specific data |
| crc16 | 2 | CRC-16/CCITT-FALSE (poly `0x1021`, init `0xFFFF`, no reflection, XOR-out `0x0000`) over bytes `0..9+len`, appended little-endian |

Maximum payload is **`512` bytes** (`PT_MAX_PAYLOAD = 512`, `PT_HEADER_LEN = 9`, `PT_OVERHEAD = 11`), giving a
deterministic maximum frame of **523 bytes** (`MAX_FRAME_LEN = 523`). Both sides use one stack buffer;
there is no heap and no `dyn Transport`.

A frame with an invalid CRC, unsupported version or oversized payload is
discarded without any bus transaction. On the device it is answered with an
error status but **does not exit passthrough mode**.

---

## 3. Opcodes and status codes

| Opcode | Name | Purpose |
|---|---|---|
| `0x01` | `OP_PING` | Link/status check; legal in normal mode |
| `0x02` | `OP_ENTER` | Enter passthrough (disarmed only) |
| `0x03` | `OP_EXIT` | Leave passthrough, broadcast disarm |
| `0x04` | `OP_GET_INFO` | Protocol version, capabilities, MTU, firmware version, OTA chunk size, and `BusDescriptor[]` manifest |
| `0x05` | `OP_DISCOVER` | UDP auto-discovery probe (returns the same manifest payload as `OP_GET_INFO`) |
| `0x10` | `OP_READ` | Register read on selected bus |
| `0x11` | `OP_WRITE` | Register write on selected bus |
| `0x12` | `OP_SYNC_WRITE` | Atomic raw packet dispatch (`send_packet`) |
| `0x13` | `OP_RAW_WRITE` | Raw downstream write (no register prefix) |
| `0x14` | `OP_RAW_READ` | Raw downstream read (`[hi, lo]` = big-endian length) |
| `0x15` | `OP_SET_BUS_CONFIG` | Atomic downstream bus config targeting `frame.bus` (`[baud: u32 LE][timeout_ms: u16 LE]`) |
| `0x20` | `OP_SCAN_BUS` | Single-frame I2C address bitmask |
| `0x30` | `OP_KEEPALIVE` | Refresh watchdog without bus I/O |
| `0x31` | `OP_EMERGENCY_STOP` | Immediate disarm and exit |
| `0x40` | `OP_OTA_BEGIN` | Begin host OTA update (`[total_size: u32 LE][crc32: u32 LE][target_slot: u8]`; refused with `NotDisarmed` if armed) |
| `0x41` | `OP_OTA_WRITE` | Idempotent host OTA chunk write (`[offset: u32 LE][chunk..]`) |
| `0x42` | `OP_OTA_COMMIT` | Verify full IEEE CRC-32 (`[crc32: u32 LE]`) and mark inactive slot bootable |
| `0x43` | `OP_OTA_REBOOT` | Reboot host board into newly committed image (refused with `NotDisarmed` if armed) |

Responses echo `opcode | 0x80` and set `hi` to one of:

| Code | Status | Code | Status |
|---|---|---|---|
| `0x00` | `Ok` | `0x07` | `InvalidLength` |
| `0x01` | `NotDisarmed` | `0x08` | `InvalidCrc` |
| `0x02` | `NotInPassthrough` | `0x09` | `UnsupportedOpcode` |
| `0x03` | `InvalidBus` | `0x0A` | `UnsupportedVersion` |
| `0x04` | `BusNak` | `0x0B` | `ExecutionFault` |
| `0x05` | `BusTimeout` | `0x0C` | `SessionExpired` |
| `0x06` | `BusBusy` | | |

On the host, `BusNak` maps to `TransportError::NoAcknowledge`, `BusTimeout` to
`TransportError::Timeout`, and the safety/protocol statuses to
`TransportError::Protocol` with a stable static message.

`OP_GET_INFO` and `OP_DISCOVER` return a **14-byte `DeviceInfo` header** immediately
followed by `bus_count` × **8-byte `BusDescriptor`** entries in a single packet:

| Offset | Field | Type | Description |
|---|---|---|---|
| `0` | `protocol_version` | `u8` | `0x02` |
| `1..5` | `supported_buses` | `u32` LE | Capability bitmask (`BUS_CAP_I2C`, `BUS_CAP_UART`, `BUS_CAP_CAN`, `BUS_CAP_LOCAL`, `BUS_CAP_HOST_OTA = 1 << 4`) |
| `5..7` | `max_payload` | `u16` LE | Maximum frame payload (`512`) |
| `7..11` | `firmware_version` | `u32` LE | Bridge firmware version |
| `11..13` | `ota_max_chunk` | `u16` LE | Max bytes per `OP_OTA_WRITE` chunk (`0` if unsupported) |
| `13` | `bus_count` | `u8` | Number of trailing `BusDescriptor` entries |

Each `BusDescriptor` is 8 bytes LE: `[bus_id: u8][mode: u8][default_baud: u32 LE][flags: u8][reserved: u8]`.

---

## 4. Multi-bus addressing

| Bus ID | Class | Device implementation |
|---|---|---|
| `0x00..=0x0F` | I2C0..I2C15 | `I2cTransport<I>` (2-byte big-endian pointer) |
| `0x10..=0x1F` | UART0..UART15 | `StreamTransport<RX, TX>` (framed register protocol only; no ASCII Commander) |
| `0x20..=0x2F` | CAN0..CAN15 | Reserved in protocol v1 (available via a custom `BusAccess`) |
| `0xF0` | `LOCAL_FC` | Local control table: firmware, capabilities, error flags, thermal telemetry, mode state |
| `0xFF` | `BROADCAST_ALL` | Mode entry verification and disarm broadcast |

The local FC table begins at `0x00`:

| Offset | Constant | Type | Access | Description |
|---|---|---|---|---|
| `0x00` | `LOCAL_REG_MODE_STATE` | `u8` | RO | `0` normal, `1` passthrough |
| `0x02` | `LOCAL_REG_FIRMWARE_VERSION` | `u32` LE | RO | Bridge firmware version |
| `0x08` | `LOCAL_REG_CAPABILITIES` | `u32` LE | RO | Capability bitmask |
| `0x0C` | `LOCAL_REG_ERROR_FLAGS` | `u32` LE | RO | Bridge error bitmask |
| `0x10` | `LOCAL_REG_TEMPERATURE` | `f32` LE | RO | Thermal telemetry (°C) |
| `0x14` | `LOCAL_REG_WATCHDOG_TIMEOUT_MS` | `u16` LE | R/W | Safety watchdog timeout (default `500` ms; `1000` ms recommended on UDP) |

Per-bus discovery and configuration are no longer carried in `BUS_LOCAL`
registers: protocol v2 reports all populated buses via `BusDescriptor[]` in
`OP_GET_INFO` / `OP_DISCOVER` and configures baud/timeout atomically with
`OP_SET_BUS_CONFIG` (`0x15`).

**`BusMode` values:**

| Value | Variant | Electrical / Framing Mode |
|---|---|---|
| `0` | `I2c` | I2C controller (`0x00..=0x0F`) |
| `1` | `UartFullDuplex` | Full-duplex TTL UART (`0x10..=0x1F`) |
| `2` | `Rs485` | Half-duplex RS-485 with `DE`/`!RE` direction control |
| `3` | `UartSingleWire` | Dual-pin (`TX` + `RX` externally tied) single-wire UART with TX-echo discard |
| `4` | `Can` | CAN / FDCAN bus (`0x20..=0x2F`) |

### Dual-Pin Single-Wire UART Wiring & Echo Discard

Single-wire UART slots (`BusMode::UartSingleWire`, e.g. bus `0x12`) intentionally use **separate `TX` and `RX` pins** tied externally to the shared data line (open-drain `TX` or diode/resistor tie), rather than runtime pin-mux switching. Because `RX` listens to every transmitted byte, firmware strips the echoed prefix using the `#![no_std]` helpers in `bareboot-passthrough`:

- `strip_tx_echo(tx_len, rx)` — slices past the `tx_len` echoed bytes.
- `verify_and_strip_tx_echo(tx, rx)` — verifies the echo matches byte-for-byte and returns `Err(index)` on bus contention.
- `Rs485Turnaround` — computes conservative 8N1 byte-time and `DE`/`!RE` release delays (`tx_release_delay_us(baud)`) for half-duplex RS-485 slots.

`OP_SCAN_BUS` returns a **16-byte bitmask** covering all 128 seven-bit I2C
addresses in one round trip; bit `n` is set when address `n` acknowledged.
Ordinary host-side `BusScanner` reads are still forwarded verbatim, so no
host-side variant is required.

---

## 5. Safety state machine

```mermaid
stateDiagram-v2
    [*] --> Normal
    Normal --> Passthrough: OP_ENTER (FC + nodes disarmed) + broadcast disarm
    Normal --> Normal: OP_PING / OP_GET_INFO
    Passthrough --> Normal: OP_EXIT
    Passthrough --> Normal: watchdog expiry
    Passthrough --> Normal: link loss / I/O fault
    Passthrough --> Normal: OP_EMERGENCY_STOP
    Passthrough --> Passthrough: any valid frame (watchdog kick)
```

1. **Entry verification** — `OP_ENTER` is rejected with `NotDisarmed` while the
   FC is armed or any downstream `REG_TORQUE_ENABLE` (`0x12C`) is nonzero.
2. **Active disarm** — on accepted entry the FC broadcasts
   `REG_TORQUE_ENABLE = 0` to every actuator bus before forwarding any frames.
3. **Watchdog** — every valid frame (or `OP_KEEPALIVE`) refreshes a timer sourced
   from `REG_WATCHDOG_TIMEOUT_MS` (`0x1C0`, default 500 ms).
4. **Exit** — exit, timeout, link loss or a safety fault always broadcasts the
   disarm again, clears the mode-state bit, restores bus roles and resumes
   flight-control operation. Later register frames are answered with
   `NotInPassthrough`.
5. **Arbitration** — while active, one passthrough task owns bus I/O; the
   application suspends normal flight-control bus access until exit.

---

## 6. Host and device setup

Declare the downstream bus and upstream host link in `barefoc.cfg` on the passthrough bridge board, or bind `barefoc_passthrough` to your `embedded_io` USB/USART stream and `embedded_hal::i2c::I2c` master directly in custom flight-controller firmware. `[communication <name>]` names are semantic; `protocol` is mandatory and `peripheral` is auto-resolved from pins.

**barefoc.cfg:**

```ini
[communication host_link]
protocol: uart
tx_pin: PA9
rx_pin: PA10
bitrate: 115200

[communication downstream_bus]
protocol: i2c
role: master
scl_pin: PB6
sda_pin: PB7
```

**Rust (`barefoc-core`):**

```rust,ignore
// Host: no other code changes needed.
let mut pt = PassthroughTransport::new(port); // embedded_io::Read + Write
pt.enter_passthrough()?;
let info = pt.get_info()?;
let mut client = ControlTableClient::new(0x40, &mut pt);
let angle = client.read_f32(REG_PRESENT_POSITION)?;
let mask = pt.scan_bus_fast(BUS_I2C_BASE)?; // optional single-frame scan
pt.exit_passthrough()?;
```

```rust,ignore
// Device: application supplies the stream halves and the inner transports.
let buses = DeviceBuses::new(
    Some(I2cTransport::new(i2c_master)),
    Some(StreamTransport::new(uart_rx, uart_tx)),
    LocalControlTable::new(FW_VERSION, capabilities),
);
let mut server = PassthroughServer::new(usb_cdc_reader, usb_cdc_writer, buses);
loop {
    let now_ms = clock.now_ms();
    let _ = server.service(now_ms)?; // auto-disarms on exit / timeout / link loss
}
```

`barefoc-stm32` exposes the blocking CDC bridges behind the
`usb-cdc-passthrough` feature (`UsbCdcReader`, `UsbCdcWriter`, `UsbCdcStream`).
The existing USART CDC path is an interchangeable attachment: the server is
generic over `embedded_io` and produces byte-identical responses for both.

### Configurable ESP32-S3/P4 Wi-Fi UDP Passthrough (`barefoc-esp32`)

Enable the `passthrough` feature on `barefoc-esp32` to integrate multi-bus and Wi-Fi UDP passthrough into an ESP32-S3/P4 application without hardcoding network credentials, IP addresses, ports, or GPIO pins:

- `WifiPassthroughConfig` / `WifiPassthroughMode`: choose `SoftAp { ssid, password, ip, prefix_len, dhcp_enabled }` or `Sta { ssid, password }`, plus `listen_port`, `watchdog_ms`, and `max_datagram_len`.
- `DownstreamBusConfig`: declare placeholder GPIO pin descriptors for `I2c`, `UartFullDuplex`, `Rs485`, and dual-pin `UartSingleWire` slots.
- `PassthroughBusRouter<I, U, O>`: implements v2 `bareboot_passthrough::BusAccess`, routing `0x00..=0x0F` to `I2cBusPort`, `0x10..=0x1F` to `UartBusPort`, `0xF0` to `LocalControlTable`, `OP_GET_INFO` / `OP_DISCOVER` via `bus_descriptors`, `OP_SET_BUS_CONFIG` via `configure_bus`, and optional `OP_OTA_*` to a `HostOtaPort` backend via `.with_ota(...)`.
- `UdpPeerGuard`: single-owner session guard shared between UDP and USB CDC-ACM tasks; returns `StatusCode::BusBusy` if a second peer tries to hijack an active session and releases on `OP_EXIT` or watchdog expiry.

### UDP Auto-Discovery & Android SoftAP Socket Binding

`bareboot_passthrough::udp::discover_udp_bridges(port, timeout)` broadcasts an `OP_DISCOVER` (`0x05`) frame and collects responding `DiscoveredBridge` entries containing the bridge address, `DeviceInfo`, and `BusDescriptor[]` manifest. `bareConfig` runs this probe (150 ms timeout) during transport scans under **Wi-Fi UDP (Passthrough)** while retaining manual endpoint editing.

> **Android SoftAP note:** When connected to a SoftAP with no internet route, Android may route UDP sockets over cellular unless the socket file descriptor is bound via `android.net.Network.bindSocket(fd)` before sending/receiving. Use `UdpStream::socket()` to obtain the underlying socket before issuing traffic.

### Host Board OTA & MCP Tooling

`bareboot_client::run_host_ota(session, image, target_slot, on_progress)` computes IEEE 802.3 CRC-32, streams idempotent `OP_OTA_WRITE` chunks sized to the bridge's advertised `ota_max_chunk`, commits via `OP_OTA_COMMIT`, and reboots via `OP_OTA_REBOOT`.

In `bareconfig-mcp`:
- `bareconfig_flash_firmware` and `bareconfig_flash_bootloader` accept optional `bus_id` (defaults to `0x00` for I2C0) and `baud` for targeting downstream UART/RS-485/single-wire/I2C buses over passthrough.
- `bareconfig_flash_host_ota` maps to `FlashBackend::HostOta` to update the host bridge board itself over `udp://` or `serial://`.

---

## 7. Verification

```bash
cargo check -p barefoc-master && cargo test -p barefoc-master
(cd barefoc-comms && cargo test -p barefoc-passthrough)
(cd barefoc-hal && cargo check -p barefoc-stm32 --features usb-cdc-passthrough)
(cd examples/central_fc_stm32h5 && cargo check --target thumbv8m.main-none-eabihf)
```

Host and device unit tests cover CRC vectors, corrupted/oversized frames,
exact `GET_INFO` and scan bytes, typed client / scanner / sync reuse, entry
refusal and acceptance, single-frame scan, keepalive and watchdog expiry,
emergency stop, local-mode reads, and byte-identical responses across stream
implementations. No test requires hardware.

---

## Related pages

- [Master Controller SDK](/tools/master/)
- [MultiBus register transport](/communication/multibus/)
- [Universal Control Table](/communication/control_table/)
- [Copper Bridge (`cu-barefoc`)](/communication/copper_bridge/)
