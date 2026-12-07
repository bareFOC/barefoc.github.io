---
layout: default
title: "STM32"
nav_order: 1
parent: "Microcontrollers"
permalink: /microcontrollers/stm32/
---

# STM32

`barefoc-stm32` bridges the `embassy-stm32` HAL to BareFOC traits across STM32F4, STM32G4, and STM32H5 microcontrollers.

```mermaid
flowchart TD
    subgraph Core ["ARM Cortex-M Core"]
        CPU["Cortex-M33 / M4<br/>FPU + DSP Instructions"]
        DWT["DWT Cycle Counter<br/>(Sub-µs DwtClock)"]
        CORDIC["STM32G4 CORDIC Coprocessor<br/>(4-cycle Sin / Cos)"]
    end

    subgraph Timers ["Advanced & General Purpose Timers"]
        TIM1["Advanced Timer (TIM1 / TIM8)<br/>Complementary 6-PWM + Dead-Time"]
        TIM2["Encoder Timer (TIM2 / TIM3 / TIM4)<br/>Hardware QEI Encoder Counter"]
    end

    subgraph Analog ["Analog Front-End"]
        OPAMP["Internal OPAMPs (PGA 1x - 64x)"]
        ADC["Fast 12-bit ADC (Dual/Triple)<br/>Triggered on PWM Center"]
    end

    CPU --> TIM1
    TIM2 --> CPU
    DWT --> CPU
    CORDIC <--> CPU
    OPAMP --> ADC
    TIM1 -.->|"TRGO Trigger"| ADC
```

---

## STM32 Motor Control Timer Allocation

| Peripheral | Typical Hardware Use | Channels / Features |
|---|---|---|
| **`TIM1` / `TIM8`** | 3-Phase Complementary Inverter | `CH1/CH1N`, `CH2/CH2N`, `CH3/CH3N` center-aligned + Dead-Time + Break Input (`BKIN`) |
| **`TIM2` / `TIM5`** | 32-bit Quadrature Encoder | `CH1/CH2` in SMS Encoder Mode 3, 32-bit overflow accumulator |
| **`TIM3` / `TIM4`** | 16-bit Quadrature Encoder | `CH1/CH2` in SMS Encoder Mode 3, 16-bit counter |
| **`ADC1` / `ADC2`** | Synchronized Phase Current Sampling | Injected group triggered on `TIM1_TRGO` at PWM counter peak |
| **`DWT_CYCCNT`** | High-Precision Monotonic Clock | Single-cycle resolution timestamps up to 170 MHz / 250 MHz |

Leverages Advanced Control Timers (`TIM1`, `TIM8`):
- Generates 3 complementary PWM pairs (`CH1/CH1N`, `CH2/CH2N`, `CH3/CH3N`).
- Center-aligned (up-down) counting mode.
- Configurable hardware dead-time register insertion (`DTG`).
- Hardware Break Input (`BKIN`) pin support for instantaneous hardware over-current fault shutdown.

---

## 2. Hardware Quadrature Decoder (`Stm32Encoder`)

Bridges general-purpose timers (`TIM2`, `TIM3`, `TIM4`, `TIM5`) configured in SMS (Slave Mode Selection) Encoder Mode 3:
- Counts both Channel A and Channel B transitions with hardware digital input filters.
- Eliminates CPU interrupt overhead at high rotational speeds.

---

## 3. STM32G4 Hardware Acceleration

The STM32G4 family includes specialized peripherals for motor control:

### Hardware CORDIC (`Stm32Cordic` / `Stm32G4Cordic`):
Calculates sine/cosine in hardware behind the `CordicTrig` contract
(`barefoc_core::math::cordic`), with core-side dispatch helpers
(`park_with_cordic` / `inv_park_with_cordic`). The driver configures the
peripheral for Q1.31 cosine with **24 iterations** (`Precision::Iters24`,
the RM0440-recommended precision — an earlier `Iters4` configuration
could not meet the 1e-5 accuracy contract) and falls back to software
`sincos` on error. It is gated on the `_stm32g4` feature; the Microspora
runner probes it once at startup. **Code-only status:** no G4 board is
connected to the bench yet (FishyServo's STM32H503 has no CORDIC
peripheral — the H5 line carries an FMAC instead), so on-silicon
timing/accuracy verification is pending; see
[Theory → Math Optimization](/theory/math_optimization/).

### Internal OPAMP Configuration (`Stm32G4OpAmp`):
Configures the STM32G4's internal rail-to-rail operational amplifiers in Programmable Gain Amplifier (PGA) mode (up to $64\times$ gain), routing phase shunt voltages directly into internal ADC channels without external op-amp components.

---

## 4. High-Resolution Clock (`DwtClock`)

Implements the `barefoc::traits::Clock` trait using the ARM Cortex-M Data Watchpoint and Trace (DWT) cycle counter, delivering sub-microsecond timing accuracy for PID loop $\Delta t$ calculations.

---

## 5. Hardware Electronic Signature (`Stm32Uid`)

Provides access to the 96-bit unique factory electronic signature via `embassy_stm32::uid::uid()`, implementing `barefoc::traits::HardwareUid` with zero-allocation canonical uppercase hex formatting for bus node identity and control table serialization.

---

## 6. ADC Pin Bridge (`Stm32AdcPin` & `Stm32AdcPinFixed`)

`barefoc-stm32::adc` bridges STM32 analog inputs to the `barefoc::traits::AdcPin` trait:

- **`Stm32AdcPin<P, F>`**: Combines an ADC channel pin with a closure `F: FnMut(&mut P) -> u16` for sampling. Implements `read_raw()`, `read_millivolts(vref_mv)`, and calibrated VREFINT conversions.
- **`Stm32AdcPinFixed`**: Provides fixed-reading / buffer-driven ADC reading implementing `AdcPin`, useful when values are refreshed via background DMA buffers or dual-injected conversions.
- **VREFINT Calibration**: Implements `vrefint_to_millivolts(raw, vrefint_raw, vrefint_cal)` utilizing ST factory calibration words (such as STM32G4 / STM32H5 VREFINT calibration at 3.3V) for accurate voltage reference correction.

---

## `barefoc.cfg` Reference

```ini
[board]
name: stm32-actuator
mcu: stm32h503kbu6      # stm32h503kbu6 | stm32g431cbu6 | stm32f405rg
vbus_adc_pin: PB1
vbus_divider_scale: 4.7

[motor_driver]
type: generic_3pwm
pwm_pin: PB5, PA9, PA8
en_pin: PB1, PB0, PA7
```

---

## UART Multibus pin notes (STM32H503)

The `uart-multibus` BareBoot profile (`bareboot-uart-multibus.cfg`) assigns
DOWN to the USART RX pin and UP to the USART TX pin (example: PB7 = DOWN,
PB6 = UP, AF7). UP is GPIO-switched between floating input (pull-up off),
open-drain AF, and push-pull AF at medium slew; TC is polled before
tri-stating. `CR2.SWAP` is never set — cfg `down_pin`/`up_pin` name the
physical pins. See [UART Multibus Transport](/communication/uart_multibus/#uart-multibus-pin-notes-stm32h503)
for the support matrix and protocol details. The app-side
`Stm32UartMultibusTarget` is feature-selected and never co-linked with the
I2C target on STM32H503 while the app slot is full.
