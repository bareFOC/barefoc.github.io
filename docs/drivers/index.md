---
layout: default
title: "Drivers & Inverters"
parent: "Supported Hardware"
nav_order: 2
has_children: true
permalink: /drivers/
---

# Drivers & Inverters

Power inverters convert low-voltage microcontroller logic signals into high-current switching waveforms capable of driving motor windings. BareFOC supports multiple gate drive architectures.

---

## Driver Documentation Sections

1. [**Driver Traits**](/drivers/driver_traits/):
   The abstraction layer: `FOCDriver`, `BLDCDriver`, `StepperDriver`, `DCDriver`, PWM frequency configuration, voltage limits, and enable/fault management.

2. [**BLDC Drivers**](/drivers/bldc_drivers/):
   Independent 3-PWM drivers (`BLDCDriver3PWM`) and complementary 6-PWM drivers (`BLDCDriver6PWM`) with hardware dead-time and break inputs.

3. [**Stepper Drivers**](/drivers/stepper_drivers/):
   2-phase bipolar stepper drivers: 4-PWM dual H-bridge (`StepperDriver4PWM`) and 2-PWM + direction (`StepperDriver2PWM`).

4. [**DC Drivers**](/drivers/dc_drivers/):
   Brushed DC H-bridge drivers (`DCDriver1PWM` Phase/DIR, `DCDriver2PWM` complementary half-bridges) and DRV8411A `IPROPI` current-mirror integration.

5. [**Smart Drivers**](/drivers/smart_gate_drivers/):
   Hardware-managed smart gate drivers from Texas Instruments: DRV8316 (integrated FETs), DRV8311 (24-bit/32-bit SPI/tSPI, PWMG), DRV8323/DRV8353, and DRV8411A.

---

## Configuring Gate Drivers in `barefoc.cfg`

Declare `[gate_driver]` (or named `[gate_driver motor0]` sections for multi-axis boards). `bare-bsp` automatically solves a common PWM timer for your pins and derives safe boot states for `[board] initial_pins`:

```ini
[gate_driver]
type: drv8311         # drv8311 | drv8316 | drv8411a | generic_3pwm | generic_6pwm
topology: half_bridge # half_bridge | h_bridge
pwm_pin: PB5, PA9, PA8
en_pin: PB1, PB0, PA7
sleep_pin: PB15
fault_pin: ^!PB12     # Pull-up (^), active-low (!)
```

For 6-PWM smart gate drivers with SPI configuration (such as `drv8316`):

```ini
[gate_driver]
type: drv8316
topology: half_bridge
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
cs_pin: !PC4
spi_bus: SPI3
spi_sck_pin: PB3
spi_mosi_pin: PB5
spi_miso_pin: PB4
```
