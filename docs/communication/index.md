---
layout: default
title: "Communication"
parent: "Cores & Protocol"
nav_order: 1
has_children: true
permalink: /communication/
---

# Communication

The `barefoc-comms` workspace provides `#![no_std]` serial command parsing, memory-mapped bus tables, and binary RPC protocols for live motor tuning and telemetry.

```mermaid
flowchart TD
    subgraph Host ["Host Interfaces & Tools"]
        CLI["Serial Terminal / CLI<br/>(PuTTY / Minicom)"]
        GUI["ODrive Web GUI<br/>(gui.odriverobotics.com)"]
        Master["Robot Controller / Master MCU<br/>(I2C / SPI Master)"]
        Probe["SWD Debug Probe<br/>(J-Link / ST-Link / RTT Viewer)"]
    end

    subgraph Transport ["barefoc-comms Transport Modules"]
        CMD["barefoc-commander<br/>(ASCII Command Parser)"]
        FIB["barefoc-fibre<br/>(Packetized RPC Engine)"]
        MBUS["barefoc-multibus<br/>(Register Control Table)"]
        RTT["barefoc-rtt<br/>(Zero-Overhead SWD Stream)"]
        PT["barefoc-passthrough<br/>(FC bus bridge over CDC)"]
    end

    subgraph FOC ["Core Motor State"]
        Motor["barefoc::motor::BLDCMotor<br/>PID Gains • Limits • Targets • Telemetry"]
    end

    CLI --> CMD --> Motor
    GUI --> FIB --> Motor
    Master --> MBUS --> Motor
    Probe --> RTT --> Motor
    Master --> PT --> Motor
```

---

## Communication Protocol Matrix

| Protocol | Crate | Transport Layer | Data Format | Overhead | Typical Use Case |
|---|---|---|---|---|---|
| **Commander** | `barefoc-commander` | UART / USB-CDC / RTT | Human-readable ASCII (`M1 10.0\n`) | Low | Quick interactive shell tuning, debugging |
| **Fibre RPC** | `barefoc-fibre` | USB / UART / TCP WebSocket | Binary typed RPC with JSON schema | Ultra-low | High-speed ODrive GUI live graphing, parameter trees |
| **Multibus** | `barefoc-multibus` | I2C / SPI / I3C | Memory-mapped register table (16-bit registers) | Minimum | Deterministic multi-axis servo bus control |
| **CAN Bus** | `barefoc::communication::can` | CAN 2.0A/B / CAN-FD | 8-byte deterministic binary frames | Ultra-low | High-rate real-time motion control in multi-node robotics |
| **SEGGER RTT** | `barefoc-rtt` | SWD / JTAG debug probe | Ring-buffer memory bridge | Near zero (< 1 µs) | Real-time debugging without consuming UART pins |
| **Copper Bridge** | `cu-barefoc` | Serial / I2C / CAN-FD frames | Fixed-capacity reflectable joint messages | One sync frame per cycle | Copper task graphs controlling BareFOC actuator networks |
| **Bus Passthrough** | `barefoc-passthrough` | USB CDC / USART CDC | Versioned 10-byte header + CRC-16 | 10 bytes + CRC | Reaching actuator buses through an FC's existing PC link |
| **UART Multibus** | `bareboot-framing` / `bareboot-client` | Split two-wire UART (DOWN/UP) | Addressed envelope (≤512 B) + RDM-style discovery | 8 bytes + CRC | Multi-node servo segments: discovery, addressing, per-node flashing |

1. [**Commander Protocol**](/communication/commander/):
   The ASCII command-line parser implementing the SimpleFOC `commands.h` grammar and Dynamixel-grade smart servo commands.

2. [**Fibre RPC & ODrive GUI**](/communication/fibre_gui/):
   Binary packetized RPC engine natively compatible with the official [ODrive Web GUI](https://gui.odriverobotics.com) and `odrivetool` for real-time oscilloscope plotting and interactive slider tuning.

3. [**Multibus Register Protocol**](/communication/multibus/):
   Descriptor-driven control table framework for address-based multi-drop buses (I2C, SPI, I3C), including the 512-byte universal smart servo profile.

4. [**CAN Bus Protocol**](/communication/can/):
   Standardized 8-byte CAN frame layouts for setpoints, telemetry feedback, and bootloader hand-off.

5. [**SEGGER RTT Transport**](/communication/rtt/):
   Zero-overhead bidirectional byte-stream transport over SWD debug probes implementing `embedded-io`.

6. [**Copper Bridge**](/communication/copper_bridge/):
   `CuBridge` connecting Copper task graphs to BareFOC actuator networks with atomic synchronous dispatch, cached telemetry and fail-safe disarm.

7. [**Bus Passthrough**](/communication/bus_passthrough/):
   Safety-gated transport-to-transport bridge that lets the standard master SDK reach downstream I2C/UART nodes through the flight controller's USB or USART link.

8. [**UART Multibus Transport**](/communication/uart_multibus/):
   Addressed envelope protocol over a split two-wire UART for multi-drop segments — binary-tree discovery, guarded dual-mode (raw/envelope) reception, and tiered baud with revert watchdog.

---

## Configuring Host & Peripheral Buses in `barefoc.cfg`

Declare `[communication <name>]` sections for host links and internal sensor/driver buses. `<name>` is a free-form, semantic identifier (for example `host_bus`, `sensor_bus`, `enc_bus`, `debug_uart`); **nothing is inferred from the section name**, and peripheral-named headers such as `[communication uart1]`, `[communication i2c1]`, `[communication i3c2]`, `[communication fdcan1]`, or `[communication spi1]` are not special-cased.

**`protocol` is mandatory** on every `[communication <name>]` block: `i2c` | `i3c` | `uart` | `uart-multibus` | `uart-single-wire` | `rs485` | `spi` | `can` | `fdcan` | `usb` | `rtt`. A missing `protocol` is a validation error; `protocol` is never inferred from `<name>`. `bitrate` is required for async `uart`, `uart-multibus`, `uart-single-wire`, `rs485`, `can`, and `fdcan` (default `250_000` baud). `role` is `target` (default), `master`, or `both`. `[sensor <name>]` `bus:` and `[motor_driver]` references resolve against the user-defined `<name>` key (or a real hardware peripheral); `bus` is strictly validated.

The hardware peripheral instance is **resolved automatically** from `(board.mcu, protocol, pins)` by a pin-AF set-intersection solver (`peripheral` need not be written). `i2c`/`i3c` use `scl_pin`+`sda_pin`; `uart` and `uart-multibus` use `tx_pin`+`rx_pin`; `uart-single-wire` uses either `data_pin` alone (`USART_CR3.HDSEL = 1`) or externally tied `tx_pin`+`rx_pin`; `rs485` uses `tx_pin`+`rx_pin`+`de_pin`; `spi` uses `sck_pin`+`miso_pin`+`mosi_pin`; `can`/`fdcan` use `tx_pin`+`rx_pin`. Optional `peripheral: <INST>` overrides when pins are multiplexed or ambiguous. Unknown pins (no match) and ambiguous pins (>1 candidate) are validation errors directing you to set `peripheral:`. See [Config Reference](/config_reference/#communication-buses-communication-name).

Marking `bootloader: true` designates the port for BareBoot hand-off and auto-infers `[bootloader] enabled = true`. `bare-bsp` emits `CommIrqs` interrupt bindings **dynamically** for whichever peripheral resolves (e.g. `I2C2`, `I3C2`, `USART2`, `FDCAN1`), not a hardcoded `FDCAN1`/`I2C1`/`USART1` list.

```ini
[communication host_bus]
protocol: uart
bootloader: true
tx_pin: PB6
rx_pin: PB7
bitrate: 250000
# peripheral omitted: resolved from (mcu, protocol, tx_pin, rx_pin)

[communication host_can]
protocol: fdcan
tx_pin: PB9
rx_pin: PB8
can_enable_pin: PC13
bitrate: 1000000
# peripheral omitted: resolved to FDCANx; set `peripheral: FDCAN1` to override
```
