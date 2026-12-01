---
layout: default
title: "LUT & Dynamic"
nav_order: 4
parent: "Transmissions"
permalink: /kinematics/transmissions/lut_dynamic/
---

# Look-Up Table & Dynamic Transmissions

## 1. Look-Up Table Transmission (`LutTransmission<N>`)

When linkage geometries, non-circular cams, or tendon routings lack convenient closed-form expressions, `LutTransmission<const N: usize>` provides $\mathcal{O}(1)$ table lookups with linear interpolation:

```rust,no_run
use barefoc_core::kinematics::transmission::LutTransmission;

// 65-point empirical transmission curve over [0, π] radians
const N: usize = 65;
let table: [f32; N] = [ /* calibrated joint angles */ 0.0; N ];

let lut = LutTransmission::new(0.0, core::f32::consts::PI, table);

// O(1) piecewise linear interpolation
let joint_angle = lut.forward_1d(motor_angle);
let jacobian = lut.jacobian_1d(motor_angle);
```

---

## 2. Dynamic Transmission Container (`DynamicTransmission<LUT_N>`)

In reconfigurable robotic systems and multi-bus field actuators, mechanism kinematics may need to change dynamically at runtime without heap allocations (`Box<dyn Transmission>`):

```rust
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum DynamicTransmission<const LUT_N: usize> {
    /// Linear gear reduction with backlash and compliance.
    Linear(LinearGear),
    /// Coupled 2-DOF differential transmission (wrist / gimbal).
    Differential(CoupledDifferential),
    /// Non-linear uniform Look-Up Table transmission.
    Lut(LutTransmission<LUT_N>),
    /// Planar four-bar linkage (Freudenstein analytical solution).
    FourBar(FourBarLinkage),
    /// Eccentric cam transmission.
    Cam(EccentricCam),
}
```

`DynamicTransmission` implements both `Transmission<1, 1>` and `Transmission<2, 2>`, delegating forward kinematics, inverse kinematics, and Jacobian matrix evaluations with inline static pattern matching:

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: lut
gear_ratio: 10.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::transmission::{
    DynamicTransmission, LinearGear, FourBarLinkage, FourBarBranch, Transmission
};

let linear = LinearGear::new(10.0);
let mut dyn_tx = DynamicTransmission::<65>::from(linear);

let joint_pos: [f32; 1] = <DynamicTransmission<65> as Transmission<1, 1>>::forward(&dyn_tx, &[10.0]);

let four_bar = FourBarLinkage::new(0.120, 0.040, 0.100, 0.060, FourBarBranch::Open);
dyn_tx = DynamicTransmission::FourBar(four_bar);

let linkage_pos: [f32; 1] = <DynamicTransmission<65> as Transmission<1, 1>>::forward(&dyn_tx, &[0.5]);
```

---

## 2b. Polar 2-DOF Workspace Boundary LUT (`BoundaryLut2D<K>`)

When `kinematics-2dof` is enabled, `BoundaryLut2D<const K: usize>` (`K = 16`, 80 bytes) models arbitrary star-shaped 2-DOF joint workspaces around `center: [alpha_0, beta_0]` with `r_max: [f32; K]` and an inward `margin`:

- **`clamp(target: [f32; 2]) -> [f32; 2]`:** Leaves interior targets untouched and radially projects out-of-bounds targets onto the safe interpolated boundary `(r_lim(phi) - margin).max(0.0)`.
- **`Joint2DOF` & `Actuator2DOF`:** Both clamp `target_joint_angles` through `self.boundary.clamp(...)` before `transmission.inverse()`.

---

## 3. Empirical LUT Joint (`Joint1DOF` + `LutTransmission<N>`)

Drives tendon-routed or calibrated non-linear mechanisms from an empirically measured look-up table (`LutTransmission<N>`):

**barefoc.cfg:**

```ini
[kinematics tendon]
type: 1dof
motor: 0
sensor: 0
transmission: lut
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::{Joint1DOF, LutTransmission};

let lut = LutTransmission::new(0.0, core::f32::consts::PI, table);
let mut joint = Joint1DOF::new(motor, lut);

loop {
    joint.step(target_joint_angle, &clock);
}
```
