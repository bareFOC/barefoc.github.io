---
layout: default
title: "Quick Config"
parent: "Getting Started"
nav_order: 1
has_children: true
permalink: /getting_started/simple_cfg/
---

# Quick Config

Declarative `barefoc.cfg` quickstart: bring up and tune any supported or custom motor controller board without writing Rust firmware code. You describe your MCU, pins, gate driver, and sensors in a Klipper-style `barefoc.cfg` file, and `bareFOC/build.rs` + `bareConfig` synthesize `memory.x`, `$OUT_DIR/bsp_generated.rs`, and PWM timer assignments automatically.

```mermaid
flowchart LR
    Cfg["barefoc.cfg (Board / Pins / Limits)"] --> Build["bareFOC/build.rs + bare-bsp"]
    Build --> Mem["memory.x (Flash / RAM)"]
    Build --> Gen["bsp_generated.rs (Timers / DMA / Pins)"]
    Mem & Gen --> Bin["Compiled Firmware Binary"]
    Bin -->|"UART / I2C / I3C / CAN"| Tune["bareConfig Live Tuning"]
```

---

## 1. Create or Pick a `barefoc.cfg`

Start from one of the built-in examples (`bareFOC/examples/microspora/barefoc.cfg`, `fishyservo/barefoc.cfg`, or `miniata/barefoc.cfg`) or create your own `barefoc.cfg`:

```ini
[board]
name: my-actuator
description: Custom STM32G4 BLDC Driver
mcu: stm32g431cbu6
universal_led: PC6

[communication host_bus]
protocol: fdcan
tx_pin: PB9
rx_pin: PB8
bitrate: 1000000
# peripheral omitted: resolved to FDCANx; set `peripheral: FDCAN1` to override

[safety]
max_voltage: 24.0
max_current: 8.0
max_velocity_rad: 100.0

[defaults]
velocity_limit: 50.0

[motor_driver]
type: drv8316
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
cs_pin: !PC4
spi_bus: SPI3

[sensor motor]
type: mt6701
bus: SPI1
cs_pin: !PA4
```

See the [Config Reference](/config_reference/) for every section and Klipper pin modifier (`!`, `^`, `~`).

### Async sensor bus and fault input (optional)

A sensor bus can opt into the DMA/async runner path with three optional keys on its `[communication <bus>]` block:

```ini
[communication sensor_bus]
protocol: i2c
role: master
scl_pin: PB6
sda_pin: PB7
tx_dma: GPDMA1_CH0   # optional TX DMA channel
rx_dma: GPDMA1_CH1   # optional RX DMA channel
irq: I2C1_EV         # opt in to the generated interrupt binding
```

When `tx_dma`/`rx_dma`/`irq` are absent the blocking sensor path is generated exactly as before. The runner then awaits sensor samples under `embassy_time::with_timeout`, holds the last valid angle on a hung bus, and calls `recover_bus()` after repeated failures.

A `fault_pin` on a `[motor_driver]` block is handed off from the gate-driver slot to an EXTI-owned async input on STM32; the fault task waits for the active edge, publishes a driver-fault flag and clears the motor enable requests. On RP2350/nRF the pin is a plain GPIO (no EXTI) and no task is spawned.

---

## 1b. Memory Layout: One Derivation for Bootloader and Application

`bare-bsp` derives the complete flash/RAM layout from `board.mcu` (built-in per-MCU default table: flash/RAM origins and sizes, erase page size, bootloader slot, NVM reserve) with `[memory]` overrides on top, and validates it at parse time: bootloader, application, and NVM regions must be page-aligned, strictly non-overlapping, and contained in flash.

The derivation follows the universal BareBoot partition contract shared with the bootloader (single source of truth: the `bareboot-partition` crate on the bootloader side, mirrored by `bare-bsp` on the application side and cross-checked by host tests):

```text
Flash:  [ bootloader ][ commit journal (1 sector) ][ application ][ NVM reserve ]
SRAM:   [ ........ application / stack ........ ][ guard 16 B ][ mailbox 32 B ]
                                          guard = RAM_END-48, mailbox = RAM_END-32
```

For STM32H503 (128 KiB flash, 8 KiB sectors) this gives the golden layout: bootloader `0x0800_0000` (16 KiB), commit journal `0x0800_4000`, application `0x0800_6000` + 90,112 B, NVM reserve `0x0801_C000`. The same values are emitted both as `$OUT_DIR/memory.x` (linker derives `FLASH` from the application slot and reserves the top 48 B of RAM below the guard/mailbox when a bootloader is present) and as constants in `bsp_generated.rs` (`BOOTLOADER_ORIGIN`/`BOOTLOADER_SIZE`, `COMMIT_ORIGIN`/`COMMIT_LENGTH`, `APP_ORIGIN`/`APP_LENGTH`, `NVM_ORIGIN`/`NVM_LENGTH`, plus `GUARD_ADDR`/`MAILBOX_ADDR`/`RAM_END`). BareBoot targets generate their side of the layout through `bareboot-partition`; the two derivations are constrained to agree, so an application can never silently overlap the bootloader, the commit journal, or NVM storage.

On RP2040/RP2350 the commit journal is the last sector inside the 32 KiB bootloader area instead of a separate sector after it (application at `0x1000_8000` either way).

---

## 2. Build & Flash

Run from `bareFOC/` with `BAREFOC_BOARD` pointing to your `.cfg` file:

```bash
# MicroSpora (STM32G431, FDCAN)
BAREFOC_BOARD=examples/microspora/barefoc.cfg \
  cargo run --release --target thumbv7em-none-eabihf --features stm32g4

# Miniata (STM32H503, DRV8311H)
BAREFOC_BOARD=examples/miniata/barefoc.cfg \
  cargo run --release --target thumbv8m.main-none-eabihf --features stm32h5
```

RTT debug logging is opt-in: add a `[communication rtt_debug]` port with `protocol: rtt` to the cfg and pass `--features rtt` as well (e.g. `--features stm32h5,rtt`). Without it, runners compile RTT initialization and logging out entirely — see [RTT](/communication/rtt/).

---

## 3. Tune Live Without Recompiling

Once flashed, open **bareConfig** (Desktop or WebAssembly) to connect over UART, I2C, I3C, or CAN, tune PID gains and limits live, persist to non-volatile flash, or export updated settings back to `barefoc.cfg`.

---

## Next Steps

[Step 1: Config Reference](/config_reference/){: .btn .btn-step }
[Step 2: BareBoot Flashing](/getting_started/bareboot/){: .btn .btn-step }
[Step 3: bareConfig Workbench](/tools/bareconfig/){: .btn .btn-step }
