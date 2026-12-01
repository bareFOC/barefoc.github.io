---
layout: default
title: "Dual-Loop Cascade"
nav_order: 2
parent: "Kinematics"
permalink: /kinematics/dual_loop_actuators/
---

# Dual-Loop Cascade

When your mechanism includes a secondary **on-joint output sensor** (declared as `[sensor output]` in `barefoc.cfg` or passed as `output_sensor` in Rust), BareFOC closes a cascaded dual-loop controller:

1. **Inner FOC loop (10 kHz – 25 kHz)**: Uses the on-rotor sensor for fast motor commutation.
2. **Outer joint loop (200 Hz – 1 kHz)**: Uses the on-joint output sensor to eliminate gearbox backlash and structural compliance, with Jacobian gain scheduling ($v_{\text{mot}} = v_{\text{PID}} / J(\theta_m)$).

*(For single-loop joints without an output encoder — such as direct-drive gimbals — see [`Joint1DOF` / `Joint2DOF` under Transmissions](/kinematics/transmissions/).)*

```mermaid
flowchart TD
    subgraph OuterLoop ["Decimated Outer Position Loop (200 - 1000 Hz)"]
        TargetJoint(["Target Joint Angle (θj_ref)"]) --> PosError((+ -))
        JointSensor[("Joint Output Sensor<br/>output_sensor.get_angle()")] --> PosError
        PosError --> PosPID["Position PID<br/>pid_position"]
        PosPID --> RawJointVel["Raw Joint Velocity Command"]

        RotorAngle[("Rotor Shaft Angle<br/>motor.shaft_angle()")] --> JacCalc["Jacobian Evaluator<br/>J(θm)"]
        RawJointVel --> GainSched["Jacobian Gain Scheduling<br/>v_mot = v_joint / J(θm)"]
        JacCalc --> GainSched
        GainSched --> Clamp["Velocity Limiter & Saturation"]
    end

    subgraph InnerLoop ["High-Frequency Inner FOC Loop (10 - 25 kHz)"]
        Clamp --> MotorVelocityTarget(["Motor Velocity Command"])
        MotorVelocityTarget --> FOCEngine["Motor FOC Commutation<br/>motor.loop_foc() + motor.move_motor()"]
        FOCEngine --> InverterBridge["Gate Driver & Coils"]
    end
```

---

## 1. Enabling Dual-Loop via `[sensor output]` (`barefoc.cfg`)

In `barefoc.cfg`, enabling dual-loop only requires adding `[sensor output]` alongside `[sensor motor]` (sharing the same SPI/I2C bus if desired):

```ini
[sensor motor]
type: mt6701_ssi
bus: SPI2
clk_pin: PA12
data_pin: PA15
cs_pin: !PA11

[sensor output]
type: mt6701_ssi
bus: SPI2
cs_pin: !PC15
```

---

## 2. Cascaded Dual-Loop Controllers

### 1-DOF Cascaded Actuator (`Actuator1DOF` / `DualLoop1DOF`)

Pairs a single motor and `LinearGear` (or `DynamicTransmission`) with an outer joint output sensor. For non-linear linkages (cams, 4-bar linkages, tendon spools), the mechanical leverage $J(\theta) = \frac{d\theta_j}{d\theta_m}$ varies continuously across the workspace, so `Actuator1DOF` automatically applies **Jacobian gain scheduling**:

$$v_{\text{mot, cmd}} = \frac{v_{\text{PID}}}{J(\theta_m)}$$

Normalizing the outer position loop gain by the instantaneous transmission Jacobian guarantees consistent closed-loop bandwidth across the entire range of motion.

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 10.0

[defaults]
pid_angle_p: 20.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::actuator::Actuator1DOF;
use barefoc_core::common::pid::PIDController;

let mut actuator = Actuator1DOF::new(motor, transmission, joint_sensor, pid_position)
    .with_downsample(10); // Run outer position loop once every 10 FOC steps

loop {
    // High-frequency loop tick: automatically executes outer loop every 10 ticks
    actuator.step(target_joint_angle, &clock);
}
```

### 2-DOF Cascaded Actuator (`Actuator2DOF` / `DualLoop2DOF`)

Coordinates two motors driving a coupled 2-DOF pitch/roll wrist or spherical gimbal through `CoupledDifferential` and a 2-axis joint sensor (`Sensor2D`), decoupling joint targets into coordinated motor velocities and clamping to each motor's velocity limit.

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

The `2dof` declaration derives `CouplingMask` bit `0x01` (motors `(0, 1)`) at build time; it can be changed at runtime by writing `0xE3` or issuing `KX <mask>`.

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::actuator::Actuator2DOF;
use barefoc_core::kinematics::transmission::CoupledDifferential;

let diff = CoupledDifferential::symmetric(10.0);
let mut wrist = Actuator2DOF::new(motor1, motor2, diff, joint_sensor_2d, pid_pitch, pid_roll)
    .with_downsample(10);

loop {
    wrist.step([pitch_target, roll_target], &clock);
}
```

### Analytical Linkage Joint (4-Bar & Eccentric Cam)

Use `Actuator1DOF` with [`FourBarLinkage` or `EccentricCam`](/kinematics/transmissions/linkages/) when driving closed-form non-linear linkages; `Actuator1DOF` queries `linkage.jacobian_1d(motor_angle)` each outer tick to schedule loop gain dynamically.

### Empirical LUT Joint

Use `Actuator1DOF` with [`LutTransmission<N>`](/kinematics/transmissions/lut_dynamic/) for tendon-routed or calibrated non-linear joints; the lookup table can be populated directly by [`AutonomousCalibrator`](/kinematics/auto_calibration/).
