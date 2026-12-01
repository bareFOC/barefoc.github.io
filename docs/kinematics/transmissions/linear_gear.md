---
layout: default
title: "Linear Gear"
nav_order: 1
parent: "Transmissions"
permalink: /kinematics/transmissions/linear_gear/
---

# Linear Gear Reduction (`LinearGear`)

Models planetary gearboxes, harmonic drives, belt pulleys, and lead screws ($1 \to 1$). Includes active compensation for **mechanical backlash** and **structural torsional compliance**.

<div class="bfoc-viz" data-viz="linear_gear_backlash"></div>

---

## 1. Transmission Configuration

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 50.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::transmission::LinearGear;

let gearbox = LinearGear::new(50.0)             // 50:1 reduction ratio
    .with_inverted(false)                       // Preserve direction
    .with_zero_offset(0.0)                      // Rotor zero reference
    .with_backlash(0.002, 0.05)                 // δ = 2 mrad deadband, ω_thresh = 0.05 rad/s
    .with_torsional_stiffness(1500.0);          // K_gear = 1500 Nm/rad stiffness
```

### Backlash & Compliance Formulation

To prevent discontinuous chatter at velocity zero-crossings, BareFOC models backlash hysteresis using a smooth hyperbolic tangent transition:

$$\Delta\theta_{\text{backlash}} = \delta \cdot \tanh\left(\frac{\omega_m}{\omega_{\text{thresh}}}\right)$$

Torsional gear flex under load is compensated using linear elastic feedforward:

$$\Delta\theta_{\text{flex}} = \frac{\tau_j}{K_{\text{gear}}}$$

The compensated joint output angle is evaluated as:

$$\theta_j = \frac{\theta_m - \theta_0 - \Delta\theta_{\text{backlash}}}{R} - \Delta\theta_{\text{flex}}$$

---

## 2. 1-DOF Linear / Gear Joint (`Joint1DOF`)

Maps joint angle targets to a single motor through `LinearGear` using only the motor rotor encoder (no output encoder required).

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 10.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::{Joint1DOF, LinearGear};

let gear = LinearGear::new(10.0);
let mut joint = Joint1DOF::new(motor, gear);

loop {
    // Maps target_joint_angle -> motor target via inverse(), then runs loop_foc()
    joint.step(target_joint_angle, &clock);
    let _measured_joint = joint.get_joint_angle();
}
```
