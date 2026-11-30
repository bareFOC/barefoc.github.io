---
layout: default
title: "Actuators & Motors"
nav_order: 8
has_children: true
permalink: /actuators/
---

# Actuators & Motors

BareFOC supports multiple electromagnetic actuator topologies through unified motor traits and decoupled state machines.

---

## Supported Actuator Topologies

1. [**BLDC Motors (`BLDCMotor`)**](/actuators/bldc/):
   3-phase permanent magnet synchronous motors (PMSM / BLDC). Covers pole pair definitions, winding resistance, inductance, KV rating, and motion control modes.

2. [**Stepper Motors (`StepperMotor`)**](/actuators/stepper/):
   2-phase bipolar stepper motors driven with true Field Oriented Control for silent operation, zero resonance, and high efficiency.

3. [**Hybrid Steppers (`HybridStepperMotor`)**](/actuators/hybrid_stepper/):
   Dual-regime motors switching between high-speed open-loop microstepping and low-speed closed-loop FOC with stall detection.

4. [**Brushed DC Motors (`DCMotor`)**](/actuators/dc_motors/):
   Single-phase H-bridge brushed DC motors driven via `DCDriver2PWM` using BareFOC's cascaded velocity and position PID loops.

5. [**Kinematics & Transmissions (`barefoc::kinematics`)**](/actuators/kinematics/):
   Mechanical transmission modeling, gear reduction ratios, leadscrews, 1-DOF / 2-DOF joint kinematics, and mechanical backlash compensation.

6. [**Universal Control Table (`barefoc::control_table`)**](/actuators/control_table/):
   Standardized 384-byte Dynamixel-grade register map with Board Identity, 4-Joint Slots, Linear 4-Axis Motor Bank, EEPROM/RAM partitioning, 8 operating modes, and hardware fault protection.

7. [**Flash Once and Play Architecture**](/actuators/flash_once_play/):
   Autonomous multi-tier address binding, cold boot setpoint hydration (zero startup jerk), MultiBus-to-NVM parameter persistence, and 2 ms overcurrent emergency stall protection.

---

## Configuring Limits, Gains & Kinematics in `barefoc.cfg`

The `[safety]`, `[defaults]`, and optional `[kinematics]` sections seed hardware bounds and factory control-table defaults at compile time:

```ini
[safety]
max_voltage_v: 12.6
max_current_a: 5.0
max_velocity_rad_s: 200.0
temp_limit_mosfet_c: 85.0

[defaults]
node_id: 1
pole_pairs: 7
voltage_limit: 6.0
current_limit: 2.0
velocity_limit: 100.0
pid_velocity_p: 0.25
pid_velocity_i: 3.5
pid_velocity_d: 0.001
pid_velocity_output_ramp: 100.0
pid_angle_p: 25.0
pid_angle_i: 0.0
pid_angle_d: 0.05
lpf_velocity_tf: 0.015
lpf_angle_tf: 0.0

[kinematics]
gear_ratio: 1.0
```
