---
layout: default
title: "Stepper Drivers"
nav_order: 3
parent: "Drivers & Inverters"
permalink: /drivers/stepper_drivers/
---

# Stepper Drivers (`StepperDriver4PWM` & `StepperDriver2PWM`)

BareFOC drives 2-phase bipolar stepper motors through dual full H-bridge power stages using either four PWM channels (`StepperDriver4PWM`) or two PWM + two direction channels (`StepperDriver2PWM`).

<div class="bfoc-viz" data-viz="stepper_driver_topology"></div>

---

## 1. 4-PWM Dual H-Bridge Driver (`StepperDriver4PWM`)

Controls two full H-bridges (`pwm1a`/`pwm1b` for Coil A, `pwm2a`/`pwm2b` for Coil B) with optional per-bridge enable pins (`enable1`, `enable2`), enabling sinusoidal microstepping and closed-loop stepper FOC.

**barefoc.cfg:**

```ini
[gate_driver]
type: generic_4pwm
topology: h_bridge
pwm_pin: PA8, PA9, PA10, PA11
en_pin: PB0, PB1
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::drivers::stepper_4pwm::StepperDriver4PWM;
use barefoc_core::traits::driver::{FOCDriver, StepperDriver};

let mut driver = StepperDriver4PWM::new(
    pwm1a, pwm1b, pwm2a, pwm2b,
    Some(en1), Some(en2),
);
driver.set_voltage_power_supply(24.0);
driver.init();
driver.enable();

// Drive orthogonal phase voltages (Ua, Ub)
driver.set_pwm(6.0, -6.0);
```

---

## 2. 2-PWM + Direction Driver (`StepperDriver2PWM`)

Controls dual H-bridge driver ICs that accept one PWM magnitude pin and one direction (`DIR`) pin per coil (`pwm1`/`dir1` for Coil A, `pwm2`/`dir2` for Coil B), halving timer channel usage.

**barefoc.cfg:**

```ini
[gate_driver]
type: generic_2pwm
topology: h_bridge
pwm_pin: PA8, PA9
dir_pin: PB4, PB5
en_pin: PB0, PB1
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::drivers::stepper_2pwm::StepperDriver2PWM;
use barefoc_core::traits::driver::{FOCDriver, StepperDriver};

let mut driver = StepperDriver2PWM::new(
    pwm1, dir1, pwm2, dir2,
    Some(en1), Some(en2),
);
driver.set_voltage_power_supply(12.0);
driver.init();
driver.enable();

driver.set_pwm(4.5, 4.5);
```
