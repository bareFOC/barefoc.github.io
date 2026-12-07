---
layout: default
title: "RTT"
nav_order: 4
parent: "Communication"
permalink: /communication/rtt/
---

# RTT

SEGGER Real-Time Transfer (RTT) allows bidirectional communication between a host computer and an embedded target over standard J-Link or CMSIS-DAP/SWD debug probes without consuming physical UART pins or hardware timers.

---

## Operating Principle

RTT operates by placing circular ring buffers directly into target microcontroller SRAM:
- The host probe reads and writes these buffers via non-intrusive background memory access (SWD background memory reads) while the CPU is executing full-speed FOC loops.
- Execution overhead is negligible ($\approx 1\text{ microsecond}$ per transmission), preventing debug logging from disrupting critical 25 kHz FOC timing.

---

## `.cfg`-Gated RTT in `bareFOC` Firmware

RTT is compiled in only on request. `bareFOC/build.rs` emits the `comm_rtt` cfg when any `[communication ...]` port in `barefoc.cfg` declares `protocol: rtt` (or when the explicit `rtt` cargo feature is enabled). Pair the cfg declaration with the feature so the `rtt-target`, `barefoc-rtt`, and `panic-rtt-target` crates are linked:

```ini
[communication rtt_debug]
protocol: rtt
```

```bash
BAREFOC_BOARD=examples/miniata/barefoc.cfg \
  cargo run --release --target thumbv8m.main-none-eabihf --features stm32h5,rtt
```

All runner logging goes through the `crate::log` facade: with `comm_rtt`, `rprintln!` forwards to `rtt_target::rprintln!` and the terminal channels are initialized exactly as before (FOC supervisor: 4 KiB up / 128 B down, `NoBlockSkip`; DC-only supervisor: 2 KiB up / 128 B down, `NoBlockTrim`). Without `comm_rtt`, `rprintln!` is a zero-cost no-op whose arguments are discarded unevaluated, the down-channel drain compiles to a dummy `read` returning 0, no RTT ring buffers are allocated in SRAM, and the panic handler falls back to `panic-halt` (STM32H503 keeps its failsafe-recovery panic handler in both configurations).

Measured effect on the shipped examples (release build, flash = `.text + .data`, SRAM = `.bss`):

| Board | With RTT (flash / SRAM) | Without RTT (flash / SRAM) | Savings |
|---|---:|---:|---:|
| FishyServo (STM32H503) | 89,896 B / 14,408 B | 84,296 B / 12,136 B | −5,600 B flash, −2,272 B SRAM |
| Miniata (STM32H503) | 54,380 B / 8,608 B | 45,636 B / 4,280 B | −8,744 B flash, −4,328 B SRAM |
| MicroSpora (STM32G431) | 32,856 B / 5,128 B | 29,496 B / 816 B | −3,360 B flash, −4,312 B SRAM |

The shipped `examples/*/barefoc.cfg` files declare no `protocol: rtt` port, so production builds link no RTT code. Add the `rtt_debug` port above (in a copy of the cfg) for a debug build.

---

## Rust Integration Example

In custom firmware, `barefoc-rtt` wraps RTT channels in the standard `embedded_io::Read` and `embedded_io::Write` traits.

**barefoc.cfg:**

```ini
[board]
name: microspora-stm32g4
mcu: stm32g431cbu6

[communication rtt_debug]
protocol: rtt
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_rtt::RttStream;
use barefoc_commander::Commander;

// Connect to RTT Up Channel 0 (Target to Host) and Down Channel 0 (Host to Target)
let mut stream = RttStream::new();

// Pass directly into Commander or logging utilities
commander.process(&mut stream);
```
