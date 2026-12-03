---
layout: default
title: "Config Reference"
nav_order: 1
parent: "Getting Started"
grand_parent: "BareBoot"
permalink: /bareboot/config_reference/
description: "Unified Klipper-style `.cfg` configuration reference shared by bareboot.cfg and barefoc.cfg"
---

# Config Reference

BareBoot and BareFOC share a single unified Klipper-style `.cfg` schema (`[board]`, `[memory]`, `[communication]`, `[bootloader]`) parsed identically by `bareConfig` and `bareboot-engine`:

[Back to Getting Started](/bareboot/getting_started/){: .btn .btn-step }
[Step 2: Handsfree Entry](/bareboot/handsfree/){: .btn .btn-step }

- **Standalone `bareboot.cfg` (`configs/bareboot-*.cfg`)**: Contains `[board]`, `[memory]`, `[communication]`, and `[bootloader]`.
- **Unified `barefoc.cfg`**: Contains the exact same four sections plus motor/driver/sensor sections. `bareConfig` and `bareboot-engine` automatically derive safe startup pins from `[motor_driver]` (`sleep_pin`, `en_pin`, `pwm_pin`, `high_pwm_pin`, `low_pwm_pin`, `cs_pin`) and merge/override with explicit `[board] initial_pins`.

---

## `[board]`

Defines the silicon target and core clock.

```ini
[board]
name = "stm32h503-generic"
#   Optional human-readable board identifier.
mcu = "stm32h503kb"
#   Specific MCU part number (e.g., "stm32h503kbu6", "ch32v203c8t6", "stm32f103c8").
family = "stm32h5"
#   Target MCU family ("stm32h5", "stm32g4", "stm32f1", "ch32v203").
system_clock_hz = 64000000
#   Bootloader core clock frequency in Hz. Default: 64000000.
```

---

## `[memory]` *(optional — auto-derived)*

Flash and SRAM partition boundaries shared identically with `barefoc.cfg`:

```ini
[memory]
flash_origin = 0x08000000
#   Base flash address.
flash_size = 131072
#   Total internal flash size in bytes.
ram_origin = 0x20000000
#   Base SRAM address.
ram_size = 32768
#   Total SRAM size in bytes.
bootloader_origin = 0x08000000
#   Bootloader slot start address.
bootloader_size = 16384
#   Reserved bootloader slot size in bytes (e.g., 16384 = 16 KiB).
app_origin = 0x08004000
#   Application slot start address.
app_size = 90112
#   Application slot size in bytes (before CommitStore / NVM).
nvm_origin = 0x0801C000
#   Start of persistent NVM storage sectors.
nvm_size = 16384
#   Persistent NVM size in bytes.
page_size = 8192
#   Flash erase page/sector size in bytes.
```

---

## `[communication.<name>]`

Configures semantic bootloader transport ports, bus pins, bitrate, and target address. Any port with `bootloader = true` (valid only for `role = "target"` or `"both"`) is active in BareBoot. When 2 or more distinct-pin ports have `bootloader = true`, `bareboot-engine` automatically enables `MultiTransportArbiter`:

```ini
[communication.host]
protocol = "i3c"
#   Transport protocol ("i3c", "i2c", "can", "uart", "usb", "rtt").
#   On the pure-Rust STM32H503 BareBoot target, `i2c` emits `host_i2c` and
#   `i3c` emits `host_i3c` at compile time (build.rs), selecting the native
#   I2C target transport or the ENTDAA/SETDASA I3C transport respectively.
role = "target"
#   Must be "target" or "both" when bootloader = true.
bootloader = true
#   Enable bootloader listener on this port.
peripheral = "I3C2"
#   Optional MCU peripheral disambiguator. Supported I2C instances: I2C1
#   (PB6/PB7 AF4) and I2C2 (PB3/PB4 AF8); I3C instances: I3C1/I3C2 (AF3).
tx_scl_pin = "PB3"
rx_sda_pin = "PB4"
bitrate = 1000000
#   Required for async "uart" / "can"; optional host hint for "i3c" / "i2c".
address = 0x40
#   7-bit I2C/I3C target address (or proposed ENTDAA address). Optional.
#   For `protocol = "i2c"` this is the native static address (0x08..=0x77)
#   held in the BBADDR01 flash slot and patchable with `flash_bareboot_swd.py --addr`.
```

For a native I2C host port, a minimal `bareboot.cfg` is:

```ini
[communication host]
protocol: i2c
peripheral: I2C2
role: target
bootloader: true
scl_pin: PB3
sda_pin: PB4
address: 0x20
```

`peripheral` is auto-resolved from `(mcu, protocol, pins)` when omitted; on `PB3`/`PB4`, `protocol: i2c` resolves to `I2C2` (AF8) and `protocol: i3c` resolves to `I3C2` (AF3). An explicit `peripheral:` override skips pin solving. The configured `address` is compiled into the `BBADDR01` static-address slot; `flash_bareboot_swd.py --addr 0x21` patches that slot in the same `.bin` for a second board without recompilation. See [I2C Target](/bareboot/protocols/i2c/).

---

## `[bootloader]`

Configures boot window, NVM preservation, and soft-reset mailbox (safe startup pins are configured in `[board] initial_pins` and auto-derived from `[motor_driver]`):

```ini
[bootloader]
enabled: true
#   Whether the application links behind a BareBoot 16 KiB slot (app_origin = 0x08004000).
#   Auto-inferred true if any [communication] sets bootloader: true.
boot_window_ms: 250
#   Startup wait window before auto-booting the application (ms). Default: 250.
preserve_nvm: true
#   Whether flashing preserves the application NVM sectors. Default: true.
mailbox_address: 0x20007FF8
#   SRAM address of the soft-reset mailbox. Auto-inferred as ram_origin + ram_size - 8 if omitted.
mailbox_magic: 0x5984E3FA6CA1589B
#   64-bit magic signature requesting bootloader entry. Optional.
```

Status indicator LEDs and safe boot pin states are declared under `[board]`:

```ini
[board]
universal_led: !PA1
#   Optional general board/bootloader/fault indicator (!<PIN> active-low, <PIN> active-high).
power_led: PC13
#   Optional power indicator (solid ON while BareBoot is running).
comm_led: !PA0
#   Optional host communication indicator (~50 ms pulse on valid BareBoot protocol frames).
initial_pins: !PA9, PB1, ^PB12
#   Klipper-style pin states applied immediately at bootloader & app startup:
#     PA9   -> output high
#     !PA9  -> output low (e.g., keep gate driver nSLEEP / enable inactive)
#     ^PB12 -> input with pull-up
#     ~PB1  -> input with pull-down
#   When [motor_driver] is present, safe pin states are auto-derived and merged
#   with [board] initial_pins (explicit entries override derived polarity).
```

### Status LED Blink Patterns

When `[board].universal_led` is configured, `bareboot-core` drives deterministic single-LED patterns in priority order:

| Priority | State | Condition | Pattern (`ms % 1000`) |
| --- | --- | --- | --- |
| 1 | `Flashing` | Active `RX_BLOCK` / `RX_EOF` / `COMPLETE` (`flash_activity_ms > 0`) | 10 Hz fast blink (50 ms on / 50 ms off) |
| 2 | `BootLoopError` | Boot-loop trap (`>= 3` fault resets) or flash write/commit error | Triple-blink (`0..80`, `160..240`, `320..400` ms) |
| 3 | `BlankApp` | No valid application vector or CRC32 in flash | Double-blink (`0..100`, `200..300` ms) |
| 4 | `BootWindow` | Waiting for host activity before jumping to app | Solid ON |
| 5 | `Parked` | Valid app present, parked in bootloader via mailbox or bus activity | 1 Hz heartbeat (500 ms on / 500 ms off) |
