---
layout: default
title: "Calibration"
nav_order: 3
parent: "Kinematics"
permalink: /kinematics/auto_calibration/
---

# Calibration

## 1. Sensorless Homing & Limit Discovery (`AutonomousCalibrator`)

BareFOC provides both **single-sided stall homing** (`home_to_limit`) and **full-range limit discovery** (`discover_limits` / `calibrate`) without requiring physical limit switches. The calibrator drives the actuator at `±sweep_velocity` under a low `probe_limit` until rotor velocity remains below `stall_vel_threshold` for `stall_confirm_samples` consecutive samples.

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> FindMinEndstop : start_calibration() / home_to_limit()
    FindMinEndstop --> FindMinEndstop : Probe at safe velocity with current limit
    FindMinEndstop --> MinStallDetected : Rotor stall confirmed (N samples)
    MinStallDetected --> FindMaxEndstop : Sweep forward toward hard stop
    FindMaxEndstop --> MaxStallDetected : Rotor stall confirmed (N samples)
    MaxStallDetected --> MonotonicityCheck : Validate discovered travel range
    MonotonicityCheck --> BuildLUT : Uniform N-point discretization
    BuildLUT --> Completed : Write FlashCalibrationData (CRC32 verified)
    Completed --> [*]
```

**barefoc.cfg:**

```ini
[safety]
max_voltage: 12.0
max_current: 2.0

[defaults]
voltage_limit: 1.5
velocity_limit: 1.0

[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::calibration::{AutonomousCalibrator, CalibrationConfig};

let config = CalibrationConfig {
    sweep_velocity: 1.0,           // 1.0 rad/s safe search speed
    probe_limit: 1.5,              // Low torque/voltage limit during stall probe
    stall_vel_threshold: 0.05,     // < 0.05 rad/s considered stalled
    stall_confirm_samples: 50,     // 50 consecutive ticks to confirm endstop
    timeout_us: 10_000_000,        // 10s timeout
};

let mut calibrator = AutonomousCalibrator::new(config);

// 1. Single-sided sensorless homing toward negative hard stop (-1.0) or positive (+1.0)
let home_angle = calibrator.home_to_limit(&mut motor, &clock, -1.0)?;

// 2. Or discover both [mot_min, mot_max] endstops
let (mot_min, mot_max) = calibrator.discover_limits(&mut motor, &clock)?;

// 3. Or run full calibration with LUT generation (e.g., 65 points)
let result = calibrator.calibrate::<_, _, _, 65>(&mut motor, &mut joint_sensor, &clock)?;
let calibrated_lut = result.lut;
```

---

## 1b. Autonomous 2-DOF Calibration, Freedrive Trace & One-Time Homing (`Autonomous2DCalibrator`)

Coupled 2-DOF joints (gimbals, differential wrists, tendon linkages) have non-rectangular, often asymmetric workspaces. When `kinematics-2dof` is enabled (gated to multi-motor FPU-class boards with `N_MOTORS >= 2` or explicit `type: 2dof`), `Autonomous2DCalibrator<K>` discovers and persists a polar `BoundaryLut2D<K>` (`K = 16`):

- **Perimeter Envelope Sweep + Empirical Jacobian (`start_perimeter_sweep` / `step_perimeter_sweep`):** Triggered by `CalibCommand::StartAutonomous2D` (`9`) in the `dc` runner. Phase A sweeps a rotating voltage/drive vector $0^\circ \to 360^\circ$ at `probe_limit` to trace the true physical boundary regardless of boot pose or unknown `diff_matrix`, computes the geometric polygon centroid `center`, and conservatively min-bins perimeter hits into `BoundaryLut2D<K>` (`r_max[0..K]`). Phase B moves toward `center`, runs two orthogonal motor nudges to measure the empirical $2 \times 2$ `diff_matrix`, and performs a radial unbind pass (`UnbindPullIn` + `UnbindProbe`) for any skipped or bound sectors (falling back conservatively to the minimum of neighboring populated sectors).
- **Continuous & Center-Anchored `±π` Unwrapping (`Unwrap2D`):** `Unwrap2D::update` unwraps `atan2f`-based 2-DOF joint sensors continuously across `±π` during calibration. Once `BoundaryLut2D::fits_within_pi()` is `true` (all `r_max[k] < π - 0.1`), `Unwrap2D::update_anchored(raw, center)` resolves each sample statelessly onto the unique `2π` branch closest to `center` (`center + wrap_pi(raw - center)`), preventing single-tick glitches or boot poses across `±π` from latching a `±2π` offset.
- **Star-Ray Probing (`run_star_scan` / `start_star_scan` + `step_star_scan`):** Discovers the workspace centroid ($\pm\alpha$, $\pm\beta$ stall probing), then probes $K$ radial rays $\phi_k = 2\pi k / K$ from `center` to populate `r_max[k]`.
- **Freedrive "Teach & Trace" (`start_freedrive` / `sample_freedrive` / `finish_freedrive`):** Puts the coupled motor pair in coast/disabled mode and bins manually traced perimeter angles into `r_max[k]`, updating `Calib2DRayProgress` (`0..=16`) with the count of populated sectors. Send `CalibCommand::SaveFlash` (`7`) to finalize and persist.
- **Coupling Mask Pair Resolution:** In the `dc` runner, `Autonomous2DCalibrator<16>` resolves the active coupled pair from `CouplingMask` (`COUPLING_PAIRS`), including non-adjacent pairs such as `(0, 2)` (`0x08` on FishyServo).
- **One-Time Calibration (`HomingMode::AbsoluteOnce` vs. `HomingMode::CornerAtBoot`):**
  - If `Sensor2D` is present or both motors travel $< 2\pi$ rad, `AbsoluteOnce` recovers the absolute pose on boot with zero homing motion (`recover_absolute_once` via `wrap_pi` around saved `m_zero`).
  - For geared multi-turn joints without `Sensor2D`, `CornerAtBoot` executes a two-stage orthogonal-hold corner homing sequence (`home_corner_two_stage`) to the calibrated stop vertex.
- **MultiBus / Commander & Persistence:** Trigger via `CalibCommand::StartAutonomous2D` (`9` / `KC 2d`) or `CalibCommand::StartFreedrive2D` (`10` / `KC trace`); inspect/edit `BoundaryEnabled`..`Calib2DRayProgress` (`0xD2..=0xD9`). On completion, `CalibCommand` resets to `0`, the in-memory `BoundaryLut2D<16>` clamps 2-DOF joint targets, and `SAVE_CONFIG_REQUESTED` persists the calibrated boundary to flash NVM.

---

## 2. Interactive Homing & Backlash Measurement (`InteractiveCalibrator`)

When an operator or host script positions the mechanism manually (or commands jogs via Commander / MultiBus), `InteractiveCalibrator` provides step-by-step limit locking (`calib min`, `calib max`, `calib sweep`), zero-offset homing (`step_homing`), and backlash deadband measurement (`step_backlash`):

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 10.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::calibration::InteractiveCalibrator;

let mut inter = InteractiveCalibrator::new();

// Lock current motor angle as the home zero reference (updates FlashCalibrationData.zero_offset + CRC32)
let home = inter.step_homing(current_motor_angle);

// Or run interactive CLI commands ("calib start", "calib min", "calib max", "calib sweep")
inter.process_command("calib min", current_motor_angle)?;
```

---

## 3. Calibration Persistence (`FlashCalibrationData`)

Calibration results, kinematic parameters, and the multi-axis sensor routing / coupling mask are packed into a 64-byte quadword-aligned binary header (`FlashCalibrationData`). For the underlying power-loss-resilient flash driver and sector layout, see [Flash Configuration Persistence](/platforms/flash_storage/).

```rust
#[repr(C, align(64))]
pub struct FlashCalibrationData {
    pub magic: u32,               // Magic signature: 0x4246_4F43 ("BFOC")
    pub version: u16,             // Format version (2)
    pub flags: u16,               // Feature flags
    pub gear_ratio: f32,          // Nominal gear ratio
    pub zero_offset: f32,         // Rotor zero offset (rad)
    pub backlash_delta: f32,      // Measured backlash half-deadband (rad)
    pub torsional_stiffness: f32, // Torsional gear stiffness (Nm/rad)
    pub joint_min: f32,           // Discovered minimum joint angle (rad)
    pub joint_max: f32,           // Discovered maximum joint angle (rad)
    pub lut_mot_min: f32,         // LUT range minimum motor angle (rad)
    pub lut_mot_max: f32,         // LUT range maximum motor angle (rad)
    pub lut_points: u16,          // Number of points in LUT table
    pub topology: TopologyConfig, // 5-byte sensor routing map + coupling mask
    pub reserved: [u8; 13],       // Quadword alignment padding
    pub checksum: u32,            // IEEE 802.3 CRC32 checksum over preceding 60 bytes
}
```

### Flash Memory Layout Reference

| Byte Offset | Field Name | Data Type | Purpose |
|:---:|---|---|---|
| `0x00` – `0x03` | `magic` | `u32` | Magic identification word (`0x4246_4F43` / `"BFOC"`) |
| `0x04` – `0x05` | `version` | `u16` | Schema version identifier |
| `0x06` – `0x07` | `flags` | `u16` | Configuration flags (inverted, backlash active, compliance active) |
| `0x08` – `0x0B` | `gear_ratio` | `f32` | Kinematic reduction ratio |
| `0x0C` – `0x0F` | `zero_offset` | `f32` | Motor electrical/mechanical zero offset (rad) |
| `0x10` – `0x13` | `backlash_delta` | `f32` | Half-width of backlash hysteresis deadband (rad) |
| `0x14` – `0x17` | `torsional_stiffness` | `f32` | Torsional compliance $K_{\text{gear}}$ (Nm/rad) |
| `0x18` – `0x1F` | `joint_min`, `joint_max` | `f32`, `f32` | Calibrated mechanical travel limits (rad) |
| `0x20` – `0x27` | `lut_mot_min`, `lut_mot_max` | `f32`, `f32` | Non-linear LUT input range bounds |
| `0x28` – `0x29` | `lut_points` | `u16` | Number of discretized interpolation samples |
| `0x2A` – `0x2E` | `topology` | `TopologyConfig` | 5-byte sensor routing map (`[u8; 4]`) and coupling mask (`u8`) |
| `0x2F` – `0x3B` | `reserved` | `[u8; 13]` | Reserved padding for 64-byte alignment |
| `0x3C` – `0x3F` | `checksum` | `u32` | IEEE 802.3 CRC32 data integrity checksum over `0x00..=0x3B` |

### CRC32 Verification & Serialization APIs

Data integrity is protected with the standard IEEE 802.3 CRC32 polynomial (`0xEDB8_8320` reversed / `0x04C1_1DB7` forward), computed strictly over the 60 payload bytes (`0x00..=0x3B`).

**barefoc.cfg:**

```ini
[kinematics j0]
type: 1dof
motor: 0
sensor: 0
transmission: linear_gear
gear_ratio: 42.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::kinematics::calibration::storage::{FlashCalibrationData, save_to_flash, load_from_flash};

let mut data = FlashCalibrationData::default();
data.gear_ratio = 42.0;
data.backlash_delta = 0.003;

// Serialize to a 64-byte aligned block with automatically computed CRC32
let block: [u8; 64] = data.serialize_to_block();

// Restore and verify on boot
let restored = FlashCalibrationData::deserialize_from_block(&block)
    .expect("Flash calibration valid and CRC32 verified");

// Apply restored sensor routing, coupling mask, and kinematics directly to the assembly
assembly.load_from_flash(&restored);
```

---

## Applying a 2-DOF Calibration Result (`apply_calib2d_result`)

`Autonomous2DCalibrator` returns a `Calib2DResult<K>` (boundary LUT, homing mode, `m_zero`, corner geometry, travel, optional empirical differential matrix). `barefoc_core::motor::dc::commissioning::apply_calib2d_result` commits it to the portable state without touching hardware:

```rust,no_run
use barefoc_core::motor::dc::commissioning::apply_calib2d_result;

let applied = apply_calib2d_result(&mut dc_runner_state, &mut boundary_lut, &result);
for (idx, target) in applied.joint_targets.iter().enumerate() {
    assembly.set_joint_target(idx, *target);
}
if applied.request_flash_save {
    // Publish the flash-save request through the control table.
}
```

`DcRunnerState<..., KinematicsConfig<LUT_N>>` receives the boundary enable flag, homing mode, center, margin, per-ray radii, `m_zero`, corner azimuth/stop, and (when the result carries one) the differential matrix. Joint targets are set to the boundary center, `calib_2d_progress` saturates at `LUT_N`, and every pending `calib_cmd` is cleared. `Calib2DApply` reports the joint targets and whether the caller must request a flash save, keeping persistence a runner decision.

