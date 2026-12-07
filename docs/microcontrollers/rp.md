---
layout: default
title: "RP2040 / RP2350"
nav_order: 4
parent: "Microcontrollers"
permalink: /microcontrollers/rp/
---

# RP2040 / RP2350

`barefoc-rp` provides `no_std` Raspberry Pi RP2040 (Cortex-M0+) and RP2350 (Cortex-M33) hardware abstraction bridges for BareFOC, built on `embassy-rp` and `bare-bsp`.

---

## Capabilities

- **Slice-Based 3-PWM & Dead-Time 6-PWM (`RpBldcDriver3Pwm`, `RpBldcDriver6Pwm`)**: Maps `GP<N>` pins to hardware PWM slices (8 slices on RP2040, 12 slices on RP2350) with symmetric dead-time compare offsets for complementary A/B pairs.
- **Monotonic Clock (`RpClock`)**: Uses `embassy_time::Instant` on target with a deterministic host counter fallback for unit tests.
- **12-bit ADC (`RpAdcPin`)**: Wraps `AdcPin` for bus voltage and phase current acquisition.
- **Quadrature / PIO Encoder (`RpEncoder`)**: Implements `Sensor<C>` over PIO quadrature counts.
- **4 KiB Flash NVM (`RpConfigStorage`)**: Implements `ConfigStorage` over XIP flash (`0x1000_0000` base) with 4 KiB sector erase and CRC32 validation.
- **Hardware Unique ID (`Rp2350Uid`, `Rp2040Uid`)**: Reads 64-bit OTP UID (`0x4013_0000`) on RP2350 and QSPI Flash RUID (`0x4B`) on RP2040.
- **BareBoot Handoff (`RpBootTarget`, `enter_bareboot`)**: Writes `REQUEST_BOOTLOADER` to the SRAM mailbox and triggers `SCB::AIRCR` `SYSRESETREQ`.
- **No-FPU Optimization**: RP2040 targets automatically enable `barefoc-core/fast-trig-lut` (65-entry quarter-wave LUT with linear interpolation).

---

## `barefoc.cfg` Reference

```ini
[board]
name: rp2350-actuator
mcu: rp2350a             # rp2040 | rp2350a

[communication host_bus]
protocol: uart
bootloader: true
tx_pin: GP0
rx_pin: GP1
bitrate: 250000
# peripheral omitted: resolved to UART0 on rp2350 from GP0/GP1; set `peripheral: UART0` to override

[motor_driver]
type: generic_3pwm
pwm_pin: GP2, GP4, GP6
en_pin: GP8
```

---

## UART Multibus pin notes (RP2040)

The `--features uart-multibus` BareBoot profile assigns GP1 = DOWN
(UART0 RX) and GP0 = UP (UART0 TX). The PL011 has no open-drain mux, so
discovery open-drain uses `PADS_BANK0` GPIO0.OD and idle disconnects GP0
via funcsel SIO. See
[UART Multibus Transport](/communication/uart_multibus/#uart-multibus-pin-notes-rp2040).
(The RP2350 bootloader port is pending.)
