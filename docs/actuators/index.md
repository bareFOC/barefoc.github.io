---
layout: default
title: "Actuators & Motors"
parent: "Supported Hardware"
nav_order: 1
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

---

## Configuring Limits, Gains & Kinematics in `barefoc.cfg`

The `[safety]` section (required, with mandatory `max_voltage`), optional `[defaults]` (override only what differs), and optional `[kinematics]` seed hardware bounds and factory control-table defaults at compile time:

```ini
[safety]
max_voltage: 12.6
max_current: 5.0
max_velocity_rad: 200.0
temp_limit_mosfet: 85.0

[defaults]
pid_angle_p: 25.0

[kinematics]
gear_ratio: 1.0
```
