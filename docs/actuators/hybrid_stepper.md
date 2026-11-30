---
layout: default
title: "Hybrid Steppers"
nav_order: 3
parent: "Actuators & Motors"
permalink: /actuators/hybrid_stepper/
---

# Hybrid Stepper Motors (`HybridStepperMotor`)

The `HybridStepperMotor` struct in `barefoc::motor::hybrid_stepper` implements dual-regime operation, seamlessly transitioning between closed-loop FOC and high-speed microstepping.

---

## Operating Regimes

1. **Closed-Loop FOC Regime (Low to Medium Speeds)**:
   - Uses absolute encoder feedback to maintain an exact 90° load angle.
   - Eliminates acoustic noise and cuts power consumption by up to 75% compared to open-loop drivers.
2. **Open-Loop Transition Regime (Ultra-High Speeds)**:
   - Beyond the maximum bandwidth of the position sensor or ADC sampling, the motor smoothly transitions into open-loop field-weakening microstepping to maximize top speed.

---

## Configuration Example

```rust,no_run
use barefoc_core::motor::hybrid_stepper::HybridStepperMotor;
use barefoc_core::motor::enums::MotionControlType;

let mut hybrid = HybridStepperMotor::new(50);

// Configure transition threshold (rad/s)
hybrid.transition_velocity = 80.0; // Transition to open-loop above ~760 RPM
hybrid.holding_current_factor = 0.3; // Reduce current to 30% when stationary

hybrid.init(driver, sensor);
hybrid.init_foc(driver, sensor, clock);
```

---

## Simple (`barefoc.cfg`) vs Expert (`barefoc-core` Rust)

### Simple: `barefoc.cfg`

```ini
[safety]
max_voltage: 24.0
max_current: 3.0
max_velocity_rad: 120.0

[defaults]
pole_pairs: 50
voltage_limit: 12.0
```

### Expert: `barefoc-core` Rust

Instantiate `HybridStepperMotor` and configure `transition_velocity` and `holding_current_factor` directly as shown above.
