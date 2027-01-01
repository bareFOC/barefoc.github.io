---
layout: default
title: "UART Multibus Transport"
nav_order: 8
parent: "Communication"
permalink: /communication/uart_multibus/
---

# UART Multibus Transport

UART Multibus is an addressed, multi-drop UART transport for segments of
many nodes on one harness. It reuses the existing four-pin I2C/I3C
connector positions with a **split two-wire electrical profile** — DOWN
(host TX, all node RX) and UP (all node TX, host RX) — or an **RS-485
half-duplex profile** with a single direction-enable pin (`DE` tied to
`/RE`) instead of UP mode switching, and wraps the existing BareBoot
Katapult payloads and the app register protocol in a length-prefixed
addressed envelope. The bootloader engine, commit journal, and partition
layout are unchanged; all behaviour sits behind the existing
`BusTransport` seam in `bareboot-framing`.

```mermaid
flowchart LR
    subgraph Host["Host dongle"]
        H["Serial host<br/>bareboot-client / bareConfig"]
    end
    subgraph Segment["Split segment (≤1.5 m, ≤16 nodes)"]
        N1["Node 0x30<br/>bareBoot or app"]
        N2["Node 0x31<br/>bareBoot or app"]
        N3["Node …"]
    end
    H -->|"DOWN: host TX → all RX<br/>push-pull, 40 Ω damper"| N1
    H -->|"DOWN"| N2
    H -->|"DOWN"| N3
    N1 -->|"UP: 180 Ω series each<br/>2.2 kΩ host pull-up"| H
    N2 -->|"UP"| H
    N3 -->|"UP"| H
```

---

## Target support matrix

Status legend: **✅** implemented and verified at the stated level;
**🔶** code-complete and build-/host-test-verified, bench verification
pending; **❌** not implemented for that target.

| Target | BareBoot `uart-multibus` profile | App-side target | Pin notes |
|---|---|---|---|
| STM32H503 | 🔶 USART1 + GPIO mode switching, 115200 boot tier; builds in 11,416 B of the 16 KiB slot | 🔶 `Stm32UartMultibusTarget` (feature `uart-multibus`); either/or vs the I2C target on STM32H503 (app slot full) | [STM32](#uart-multibus-pin-notes-stm32h503) |
| STM32G431 | 🔶 USART1 + optional RS-485 `DE`, `TC`-gated release; `configs/stm32g431-rs485.cfg` builds in 10,256 B of the 16 KiB slot | 🔶 `Stm32UartMultibusTarget` (feature `uart-multibus`) with `UartMultibusPins::de` | [STM32G4](#uart-multibus-pin-notes-stm32g431) |
| PY32F072 | 🔶 `--features uart-multibus` profile builds | ❌ not ported | [PY32](#uart-multibus-pin-notes-py32f072) |
| CH32V203 | 🔶 `--features uart-multibus` profile builds; optional `BAREBOOT_DE_PIN` RS-485 `DE` with `USART_STATR.TC` gating | ❌ not ported | [CH32](#uart-multibus-pin-notes-ch32v203) |
| RP2040 | 🔶 `--features uart-multibus` profile builds (PL011 + `PADS.OD`) | ❌ not ported (RP2350 bootloader port pending) | [RP2040](#uart-multibus-pin-notes-rp2040) |

All cells are bench-pending: host tests and firmware builds are complete,
scope/eye-diagram and multi-node flash verification on the split harness
remain scheduled hardware work (see the bench checklist in
`reports/uart_multibus_transport_assessment.md`).

---

## Envelope format

Every frame on DOWN and UP uses the same envelope:

| Field | Size | Meaning |
|---|---|---|
| Preamble | 2 B | `0x55 0xA5` |
| ADDR | 1 B | `0x00` unassigned, `0x01..=0x7F` session address (provision in `0x08..=0x77`), `0xFF` broadcast (control only) |
| CTRL | 1 B | `[7:4]` channel: `0` control/discovery, `1` bareBoot Katapult payload (byte-identical inner frame, ≤192 B), `2` app register payload; bit0 `DIR` (`0x01`, 1 = node → host); bit1 `ACK_REQ` (`0x02`, reserved in v1); bit2 `ALERT_PENDING` (`0x04`, node → host piggybacked alert flag) |
| LEN | 2 B LE | Payload length, ≤512 B on the wire |
| PAYLOAD | LEN B | Channel payload |
| CRC16 | 2 B LE | Katapult CRC16-CCITT over `ADDR..PAYLOAD` |

Frames with a bad LEN or CRC are dropped, never executed. The inner
Katapult frame (channel 1) keeps its own CRC, so an envelope-level
mishap still fails closed.

### Zero-bandwidth alert signaling (`CTRL_ALERT_PENDING`)

Bit 2 (`0x04`) of `CTRL` is defined as `CTRL_ALERT_PENDING` on node → host
replies (`DIR = 1`). For example, an app-channel reply carries `0x21` when
no alert is pending and `0x25` when an alert is pending.

- **Node side (`Stm32UartMultibusTarget`)**: call `set_alert_pending(true)`
  when a fault, status change, or deferred event needs host attention. Every
  subsequent node → host reply envelope sets bit 2 automatically with zero
  extra wire bytes or polling traffic.
- **Host side (`SerialMultibusBus` / `LinuxUartMultibusTransport`)**: each
  accepted reply envelope updates `last_alert_pending()` from
  `ctrl_alert(ctrl)`. When set, the host can fetch the node's status/fault
  registers on the next turn without having spent dedicated alert-polling
  bandwidth while the bus was healthy.

### Streaming-skip reception

Every node sees all DOWN traffic. Non-addressed nodes discard foreign
frames by counting `LEN + 2` bytes — no buffering, no CRC — so a
192-byte flash block to another node, including payload bytes that look
like a preamble, never wakes them:

```mermaid
stateDiagram-v2
    [*] --> Hunt
    Hunt --> Sync: 0x55
    Sync --> Sync: 0x55 (stays in Sync)
    Sync --> Header: 0xA5
    Sync --> Hunt: other
    Header --> Payload: ADDR is mine or broadcast
    Header --> Skip: ADDR is foreign
    Header --> Hunt: LEN over cap
    Payload --> Hunt: CRC ok (frame)<br/>CRC bad (drop)
    Skip --> Hunt: LEN+2 bytes counted
    Hunt --> Hunt: idle timeout (partial dropped)
```

The `0x55`-in-Sync rule matters: traffic `0x55 0x55 0xA5` (a trailing
`0x55` from prior traffic) still locks onto the preamble. After an
idle timeout, partial frames are dropped and hunting resumes. The
parser is a single shared implementation in `bareboot-protocol` used by
both the bootloader transport and the app target.

---

## Split two-wire electrical profile

| Element | Rule |
|---|---|
| DOWN | Host-driven only, push-pull; contention is physically impossible |
| UP series | 180 Ω per node at the connector (caps collision current) |
| UP pull-up | Single 2.2 kΩ at the host end; node internal pull-ups **off** in all modes |
| DOWN damper | 33–47 Ω at the host end |
| Envelope | ≤1.5 m trunk, ≤16 nodes, <250 mV host↔node ground offset, common switched logic rail (mandatory: an unpowered node clamps UP/DOWN through ESD diodes) |

Worst-case opposite-drive contention is approximately
$I \approx \frac{3.3\ \mathrm{V}}{2 \cdot (180\ \Omega + 40\ \Omega)} \approx 7.5\ \mathrm{mA}$,
inside per-pin DC ratings on all targets.

### UP drive modes (`BusDriveMode`)

| Mode | Use | Pin configuration |
|---|---|---|
| `RxIdle` | Default/boot, all non-addressed nodes | Floating input, internal pull-up off |
| `TxOpenDrain` | Discovery replies only | AF open-drain; simultaneous replies form a harmless wired-AND |
| `TxPushPull` | Unicast replies | AF push-pull, low/medium slew only (never very-high) |

TX completion polls the USART TC flag (never TXE), and UP returns to
`RxIdle` immediately after each reply. Toggling the USART TE bit alone
does not reliably tri-state the pin; implementations rewrite GPIO
mode/output-type registers. A node fault that holds UP driven cannot
blind DOWN: the host broadcasts `EMERGENCY_SILENCE` on DOWN at any time
to force UP floating and abort the session.

---

## RS-485 half-duplex profile (`protocol: rs485`)

Use `protocol: rs485` with `tx_pin`, `rx_pin`, and `de_pin`. `DE` is tied to `/RE` on the
transceiver (one-pin direction control): the node holds `DE`
de-asserted while idle or receiving, asserts it before the first byte
enters the TX data register, and releases it only after hardware
`TC` (Transmission Complete) — i.e. after the stop bit of the final
CRC16 byte has left the shift register.

```mermaid
sequenceDiagram
    participant N as RS-485 node
    participant T as Transceiver (DE=/RE)
    participant B as Bus
    N->>T: DE asserted (TX enable)
    N->>B: envelope bytes + CRC16
    N->>N: poll USART TC
    N->>T: DE released after TC (RX enable)
    B-->>N: next request
```

| Element | Rule |
|---|---|
| `de_pin` | Klipper syntax; `!` inverts (`!PA12` = active-low `DE`) |
| Pin set | `tx_pin`/`rx_pin` **or** legacy `down_pin`/`up_pin` when `de_pin` is present |
| No `de_pin` | Split two-wire profile: `down_pin` + `up_pin` remain required |
| Termination | 120 Ω at both physical ends of the RS-485 trunk; failsafe bias at the host |
| Direction | Software GPIO `DE`; hardware `USART CR3.DEM` is deliberately not used (no RTS pin-mux constraint) |

Software `DE` costs roughly 1–2 µs of turnaround versus hardware
driver-enable, negligible at 115200–2 Mbps. `TC` gating is the critical
part: releasing `DE` on `TXE` truncates the CRC tail. On CH32V203 the
same flag is `USART_STATR.TC` (bit 6); on STM32 it is `USART_ISR.TC`.

---

## Guarded dual-mode reception (normal-UART compatibility)

A multibus bootloader on a plain point-to-point 3.3 V UART (host TX →
DOWN pin, host RX → UP pin) flashes with stock raw Katapult tools at its
115200 boot baud, and on a segment answers enveloped sessions. Raw
acceptance is a latched privilege, not per-frame sniffing:

| Guard | Rule |
|---|---|
| Idle-gap gate | Raw mode may only be *entered* by a raw `CONNECT` arriving after ≥5 ms of DOWN silence |
| Envelope lockout | The first valid envelope observed this boot (including a LEN-skipped foreign frame) permanently disables raw mode for the boot |
| CONNECT-only latch | Only a raw `CONNECT` latches direct mode; a stray raw `SEND_BLOCK`/`COMPLETE` never establishes a session |

Together these close the cross-node hole where a node rebooting
mid-frame could latch onto another node's inner channel-1 Katapult
frame. Envelopes are always accepted, and **replies mirror the request
framing**: raw in → bare Katapult reply; enveloped in → enveloped reply.
The app side is envelope-only.

```mermaid
flowchart TD
    A["Byte arrives"] --> B{"Parser mid-frame?"}
    B -->|"yes"| C["Envelope parser"]
    B -->|"no"| D{"0x55?"}
    D -->|"yes"| C
    D -->|"no"| E{"Raw latched?"}
    E -->|"yes"| F["Raw Katapult buffer"]
    E -->|"no"| G{"0x01 after ≥5 ms silence<br/>and no envelope seen this boot?"}
    G -->|"yes"| H["Raw candidate buffer"]
    H --> I{"Complete frame<br/>is CONNECT?"}
    I -->|"yes"| F
    I -->|"no"| J["Discard candidate"]
    G -->|"no"| K["Discard byte"]
```

---

## Discovery and addressing (channel 0)

Addresses are volatile session state: assigned per power-up by host
discovery, never persisted by default. Discovery is RDM-style binary
search over each node's 64-bit `node_uid` (FastHash64 of the factory
UID), with open-drain colliding replies:

| Opcode | Direction | Payload | Behaviour |
|---|---|---|---|
| `DISC_UNMUTE` | broadcast | `[mode]` 0=all-unassigned, 1=all | Marks matching nodes unmuted |
| `DISC_BRANCH` | broadcast → OD reply | `[uid_lo, uid_hi]` → `{node_uid, state}` | Unmuted in-range nodes reply open-drain |
| `ASSIGN_ADDR` | broadcast | `[node_uid, new_addr, persist]` | Matching node takes the address and mutes; `persist=1` is commissioning-only |
| `SET_BAUD` | broadcast/unicast | `[baud:u32 LE]` | Switches after a fixed commit delay; broadcast is strictly no-ACK |
| `EMERGENCY_SILENCE` | broadcast | `[addr\|0xFF]` | Forces UP floating, aborts session |
| `PING` | unicast | — → `{node_uid, state, addr}` | Verifies assignments and baud switches |

The host holds every `DISC_BRANCH` listening window open in full
(≈5 ms at 115200, baud-scaled): trailing bytes inside the window
reclassify the probe as a collision and the host bisects. This keeps a
fast bootloader reply from masking a slow app node (~1 ms poll latency)
in mixed segments. A swapped servo is rebound by UID: rescan reports
the missing UID, the new node is assigned the expected address, other
nodes are undisturbed.

```mermaid
sequenceDiagram
    participant H as Host
    participant A as Node A (bootloader)
    participant B as Node B (app)
    H->>A: DISC_UNMUTE mode=0 (broadcast)
    H->>B: DISC_UNMUTE mode=0 (broadcast)
    H->>A: DISC_BRANCH [0, 2^64)
    H->>B: DISC_BRANCH [0, 2^64)
    Note over H: A and B reply open-drain together<br/>CRC failure -> collision, bisect
    H->>A: DISC_BRANCH [lo, mid)
    A-->>H: {uid_A, state=bootloader} (open-drain)
    H->>A: ASSIGN_ADDR {uid_A, 0x30, persist=0}
    A-->>H: ASSIGN reply (push-pull)
    H->>A: PING 0x30 at new address
    A-->>H: {uid_A, bootloader, 0x30}
```

---

## Two-tier baud and the revert watchdog

| Tier | Baud | Use |
|---|---|---|
| Discovery/boot | 115200 | Every reset returns here; open-drain-safe with the 2.2 kΩ pull-up |
| Operating | 1 Mbps (2 Mbps opt-in) | Push-pull unicast after discovery |

Baud is session-only and never written to flash. Broadcast `SET_BAUD`
never ACKs (simultaneous ACKs would collide on UP by construction); the
host verifies each node by unicast ping at the new baud. If no valid
envelope arrives within 2 s of a switch, the node reverts to 115200
retaining its address, so a host crash cannot strand a node.

---

## Mailbox session handoff

At jump-to-app the bootloader writes `(session_addr, session_baud)` to
`SoftResetMailbox` — `dynamic_node_id` = address, `bus_type = 5`
(`BUS_TYPE_UART_MULTIBUS`), `reserved[0]` = session baud, all under the
existing CRC32 — and the app adopts it only on magic+CRC validity
(falling back to slot address / 115200). The bootloader clears the
mailbox on POR/BOR/watchdog entry, so recovery always lands
discoverable at 115200. The `BBADDR01` flash slot is written only by
explicit commissioning (`persist=1` / SWD patch flow).

---

## Configuration (Four UART Profiles)

Legacy `down_pin`/`up_pin` names have been removed across `bare-bsp`, `bareBoot`, `barefoc-stm32`, and `bareConfig`. All four UART profiles use standardized `tx_pin`/`rx_pin`/`data_pin`/`de_pin` fields:

```ini
# 1. Point-to-point full-duplex UART
[communication host]
protocol: uart
role: target
bootloader: true
tx_pin: PB6
rx_pin: PB7
bitrate: 250000
```

```ini
# 2. Split two-wire multi-drop (node TX switched RxIdle / OD / PP)
[communication host]
protocol: uart-multibus
role: target
bootloader: true
peripheral: USART1
tx_pin: PB6
rx_pin: PB7
bitrate: 115200
address: 0x40
```

```ini
# 3a. Single-wire half-duplex via STM32 USART_CR3.HDSEL = 1 (RX pin stays free)
[communication host]
protocol: uart-single-wire
role: target
bootloader: true
peripheral: USART1
data_pin: PB6
bitrate: 250000
address: 0x40
```

```ini
# 3b. Single-wire half-duplex via externally tied tx_pin + rx_pin
[communication host]
protocol: uart-single-wire
role: target
bootloader: true
peripheral: USART1
tx_pin: PB6
rx_pin: PB7
bitrate: 250000
address: 0x40
```

```ini
# 4. RS-485 half-duplex (single DE tied to /RE)
[communication host]
protocol: rs485
role: target
bootloader: true
peripheral: USART1
tx_pin: PB6
rx_pin: PB7
de_pin: PA12        # or !PA12 for active-low
bitrate: 115200
address: 0x40
```

> **Single-wire electrical note:** Both `SingleWireHdsel` (`data_pin`) and `SingleWireTied` (`tx_pin` + `rx_pin`) hold the bus floating when idle with internal pull-ups disabled (to protect shared $V_{OL}$ margin). Provide an external $R_p = 2.2\text{ k}\Omega$ pull-up on the host/harness, and use a tri-stating or open-drain adapter rather than a bare push-pull USB-UART dongle.

The STM32H503 split example is `bareBoot/configs/stm32h503-uart-multibus.cfg`; the STM32G431 RS-485 example is `bareBoot/configs/stm32g431-rs485.cfg`.

Host side: `bareboot-client`'s `SerialMultibusBus` provides enveloped
flash sessions on the existing flashing engine, segment scan,
assignment, and baud raise/verify; the `bareboot-engine` flash backend
`serial-multibus` (with `multibus_addr`) drives the same bus from
bareConfig profiles, and bareConfig's app flasher exposes segment scan,
joint binding by UID, and per-node flash. The MCP tools
`bareconfig_multibus_scan` and `bareconfig_flash`
(`backend: serial-multibus`) expose the same operations
programmatically. The plain `--serial` direct mode is unchanged.

---

## UART Multibus pin notes (STM32H503)

- DOWN is the USART RX pin, UP is the USART TX pin (AF7 on USART1;
  example profile: PB7 = DOWN, PB6 = UP). UP is switched by GPIO
  `MODER`/`OTYPER`/`OSPEEDR` (medium slew maximum) with `PUPDR` cleared
  in every mode; TX completion polls TC before returning UP to floating
  input.
- `CR2.SWAP` is never set: cfg `down_pin`/`up_pin` name the physical
  pins, so GPIO mode switching always targets the physical UP pin. If a
  board routes the pins the other way, name the physical pins in cfg
  rather than relying on SWAP (bench verification of the interaction is
  scheduled hardware work).
- Boot baud is fixed at 115200; BRR derives from the 32 MHz reset clock.

## UART Multibus pin notes (STM32G431)

- USART1 on the STM32G4 uses AF7 for TX/RX (PB6/PB7 or PA9/PA10).
  `bareBoot/platforms/stm32g4` selects `uart-multibus` via the board
  `.cfg`; the RS-485 example uses PB6 = TX, PB7 = RX, PA12 = `DE`.
- With `de_pin` set, TX stays in AF push-pull for the whole session and
  direction is owned solely by `DE` (idle level inverted for `!`).
  `USART_ISR.TC` is polled before `DE` is released.
- Without `de_pin`, STM32G4 keeps the split two-wire UP switching
  behavior shared with STM32H503.
- Boot baud is fixed at 115200; BRR derives from the 16 MHz HSI reset
  clock. The RS-485 bootloader image builds in 10,256 B of the 16 KiB
  slot.

## UART Multibus pin notes (PY32F072)

- PA10 = DOWN (USART1 RX), PA9 = UP (USART1 TX), classic USART with no
  SWAP bit — the pin→signal assignment must be verified per board
  before locking a harness.
- UP switching rewrites PA9 `MODER`/`OTYPER`/`OSPEEDR` (medium slew)
  with pull-ups off; the AF1 assignment and RCC clock-enable bits follow
  the STM32F0-class layout and are bench-confirmation items.

## UART Multibus pin notes (CH32V203)

- PA10 = DOWN (USART1 RX), PA9 = UP (USART1 TX), STM32F1-style register
  map (SR/DR/BRR/CR1). RX errors clear with the read-SR-then-DR
  sequence.
- The CH32 GPIO nibble reconfiguration is mandatory: `RxIdle` rewrites
  the PA9 CRH nibble to floating input — an idle push-pull TX would
  fight the shared UP wire. Boot BRR derives from the 144 MHz PCLK2.
- Optional RS-485 `DE`: set `BAREBOOT_DE_PIN` at build time (Klipper
  syntax, e.g. `PA12` or `!PB5`). `build.rs` resolves it into
  `de_pin_generated.rs`; `src/multibus.rs` configures the GPIO output,
  asserts `DE` before TX, and releases it after `USART_STATR.TC`.

## UART Multibus pin notes (RP2040)

- GP1 = DOWN (UART0 RX), GP0 = UP (UART0 TX). The PL011 has no
  open-drain mux, so discovery open-drain uses `PADS_BANK0` GPIO0.OD
  (TX high releases the pad to the host pull-up); `RxIdle` disconnects
  GP0 via funcsel SIO so the idle PL011 cannot drive the shared wire.
- Baud divisors derive from the 125 MHz `clk_peri`; a PIO open-drain TX
  variant is the documented bench-phase alternative if `PADS.OD`
  proves insufficient.
