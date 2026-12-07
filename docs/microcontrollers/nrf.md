---
layout: default
title: "Nordic nRF"
nav_order: 6
parent: "Microcontrollers"
permalink: /microcontrollers/nrf/
---

# Nordic nRF

`barefoc-nrf` provides `no_std` Nordic Semiconductor nRF52840 (ARM Cortex-M4F @ 64 MHz, single-precision FPU, `thumbv7em-none-eabihf`) hardware abstraction bridges for BareFOC, including 1 MiB internal flash, 256 KiB SRAM, four EasyDMA `PWM` instances, a 12-bit `SAADC`, `TWIM` I2C masters, `UARTE`, and a USB 2.0 full-speed device peripheral.

Status: code-complete and host/cross-compilation verified. On-hardware verification is pending; no nRF hardware was attached to the development environment when this support was added.

---

## Capabilities

- **Monotonic Clock (`NrfClock`)**: `embassy_time::Instant` on target (RTC1 time driver installed by `embassy_nrf::init`), deterministic counter fallback on host.
- **Center-Aligned PWM (`NrfBldcDriver3Pwm`, `NrfDcDriver`, `NrfHwBldcDriver3Pwm`)**: EasyDMA `PWM` in `UpAndDown` mode at a 16 MHz base clock (`PRESCALER = DIV_1`). For a carrier frequency $f_\text{PWM}$, the counter top is $\text{COUNTERTOP} = \dfrac{16\,\text{MHz}}{2 \cdot f_\text{PWM}}$ — e.g. $320$ counts at 25 kHz, $400$ counts at 20 kHz. The peripheral has no hardware dead-time insertion or break input, so these drivers target smart gate drivers that enforce dead-time internally (DRV8311 3x-PWM, DRV8316, DRV8411A H-bridge).
- **12-bit SAADC (`NrfAdcPin`, `NrfSaadcAdcPin`)**: internal 0.6 V reference with `GAIN1_6` gives 3.6 V full scale; `VDD/4` with `GAIN1_4` gives ratiometric full scale for `Vbus` sensing. Phase-aligned sampling can be triggered from the `PWM` period-end event via PPI.
- **TWIM Bus Control (`NrfTwimBusControl`)**: runtime frequency selection over the silicon presets 100 kHz / 250 kHz / 400 kHz. Requests above the nRF52840 TWIM ceiling of 400 kHz are rejected rather than clamped. Bus recovery pulses SCL up to nine times with a STOP condition when SDA is stuck low.
- **NVMC Config Storage (`NrfConfigStorage`)**: `ConfigStorage` + `BlobStorage` over the top two 4 KiB NVMC pages (`0x000F_E000..0x0010_0000`), with a CRC32-protected record format identical to the RP2 backend. `InMemoryNrfFlash` provides the host-testable backend.
- **Hardware UID (`NrfUid`)**: 64-bit `FICR->DEVICEID` value, zero-padded to the canonical 12-byte form.
- **BareBoot Handoff (`enter_bareboot`)**: writes the `GPREGRET` magic `0xB0` (retained across `SCB::sys_reset()`), the universal SRAM mailbox token, and the legacy top-of-SRAM cookie, then resets into the bootloader.
- **BareBoot Targets (`bareBoot/targets/nrf52840-usb`, `bareBoot/targets/nrf52840-uart`)**: see the memory map below. USB CDC-ACM uses `embassy-usb` behind the synchronous `UsbCdcTransport` bridge; UART uses UARTE0 at 250000 baud behind `StreamTransport`.

---

## Memory Map

The universal partition contract (`bareboot-partition`) applies:

| Region | Address range | Size |
|---|---|---:|
| Bootloader | `0x0000_0000 .. 0x0000_8000` | 32 KiB |
| Commit journal | `0x0000_8000 .. 0x0000_9000` | 4 KiB |
| Application | `0x0000_9000 .. 0x000F_E000` | 984 KiB |
| NVM reserve | `0x000F_E000 .. 0x0010_0000` | 8 KiB |

SRAM reservations sit at the top of the 256 KiB SRAM: boot-loop guard at `RAM_END - 48` (`0x2003_FFD0`), soft-reset mailbox at `RAM_END - 32` (`0x2003_FFE0`), and the legacy cookie slot at `RAM_END - 8` (`0x2003_FFF8`).

Measured bootloader images: USB CDC 21,048 B and UART 11,708 B (text + data), both inside the 32 KiB slot.

```mermaid
flowchart LR
    subgraph Flash["Internal Flash (1 MiB, 4 KiB NVMC pages)"]
        BL["BareBoot<br/>32 KiB @ 0x0"]
        CJ["Commit journal<br/>4 KiB @ 0x8000"]
        APP["Application<br/>0x9000 .. 0xFE000"]
        NVM["NVM reserve<br/>8 KiB @ 0xFE000"]
        BL --> CJ --> APP --> NVM
    end
    APP -->|enter_bareboot: GPREGRET 0xB0 + mailbox| BL
```

---

## `barefoc.cfg` Reference

```ini
[board]
name: nrf52840-actuator
mcu: nrf52840
family: nrf52
system_clock_hz: 64000000

[memory]
flash_origin: 0x00000000
flash_size: 1048576
ram_origin: 0x20000000
ram_size: 262144
bootloader_size: 32768
nvm_size: 8192
page_size: 4096

[motor_driver]
type: drv8311
topology: half_bridge
pwm_frequency_hz: 25000
pwm_pin: P0.14, P0.15, P0.16
sleep_pin: !P0.17
fault_pin: ^!P0.18

[sensor s0]
type: tmag5273
bus: sensor_bus
motor: 0
```

Nordic pin identifiers use the `P<port>.<pin>` form: `P0.00`..`P0.31` on port 0 and `P1.00`..`P1.15` on port 1, with the usual `!` (active-low), `^` (pull-up) and `~` (pull-down) modifiers. EasyDMA peripherals (`PWM`, `TWIM`, `UARTE`, `SPIM`) route any GPIO through `PSEL`, so bus instances are deterministic defaults (`TWIM0`, `UARTE0`, `SPIM0`) that boards can override with an explicit `peripheral:` key.

A complete reference board definition is provided at `bareFOC/examples/nrf52840/barefoc.cfg`.
