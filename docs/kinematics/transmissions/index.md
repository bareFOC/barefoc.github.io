---
layout: default
title: "Transmissions"
nav_order: 1
has_children: true
parent: "Kinematics"
permalink: /kinematics/transmissions/
---

# Transmissions & Single-Loop Joints

All transmission models implement the generic `Transmission<const MOTORS: usize, const JOINTS: usize>` trait. For direct-drive, gimbal, and low-backlash mechanisms that only use the motor's rotor encoder (no secondary output encoder), pair any transmission with [`Joint1DOF` or `Joint2DOF`](/kinematics/#joint-types). If you add an output-side encoder (`[sensor output]`), see [Dual-Loop Cascade](/kinematics/dual_loop_actuators/).

---

## 1. The `Transmission<M, J>` Trait

```rust
pub trait Transmission<const MOTORS: usize, const JOINTS: usize> {
    /// Forward kinematics: Maps motor rotor angles (rad) to joint output angles (rad)
    fn forward(&self, mot_angles: &[f32; MOTORS]) -> [f32; JOINTS];

    /// Inverse kinematics: Maps joint output angles (rad) to motor rotor angles (rad)
    fn inverse(&self, joint_angles: &[f32; JOINTS]) -> [f32; MOTORS];

    /// Instantaneous Jacobian matrix J: partial derivatives ∂θ_joint[j] / ∂θ_mot[m]
    fn jacobian(&self, mot_angles: &[f32; MOTORS]) -> [[f32; MOTORS]; JOINTS];

    /// Forward velocity projection: v_joint = J * v_mot
    fn forward_velocity(
        &self,
        mot_angles: &[f32; MOTORS],
        mot_velocities: &[f32; MOTORS],
    ) -> [f32; JOINTS];

    /// Effort reflection: projects joint torques to motor torques: τ_mot = J^T * τ_joint
    fn reflect_effort(
        &self,
        mot_angles: &[f32; MOTORS],
        joint_torques: &[f32; JOINTS],
    ) -> [f32; MOTORS];
}
```

### Mathematical Formulation

- **Position Forward Kinematics**: $\boldsymbol{\theta}_j = f(\boldsymbol{\theta}_m)$
- **Instantaneous Jacobian Matrix ($\mathbf{J}$)**: $J_{j,m} = \frac{\partial \theta_{j}}{\partial \theta_{m}}, \quad \mathbf{J} \in \mathbb{R}^{J \times M}$
- **Velocity Mapping**: $\mathbf{v}_j = \mathbf{J}(\boldsymbol{\theta}_m) \cdot \mathbf{v}_m$
- **Effort Reflection (Virtual Work Duality)**: $\boldsymbol{\tau}_m = \mathbf{J}^T(\boldsymbol{\theta}_m) \cdot \boldsymbol{\tau}_j$

---

## 2. Transmission Models & Single-Loop Joints

| Transmission | Motors $\to$ Joints | Single-Loop Joint | Characteristics |
|---|---|---|---|
| [**Linear Gear (`LinearGear`)**](/kinematics/transmissions/linear_gear/) | $1 \to 1$ | `Joint1DOF` | Constant reduction ratio $R$, smooth backlash deadband, torsional elasticity |
| [**Coupled Differential (`CoupledDifferential`)**](/kinematics/transmissions/differential/) | $2 \to 2$ | `Joint2DOF` | 2-DOF differential wrists and camera gimbals via 2x2 coupling matrices |
| [**Analytical Linkages (`FourBarLinkage`, `EccentricCam`)**](/kinematics/transmissions/linkages/) | $1 \to 1$ | `Joint1DOF` | Exact closed-form Freudenstein 4-bar equation and eccentric cam geometry |
| [**LUT & Dynamic (`LutTransmission<N>`, `DynamicTransmission`)**](/kinematics/transmissions/lut_dynamic/) | $1 \to 1$ / $2 \to 2$ | `Joint1DOF` / `Joint2DOF` | $\mathcal{O}(1)$ empirical interpolation and zero-heap runtime reconfiguration |
| [**Multi-Axis Joints (`ActuatorAssembly<M, S>`)**](/kinematics/transmissions/multi_axis/) | $M \to J$ (up to 4) | `ActuatorAssembly` | Named `1dof` / `2dof` joints, build-derived `CouplingMask` and `sensor_map` routing |
