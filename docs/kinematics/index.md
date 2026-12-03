---
layout: default
title: "Kinematics"
nav_order: 4
has_children: true
permalink: /kinematics/
---

# Kinematics

The `barefoc::kinematics` module provides `#![no_std]` coordinate transformations, transmission models, multi-axis coupled joint decoupling, cascaded dual-loop controllers, and on-device auto-calibration routines for robotic mechanisms.

---

## Architecture Overview

```mermaid
graph TD
    subgraph TransmissionLayer ["Kinematic Transmission Models"]
        Trait["Transmission&lt;M, J&gt; Trait<br/>forward() • inverse() • jacobian() • reflect_effort()"]
        Linear["LinearGear<br/>Backlash Deadband • Compliance"]
        Diff["CoupledDifferential<br/>Symmetric Wrists • 2x2 Coupled Matrix"]
        Linkage["AnalyticalLinkage<br/>FourBarLinkage (Freudenstein) • EccentricCam"]
        LUT["LutTransmission&lt;N&gt;<br/>O(1) Linear Interpolation • Empirical Profiles"]
        Trait --> Linear
        Trait --> Diff
        Trait --> Linkage
        Trait --> LUT
    end

    subgraph JointLayer ["Single-Loop Joints (No Output Encoder)"]
        Joint1["Joint1DOF&lt;M, T&gt;<br/>1-DOF Gear / Linkage<br/>transmission.inverse() + motor.move_motor()"]
        Joint2["Joint2DOF&lt;M1, M2, T&gt;<br/>2-DOF Gimbal / Differential Wrist<br/>CoupledDifferential without Sensor2D"]
    end

    subgraph ActuatorLayer ["Optional Dual-Loop Cascade (With Output Encoder)"]
        Act1["Actuator1DOF / DualLoop1DOF<br/>Inner FOC (10-25 kHz) + Outer Joint PID (500 Hz)<br/>Jacobian Gain Scheduling: v_cmd = v_pid / J(θ)"]
        Act2["Actuator2DOF / DualLoop2DOF<br/>Coupled 2-Motor + Differential Decoupling + Sensor2D"]
    end

    subgraph CalibrationLayer ["On-Device Auto-Calibration"]
        Auto["AutonomousCalibrator<br/>Stall Detection • Limit Discovery • LUT Generation"]
        Inter["InteractiveCalibrator<br/>Step-by-Step State Machine"]
        Flash["FlashCalibrationData<br/>64-Byte Quadword-Aligned Flash Header • CRC32"]
    end

    TransmissionLayer --> JointLayer
    TransmissionLayer --> ActuatorLayer
    ActuatorLayer --> CalibrationLayer
```

---

## Topics

1. [**Transmissions & Joints**](/kinematics/transmissions/):
   `Transmission<M, J>` (`LinearGear`, `CoupledDifferential`, `FourBarLinkage`, `EccentricCam`, `LutTransmission<N>`, `DynamicTransmission<LUT_N>`), single-loop joints (`Joint1DOF`, `Joint2DOF`), and multi-axis assemblies (`ActuatorAssembly<M, S>`).
2. [**Dual-Loop Cascade**](/kinematics/dual_loop_actuators/):
   Optional outer-sensor cascade (`Actuator1DOF` / `DualLoop1DOF`, `Actuator2DOF` / `DualLoop2DOF` with Jacobian gain scheduling) enabled via `[sensor output]`.
3. [**Homing & Calibration**](/kinematics/auto_calibration/):
   Sensorless stall homing (`home_to_limit`), `InteractiveCalibrator::step_homing`, `AutonomousCalibrator` endstop discovery, and `FlashCalibrationData` calibration persistence.
4. [**Trajectories**](/kinematics/trajectories_multiturn/):
   `TrapezoidalTrajectory` motion profiling and `MultiTurnAccumulator` phase unwrapping.

---

## Joint Types

| Joint Type | Output Encoder | Motors / Joints | Controller & Transmission | Details |
|---|---|---|---|---|
| **1-DOF Linear / Gear Joint** | Not required | 1 motor -> 1 joint | `Joint1DOF` + `LinearGear` | [Linear Gear](/kinematics/transmissions/linear_gear/) |
| **2-DOF Gimbal / Differential Joint** | Not required | 2 motors -> 2 joints | `Joint2DOF` + `CoupledDifferential` | [Coupled Differential](/kinematics/transmissions/differential/) |
| **Analytical Linkage Joint** | Not required | 1 motor -> 1 joint | `Joint1DOF` + `FourBarLinkage` / `EccentricCam` | [Analytical Linkages](/kinematics/transmissions/linkages/) |
| **Empirical LUT Joint** | Not required | 1 motor -> 1 joint | `Joint1DOF` + `LutTransmission<N>` | [LUT & Dynamic](/kinematics/transmissions/lut_dynamic/) |
| **1-DOF Dual-Loop Cascade** | Required (`Sensor`) | 1 motor -> 1 joint | `DualLoop1DOF` (`Actuator1DOF`) + `Transmission<1, 1>` | [1-DOF Dual-Loop](/kinematics/dual_loop_actuators/#1-dof-cascaded-actuator-actuator1dof--dualloop1dof) |
| **2-DOF Dual-Loop Cascade** | Required (`Sensor2D`) | 2 motors -> 2 joints | `DualLoop2DOF` (`Actuator2DOF`) + `CoupledDifferential` | [2-DOF Dual-Loop](/kinematics/dual_loop_actuators/#2-dof-cascaded-actuator-actuator2dof--dualloop2dof) |

---

## Transmission -> Joint Compatibility Matrix

| Transmission | Trait Signature | Supported Joints | Typical Use Case |
|---|---|---|---|
| **`LinearGear`** | `Transmission<1, 1>` | `Joint1DOF`, `DualLoop1DOF` (`Actuator1DOF`), `ActuatorAssembly` | Gearboxes, belts, leadscrews, direct-drive |
| **`FourBarLinkage`** | `Transmission<1, 1>` | `Joint1DOF`, `DualLoop1DOF` (`Actuator1DOF`), `ActuatorAssembly` | Crank-rocker / planar 4-bar linkages |
| **`EccentricCam`** | `Transmission<1, 1>` | `Joint1DOF`, `DualLoop1DOF` (`Actuator1DOF`), `ActuatorAssembly` | Eccentric cam / rocker followers |
| **`LutTransmission<N>`** | `Transmission<1, 1>` | `Joint1DOF`, `DualLoop1DOF` (`Actuator1DOF`), `ActuatorAssembly` | Tendon/cable drives & empirically calibrated curves |
| **`CoupledDifferential`** | `Transmission<2, 2>` | `Joint2DOF`, `DualLoop2DOF` (`Actuator2DOF`), `ActuatorAssembly` | 2-DOF gimbals & differential pitch/roll wrists |
| **`DynamicTransmission<LUT_N>`** | `Transmission<1, 1>` & `Transmission<2, 2>` | All 1-DOF, 2-DOF, and `ActuatorAssembly` joints | Runtime-reconfigurable multi-axis joints |

---

## Configuration

Declare each joint as a named `[kinematics <name>]` block in `barefoc.cfg` with `type: 1dof` or `type: 2dof`; the build derives `KINEMATICS_COUPLING_MASK`, `KINEMATICS_SENSOR_MAP`, and `KINEMATICS_JOINTS` from these declarations. At runtime the coupling is exposed by the `CouplingMask` register (`0xE3`). Alternatively, use `barefoc_core::kinematics::{Joint1DOF, Joint2DOF, Actuator1DOF, Actuator2DOF, ActuatorAssembly, MultiTurnAccumulator}` directly for single-loop joints, dual-loop cascade controllers, and non-linear transmissions:

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 1.0
soft_limit_min_rad: -3.14159
soft_limit_max_rad: 3.14159

[kinematics j1]
type: 1dof
motor: 1
sensor: 1
transmission: linear_gear
gear_ratio: 1.0

[kinematics wrist]
type: 2dof
motors: 2, 3
sensors: 2, 3
transmission: differential
diff_matrix: 0.5, 0.5, 0.5, -0.5
```

All 6 unordered 2-DOF motor pairs on a 4-channel controller are supported: `(0, 1)` (`0x01`), `(2, 3)` (`0x02`), `(1, 2)` (`0x04`), `(0, 2)` (`0x08`), `(0, 3)` (`0x10`), and `(1, 3)` (`0x20`). Any non-overlapping pair combination is valid, and uncoupled motors run as independent 1-DOF joints. See [Multi-Axis Joints](/kinematics/transmissions/multi_axis/) for the full derivation rules.
