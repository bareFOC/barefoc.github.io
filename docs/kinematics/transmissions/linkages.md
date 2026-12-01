---
layout: default
title: "Analytical Linkages"
nav_order: 3
parent: "Transmissions"
permalink: /kinematics/transmissions/linkages/
---

# Analytical Linkages (`FourBarLinkage` & `EccentricCam`)

For mechanical linkages with closed-form geometric solutions ($1 \to 1$), BareFOC provides exact analytical kinematics and continuous Jacobian derivatives.

---

## 1. Four-Bar Linkage (`FourBarLinkage`)

Solves Freudenstein's equation for crank-rocker and double-rocker mechanisms:

$$K_1 \cos\theta_4 - K_2 \cos\theta_2 + K_3 = \cos(\theta_2 - \theta_4)$$

Where the Freudenstein constants are:

$$K_1 = \frac{L_1}{L_2}, \quad K_2 = \frac{L_1}{L_4}, \quad K_3 = \frac{L_1^2 + L_2^2 - L_3^2 + L_4^2}{2 L_2 L_4}$$

<div class="bfoc-viz" data-viz="four_bar"></div>

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::transmission::{FourBarLinkage, FourBarBranch};

// Construct 4-bar linkage: L1=100mm (ground), L2=30mm (crank), L3=90mm (coupler), L4=50mm (follower)
let linkage = FourBarLinkage::new(0.100, 0.030, 0.090, 0.050, FourBarBranch::Open);

let follower_angle = linkage.forward_1d(crank_angle);
let instantaneous_gear_ratio = linkage.jacobian_1d(crank_angle);
```

---

## 2. Analytical Linkage Joint (`Joint1DOF`)

Drives closed-form planar 4-bar linkages or `EccentricCam` mechanisms from the rotor encoder by passing the linkage directly into `Joint1DOF`:

**barefoc.cfg:**

```ini
[kinematics linkage]
type: 1dof
motor: 0
sensor: 0
transmission: four_bar
linkage_lengths: 0.100, 0.030, 0.090, 0.050
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::{FourBarBranch, FourBarLinkage, Joint1DOF};

let linkage = FourBarLinkage::new(0.100, 0.030, 0.090, 0.050, FourBarBranch::Open);
let mut joint = Joint1DOF::new(motor, linkage);

loop {
    joint.step(target_follower_angle, &clock);
}
```
