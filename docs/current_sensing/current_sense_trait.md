---
layout: default
title: "CurrentSense Trait"
nav_order: 1
parent: "Current Sense"
permalink: /current_sensing/current_sense_trait/
---

# CurrentSense Trait

All current sensing implementations in BareFOC implement the `CurrentSense` trait defined in `barefoc::traits::current_sense::CurrentSense`.

---

## Trait Definition

```rust
pub trait CurrentSense {
    /// Initialize hardware ADCs, zero offsets, and verify gain signs
    fn init(&mut self) -> Result<(), ()>;

    /// Read instantaneous phase currents (Ia, Ib, Ic) in Amperes
    fn get_phase_currents(&mut self) -> (f32, f32, f32);

    /// Compute orthogonal stationary currents (I_alpha, I_beta) via Clarke transform
    fn get_fo_currents(&mut self) -> (f32, f32);

    /// Calculate instantaneous motor electrical torque in Newton-meters
    fn get_torque(&mut self, kv_rating: f32) -> f32;
}
```

---

## Calibration Routine

During motor startup (`motor.init_foc()`), BareFOC performs an automated current sense alignment:

```mermaid
flowchart TD
    subgraph Hardware ["Hardware Sensing Layer"]
        ShuntA["Phase A Shunt / Sense FET"] --> OPAMPA["Current Sense Amplifier"]
        ShuntB["Phase B Shunt / Sense FET"] --> OPAMPB["Current Sense Amplifier"]
        OPAMPA --> ADCA["MCU ADC Channel A"]
        OPAMPB --> ADCB["MCU ADC Channel B"]
    end

    subgraph Conditioning ["bareFOC Processing Pipeline"]
        ADCA --> CalA["Scale & Zero-Offset Subtraction:<br/>Ia = (Vadc - Voffset) × Gain"]
        ADCB --> CalB["Scale & Zero-Offset Subtraction:<br/>Ib = (Vadc - Voffset) × Gain"]
        CalA --> PhaseCurrents["Phase Currents (Ia, Ib, Ic = -Ia - Ib)"]
        CalB --> PhaseCurrents
        PhaseCurrents --> Clarke["Forward Clarke Transform<br/>get_fo_currents()"]
        Clarke --> AlphaBeta["Stationary Frame Currents (Iα, Iβ)"]
        AlphaBeta --> Park["Forward Park Transform (θe)"]
        Park --> DQI["Torque / Flux Feedback (Id, Iq)"]
    end
```

---

## Current Sensing Architecture Comparison

| Architecture | Sensing Location | PWM Timing Constraint | Hardware Complexity | Common Use Cases |
|---|---|---|---|---|
| **Inline Current Sensing** | In series with phase wires | None (Continuous reading at any point in PWM period) | High (Requires high common-mode rejection amplifiers, e.g. INA240) | Precision robotics, wide duty cycle range |
| **Low-Side Shunt Sensing** | Between low-side FET source and ground | Must sample strictly during PWM low-side conduction window | Moderate (Standard op-amps, requires timer ADC synchronization) | High-volume industrial ESCs, e-bikes |
| **Current Mirror Sensing** | Integrated into Smart Driver IC (e.g. DRV8316, DRV8311) | Samples during low-side FET conduction | Low (Zero external shunt resistors or op-amps needed) | Ultra-compact robotic actuators, micro-drones |

---

## Configuration & Usage

Enable current sensing in `[motor_driver]` and set `[safety] max_current` (A), or use `CurrentSense` directly in Rust.

**barefoc.cfg:**

```ini
[safety]
max_voltage: 12.6
max_current: 5.0

[motor_driver]
type: drv8411a
high_pwm_pin: PA9, PA8, PA6, PA15
low_pwm_pin: PB0, PB15, PA7, PB5
current_sense: lowside
current_adc_pin: PA5, PA3, PA4, PA2
ripropi_ohms: 1000.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::traits::CurrentSense;

fn read_torque_current<CS: CurrentSense>(cs: &mut CS, electrical_angle: f32) -> f32 {
    let dq = cs.get_fo_currents(electrical_angle);
    dq.q
}
```

---

## `CsaGainControl`: Programmable Current-Sense Gain

For sensing chains with programmable gain — internal STM32G4 op-amps in PGA mode (`Stm32G4OpAmp`) and SPI-configurable gate-driver CSAs (e.g. DRV8316) — `barefoc_core::{CsaGainControl, CsaGainError}` provides a hardware-agnostic gain interface. It is used during auto-ranging commissioning and HFI tuning to select a V/A gain and read back the realised value, which may differ from the request because hardware quantises to discrete steps:

```rust,no_run
use barefoc_core::{CsaGainControl, CsaGainError};

fn auto_range<P: CsaGainControl>(pga: &mut P) -> Result<f32, CsaGainError> {
    pga.set_gain(5.0) // returns the realised gain in V/A
}
```

| `CsaGainError` | Meaning |
|---|---|
| `OutOfRange` | Requested V/A is outside the amplifier's supported range |
| `WriteFailed` | Underlying bus / peripheral write failed |
| `Unsupported` | Amplifier does not support programmable gain |

See [HAL Portability Traits](/platforms/hal_portability_traits/#5-csagaincontrol) for details and the full list of HAL implementations.
