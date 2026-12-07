---
layout: default
title: "Coupled Differential"
nav_order: 2
parent: "Transmissions"
permalink: /kinematics/transmissions/differential/
---

# Coupled Differential Transmission (`CoupledDifferential`)

Coordinates 2-motor to 2-joint coupled mechanisms ($2 \to 2$) such as robotic pitch/roll differential wrists and spherical camera gimbals.

<div class="bfoc-viz" data-viz="coupled_diff"></div>

```mermaid
flowchart LR
    subgraph Motors ["Actuator Inputs"]
        M1["Motor 1 (θm1, τm1)"]
        M2["Motor 2 (θm2, τm2)"]
    end

    subgraph Differential ["2x2 Coupled Matrix T"]
        Coupling["α = (θm1 + θm2) / (2R)<br/>β = (θm1 - θm2) / (2R)"]
    end

    subgraph Joints ["Joint Outputs"]
        J1["Pitch Joint (α, τα)"]
        J2["Roll Joint (β, τβ)"]
    end

    M1 --> Coupling
    M2 --> Coupling
    Coupling --> J1
    Coupling --> J2
```

---

## 1. Transmission Usage

**barefoc.cfg:**

```ini
[kinematics wrist]
type: 2dof
motors: 0, 1
sensors: 0, 1
transmission: differential
gear_ratio: 10.0
diff_matrix: 0.5, 0.5, 0.5, -0.5
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::transmission::CoupledDifferential;

// Symmetric differential wrist with 10:1 bevel gear reduction
let diff = CoupledDifferential::symmetric(10.0);

// Forward kinematics: [θm1, θm2] -> [Pitch (α), Roll (β)]
let joint_angles = diff.forward_2d([motor1_pos, motor2_pos]);

// Reflect joint torques to motor torques: [τα, τβ] -> [τm1, τm2]
let motor_torques = diff.reflect_torques_2d([pitch_torque, roll_torque]);
```

> **Precomputed inverse:** `det` and `inv_matrix` are cached whenever the
> matrix is installed (`symmetric()`, `from_matrix()`, or
> `set_matrix()` for runtime reconfiguration), so `inverse_2d()` never
> recomputes a determinant in the hot loop. Register-bridge writes to
> single DiffMatrix elements refresh the cache via `set_matrix_element()`.

---

## 2. 2-DOF Gimbal / Differential Joint (`Joint2DOF`)

Coordinates two motors through `CoupledDifferential` for 2-axis camera gimbals or pitch/roll wrists **without requiring a `Sensor2D` output encoder**.

**barefoc.cfg:**

```ini
[kinematics gimbal]
type: 2dof
motors: 0, 1
sensors: 0, 1
transmission: differential
gear_ratio: 2.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::{CoupledDifferential, Joint2DOF};

let diff = CoupledDifferential::symmetric(2.0);
let mut gimbal = Joint2DOF::new(motor1, motor2, diff);

loop {
    // Maps [pitch, roll] -> [m1, m2] via CoupledDifferential::inverse()
    gimbal.step([pitch_target, roll_target], &clock);
    let _angles = gimbal.get_joint_angles();
}
```
