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
- Runtime-reconfigurable joint coupling via the `CouplingMask` register (`0xE3`)
- Flexible sensor pool multiplexing (`sensor_map: [u8; M]`)
- Global bus voltage monitoring (`vbus_voltage`) and auto-calibration sequencing

---

## 1. Joint Declarations (`[kinematics <name>]`)

Every joint is declared explicitly as a named `[kinematics <name>]` block in `barefoc.cfg`. A block is either `1dof` (one motor, one sensor) or `2dof` (two motors, two sensors); a single coupling bitmask replaces the former coarse preset enums.

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 10.0
soft_limit_min_rad: -3.14159
soft_limit_max_rad: 3.14159

[kinematics j1]
type: 1dof
motor: 3
sensor: 3
transmission: linear_gear

[kinematics wrist]
type: 2dof
motors: 1, 2
sensors: 1, 2
transmission: differential
diff_matrix: 0.5, 0.5, 0.5, -0.5
linkage_lengths: 1.0, 1.0, 1.0, 1.0
```

Validation at build time requires `type: 1dof | 2dof`, exactly two distinct motor indices for a `2dof` block, and no motor claimed by two blocks. Only the coupled pairs supported by `ActuatorAssembly` are accepted:

| `CouplingMask` bit | Coupled motor pair | Description |
|---|:---:|---|
| `0x01` | `(0, 1)` | One 2-DOF differential joint on motors 0 and 1 |
| `0x02` | `(2, 3)` | One 2-DOF differential joint on motors 2 and 3 |
| `0x04` | `(1, 2)` | One 2-DOF differential joint on motors 1 and 2 |
| `0x08` | `(0, 2)` | One 2-DOF differential joint on motors 0 and 2 (e.g. ankle + 1-DOF toe on motor 1) |
| `0x10` | `(0, 3)` | One 2-DOF differential joint on motors 0 and 3 |
| `0x20` | `(1, 3)` | One 2-DOF differential joint on motors 1 and 3 |

Any motor not claimed by an active bit runs as an independent `1dof` joint. All 6 unordered pairs on a 4-channel controller are supported, and any non-overlapping combination (such as `0x03` for `(0, 1) + (2, 3)`, `0x28` for `(0, 2) + (1, 3)`, or `0x14` for `(1, 2) + (0, 3)`) is valid. Overlapping bits are clamped in table priority order so no motor is claimed by two 2-DOF pairs. Register `0xE2` is reserved; `0xE3` (`CouplingMask`) is an R/W `u8` with default `0x00`.

`bare-bsp` and `bareFOC/build.rs` derive and emit `KINEMATICS_JOINT_COUNT`, `KINEMATICS_COUPLING_MASK`, `KINEMATICS_SENSOR_MAP`, and a per-joint `KINEMATICS_JOINTS` descriptor array (instance name, DOF, motors, sensors, transmission, gear ratio, `diff_matrix`, `linkage_lengths`, soft limits). The firmware seeds these at boot when NVM flash is blank; runtime writes update only the live `CouplingMask` register.

---

## 2. Dynamic Sensor Channel Routing (`TopologyConfig`)

Joint feedback sensors (encoders, resolvers, optical sensors) often differ in physical bus addresses or connector pinouts from motor inverter channels. The 5-byte `TopologyConfig` descriptor stores the sensor channel map and the active coupling mask:

```rust
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TopologyConfig {
    pub sensor_map: [u8; 4],     // sensor_map[motor_index] = sensor_pool_channel
    pub coupling_mask: u8,
}
```

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 2

[kinematics j1]
type: 1dof
motor: 1
sensor: 0

[kinematics wrist]
type: 2dof
motors: 2, 3
sensors: 1, 3
transmission: differential
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::assembly::ActuatorAssembly;

let mut assembly = ActuatorAssembly::<4, 4>::new();

// Couple motors (2, 3) as one 2-DOF wrist (bit 0x02)
assembly.set_coupling_mask(0x02);
assert_eq!(assembly.coupling_mask(), 0x02);

// Route sensor channel 2 to motor axis 0, and sensor channel 0 to motor axis 1
assembly.set_sensor_mapping(0, 2);
assembly.set_sensor_mapping(1, 0);

// Configure outer position loop setpoints (in radians)
assembly.set_joint_target(2, 1.5708); // Wrist pitch setpoint
assembly.set_joint_target(3, 0.7854); // Wrist roll setpoint

// Run synchronous step across all motors, sensors, and kinematics loops
assembly.step_all(&mut motors, &mut sensors, &clock);
```

`KX <mask>` in ASCII Commander and `servo.assembly.config.coupling_mask` over Fibre update the same register as MultiBus `0xE3`; master controllers use `FishyServoNode::set_coupling_mask(mask)` / `coupling_mask()`.

---

## 3. Assembly Telemetry Structures

`ActuatorAssembly` maintains continuous real-time state for each axis:
- `motors: [MotorAxisTelemetry; M]`: Target setpoint, measured current, rotor shaft angle, shaft velocity, assigned sensor channel, and velocity limit.
- `joints: [JointTelemetry; M]`: Target position setpoint, present position, present velocity, gear ratio, backlash amplitude, and outer PID gains ($K_p, K_i, K_d$).
- `calib: CalibTelemetry`: Command ID, state machine phase, completion percentage progress (0..100%), and non-volatile flash status.
