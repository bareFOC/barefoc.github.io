---
layout: default
title: "Low-Side Current Sensing"
nav_order: 3
parent: "Current Sensing"
permalink: /current_sensing/lowside/
---

# Low-Side Current Sensing

Low-side current sensing places shunt resistors between the source of each low-side MOSFET and power ground.

```
High-Side FET ────┐
                  ├───► Motor Phase
Low-Side FET  ────┤
                  │
             [ Shunt ]
                  │
                 GND
```

---

## Operating Principle & ADC Synchronization

Current flows through a low-side shunt **only when the corresponding low-side MOSFET is actively conducting**:
- When the high-side FET is ON, no current passes through the low-side shunt.
- When the low-side FET is ON, phase current returns to ground through the shunt.

Therefore, the ADC conversion trigger **must be strictly synchronized** to the timer counter midpoint when all low-side FETs are turned on simultaneously (center of the bottom PWM switching period).

```
PWM Carrier (Center-Aligned)
     ▲
     │    /\        /\        /\
     │   /  \      /  \      /  \
     │  /    \    /    \    /    \
     └─/──────\──/──────\──/──────\──► Time
               ▲
               │ ADC Trigger Point (Timer Underflow / Center)
```

Microcontroller hardware timer triggers (e.g., STM32 `TIM1_TRGO` firing ADC injected conversions) are supported natively in `barefoc-hal`.

---

## Simple (`barefoc.cfg`) vs Expert (`barefoc-core` Rust)

### Simple: `barefoc.cfg`

```ini
[gate_driver]
type: generic_6pwm
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
current_sense: lowside
current_adc_pin: PA0, PA1, PA2
shunt_ohms: 0.005
csa_gain: 20.0
```

### Expert: `barefoc-core` Rust

```rust,no_run
use barefoc_core::current_sense::lowside::LowsideCurrentSense;

// Shunt: 5 mOhm, CSA Gain: 20 V/V, synchronized to TIM1_TRGO
let mut cs = LowsideCurrentSense::new(0.005, 20.0, adc_a, adc_b, Some(adc_c));
cs.init();
```
