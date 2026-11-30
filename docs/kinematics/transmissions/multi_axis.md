---
layout: default
title: "Multi-Axis Joints"
nav_order: 5
parent: "Transmissions"
permalink: /kinematics/transmissions/multi_axis/
---

# Multi-Axis Joints (`ActuatorAssembly<M, S>`)

For robotic platforms requiring coordinated multi-axis motion, dynamic differential decoupling, and arbitrary sensor-to-motor routing, BareFOC provides `ActuatorAssembly<const M: usize, const S: usize>` (defaults to $M=4$ motor axes and $S=4$ sensor channels).

`ActuatorAssembly` supervises:
- Inner high-frequency motor commutation loops (10 kHz - 25 kHz)
- Decimated outer discrete-time joint position PID loops (e.g., 500 Hz - 1 kHz)
- Runtime-reconfigurable kinematic topologies via `TopologyPreset`
- Flexible sensor pool multiplexing (`sensor_map: [u8; M]`)
- Global bus voltage monitoring (`vbus_voltage`) and auto-calibration sequencing

---

## 1. Kinematic Topology Presets (`TopologyPreset`)

Mechanisms can be reconfigured dynamically between standard multi-axis arrangements or custom configurations:

| Topology Preset | Value | Coupling Mask | Description |
|---|:---:|:---:|---|
| **`Four1Dof`** | `0` | `0x00` | 4 independent 1-DOF joint axes. Each motor drives a single dedicated joint. |
| **`Two2Dof`** | `1` | `0x03` | 2 independent 2-DOF coupled differential joint pairs: motors `[0, 1]` drive differential gimbal 0 (Pitch/Roll), and motors `[2, 3]` drive differential gimbal 1 (Pitch/Roll). |
| **`One1DofOne2Dof`** | `2` | `0x04` | 1 independent 1-DOF joint (motor 0) and 1 coupled 2-DOF differential joint pair (motors `[1, 2]`). |
| **`Two1DofOne2Dof`** | `3` | `0x02` | 2 independent 1-DOF joints (motors 0 and 1) and 1 coupled 2-DOF differential joint pair (motors `[2, 3]`). |
| **`Custom`** | `0xFF` | User-defined | Custom topology mapping driven by arbitrary coupling bitmasks. |

---

## 2. Dynamic Sensor Channel Routing (`TopologyConfig`)

Joint feedback sensors (encoders, resolvers, optical sensors) often differ in physical bus addresses or connector pinouts from motor inverter channels. The `TopologyConfig` descriptor maps sensor channel indices from the global sensor pool to motor/joint indices:

```rust
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TopologyConfig {
    pub preset: TopologyPreset,
    pub sensor_map: [u8; 4],     // sensor_map[motor_index] = sensor_pool_channel
    pub coupling_mask: u8,
}
```

**barefoc.cfg:**

```ini
[kinematics]
topology: two_2dof
sensor_map: 2, 0, 1, 3
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::assembly::{ActuatorAssembly, TopologyPreset};

let mut assembly = ActuatorAssembly::<4, 4>::new();

// Set active topology to Two2Dof (2x 2-DOF differential gimbals)
assembly.set_topology(TopologyPreset::Two2Dof);

// Route sensor channel 2 to motor axis 0, and sensor channel 0 to motor axis 1
assembly.set_sensor_mapping(0, 2);
assembly.set_sensor_mapping(1, 0);

// Configure outer position loop setpoints (in radians)
assembly.set_joint_target(0, 1.5708); // Gimbal 0 pitch setpoint
assembly.set_joint_target(1, 0.7854); // Gimbal 0 roll setpoint

// Run synchronous step across all motors, sensors, and kinematics loops
assembly.step_all(&mut motors, &mut sensors, &clock);
```

---

## 3. Assembly Telemetry Structures

`ActuatorAssembly` maintains continuous real-time state for each axis:
- `motors: [MotorAxisTelemetry; M]`: Target setpoint, measured current, rotor shaft angle, shaft velocity, assigned sensor channel, and velocity limit.
- `joints: [JointTelemetry; M]`: Target position setpoint, present position, present velocity, gear ratio, backlash amplitude, and outer PID gains ($K_p, K_i, K_d$).
- `calib: CalibTelemetry`: Command ID, state machine phase, completion percentage progress (0..100%), and non-volatile flash status.
