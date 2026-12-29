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

- **Break-Free Chord Perimeter Sweep + Empirical Jacobian (`start_perimeter_sweep` / `step_perimeter_sweep`):** Triggered by `CalibCommand::StartAutonomous2D` (`9`) in the `dc` runner. `step_perimeter_sweep` takes the measured motor-current pair and per-motor active current limits in addition to the joint pose, and runs five phases from any start pose (centre, interior, boundary, or corner) without requiring a pre-existing inverse Jacobian:
  1. **`SeekEdge` (progress 0–10):** a rotating drive vector `(lim·cos θ, lim·sin θ)` at full `probe_limit`. Taps firing before joint excursion reaches $\varepsilon_{move} = 0.04\ \text{rad}$ from the start pose are blocked-cone samples only; rotation continues. First sustained excursion freezes the drive direction $\theta_{freeze}$. A full revolution with excursion $< \varepsilon_{move}$ aborts as a seized joint: the runner returns an error, produces no result, and the previously persisted calibration is retained.
  2. **`ChordDrive` ×2 (10–30):** two full wall-to-wall chords — along $\theta_{freeze}$, then $\theta_{freeze} + 90^\circ$. Each chord drives to a tap in $+$ direction ($E_{far}$), back to a tap in $-$ direction ($E_{near}$), then returns until the projection $\langle j - E_{near}, E_{far} - E_{near} \rangle \ge \tfrac{1}{2}\lVert E_{far} - E_{near} \rVert^2$ (tap or timeout also stops the return). The second chord midpoint is the centre seed, interior in both axes; both chord drive vectors and joint displacements are recorded for handedness checks.
  3. **`Nudge` (30–45):** always-on balanced bidirectional differential pairs at the seed centre (including when a `Sensor2D` is present). For each direction $u_a \in \{(+d, +d), (+d, -d)\}$ with $d = 0.8 \cdot \text{lim}$ and leg time $t = 100\ \text{ms}$: preload $+u_a \cdot t/2$, measure $-u_a \cdot t$ ($\Delta j_-$), measure $+u_a \cdot t$ ($\Delta j_+$), open-loop return $-u_a \cdot t/2$. The pair difference $\Delta j_a = \Delta j_+ - \Delta j_-$ cancels constant gravity/cable bias, and $T = \frac{1}{4td}[\Delta j_1 + \Delta j_2,\ \Delta j_1 - \Delta j_2]$ (columns) uses the locked convention of $2tu$ drive units per leg set ($T$ in rad per drive-unit·s). Measured legs are tap-guarded: a clipped leg aborts early, the full set retries once at $0.5\times$ duration, and a still-clipped direction falls back to its unclipped single-ended leg.
  4. **`StarPullIn` / `StarProbe` (45–85):** per-sector radial probes from the seed centre. Each probe drives outward along azimuth $\phi_k$ via $T^{-1}$ (max-component normalised to `probe_limit`), preceded by a timed open-loop retreat. Taps are binned by **measured** azimuth $\operatorname{atan2}(j_y - C_y, j_x - C_x)$, not by target sector. Sector radii are min-binned within a pass and **overwritten** across passes, so a friction-spike false tap is recovered by the refine pass; the safety `margin` is applied once at finalization, and unvisited sectors fall back to the minimum of their nearest populated neighbours.
  5. **Recentre (85–100):** the centroid of the pass tap points is interior-checked; if it shifted by more than `margin` (or any sector is unvisited), one additional star pass runs from the refined centre (two passes maximum), overwriting radii. Finalization (`finalize_perimeter_sweep`) is unchanged: `BoundaryLut2D` + margin, `sharpest_corner()`, travel, homing mode, and `m_zero`.

  **Tap detection** combines two conjuncts, blanked for 50 ms at each drive-step start and sustained for a confirm count (50 ticks current-assisted, 120 angle-only; `stall_confirm_samples` acts as an upper-bound override):
  - *Velocity:* a 32-tick decimated pose difference from a ring buffer, $|v_j| < v_{low}$ with $v_{low} = \max(\text{stall\_vel\_threshold},\ 4\sigma_\theta / 0.032)$; $\sigma_\theta$ is the `angle_noise_sigma` config field (bench-measured resting angle RMS).
  - *Current (when sense is available):* the per-axis-normalised vector norm $\sum_k (I_k / I_{lim,k})^2 > \text{tap\_frac}^2 \sum_k (u_k / u_{max,k})^2$ with $\text{tap\_frac} = 0.75$ referenced to the active phase limits. Without current sense (zero limits passed by the runner) only the velocity conjunct applies.

  **Jacobian conditioning gate:** with $\rho(T) = |\det T| / \lVert T \rVert_F^2$, calibration finalizes normally for $\rho \ge 0.08$, finalizes with `Calib2DResult.degraded = true` for $0.03 \le \rho < 0.08$, and — after the single halved-duration retry — aborts without writing flash below $\rho = 0.03$ or when either chord handedness check fails, $\operatorname{dot}(T \cdot u_{chord,k}, \Delta j_{chord,k}) \le 0$. No default substitute matrix is ever persisted. Cmd-9 wire semantics, register offsets, the finalize/apply/save flow, and Freedrive (`10`) are unchanged; previously saved calibrations remain valid.
```mermaid
stateDiagram-v2
    [*] --> SeekEdge : cmd 9 from any start pose
    SeekEdge --> ChordDrive : excursion >= 0.04 rad (freeze theta)
    SeekEdge --> Idle : full revolution, no excursion (seized, no result)
    ChordDrive --> ChordDrive : chord 1 midpoint, rotate +90 deg
    ChordDrive --> Nudge : chord 2 midpoint = centre seed
    Nudge --> StarPullIn : rho gate + handedness pass
    Nudge --> Nudge : clipped leg / marginal rho (one 0.5x retry)
    Nudge --> Idle : gate fail (no result, flash untouched)
    StarPullIn --> StarProbe : timed retreat done
    StarProbe --> StarPullIn : measured-azimuth tap, next sector
    StarProbe --> StarPullIn : recentre pass (shift > margin / unvisited, cap 2 passes)
    StarProbe --> [*] : finalize BoundaryLut2D + save
```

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

---

## 2-DOF Calibration Orchestration (`DcCalib2DRuntime` & `DcCalib2DHost`)

Under `#[cfg(feature = "kinematics-2dof")]`, `barefoc_core::motor::dc::commissioning` also owns the `#![no_std]` 2-DOF calibration orchestration state machine so firmware runners remain thin wrappers:

- **`DcCalib2DConfig`** — centralizes DC (`TMAG5273` under PWM EMI: `stall_confirm_samples = 120`, `stall_vel_threshold = Some(0.35)`) vs. FOC (`stall_confirm_samples = 150`, default threshold) sweep presets via `for_motor_kind(is_dc)`.
- **`DcCalib2DEnv`** — carries board-level calibration inputs (`is_dc`, `calib_max_current_a`, `calib_max_voltage_v`, `coupling_mask`).
- **`DcCalib2DHost<const LUT_N: usize>`** — narrow side-effect trait mirroring `SensorlessBenchIo`. Runners implement only `has_current_sense`, `on_sweep_started`, `on_freedrive_started`, `on_rays_progress`, `on_pair_aborted`, `on_pair_zero_targets`, `on_apply_result`, `on_restore_motor`, `clear_all_calib_cmds`, `request_rw_sync`, `request_flash_save`, and `log`.
- **`DcCalib2DRuntime`** — tracks the active coupled pair, sensor mode, saved pre-probe controller modes, ray-count dirty gating, and freedrive travel envelope, and exposes:
  - `handle_commands(...)` — dispatches `StartPerimeterSweep`, `StartFreedrive`, `Abort` / `Reset`, and `FinishFreedrive`.
  - `abort_on_disable_if_needed(...)` — aborts an active scan/sweep when either pair member is disabled.
  - `step_active(...)` — drives `step_perimeter_sweep` (`Ok(None)` / `Ok(Some)` / `Err`) or `sample_freedrive`, handles `Unwrap2D` anchoring when `fits_within_pi()`, and forwards non-pair motors via `non_pair_motor_target`.
- **`abort_2dof_pair(...)`** — restores both pair members from probe mode and clears enable/progress/command state locally and via `DcCalib2DHost`.

---

## Pass 6 Thin-Wrapper Helpers (`barefoc-stm32` & `barefoc-core`)

Pass 6 extracted the remaining reusable STM32H5 bus-target glue and non-RT motor-task orchestration helpers into library crates:

- **`barefoc_stm32::stm32h5::bus_target_glue`** (gated behind `#[cfg(all(feature = "embassy-stm32", feature = "_stm32h5", feature = "multibus"))]`)
  - `service_i3c2_target_isr` / `I3c2WatchdogState` — bounded 16-iteration `I3C2` ISR drain loop, stuck-SDA (`> 50 ms`) `RCC_APB3RSTR` recovery, and `>= 150 ms` idle-ISR soft recovery.
  - `service_i2c2_target_isr` / `service_i2c2_deferred_write` / `I2c2WatchdogState` — P0 `I2C2` byte-pump ISR drain with multi-byte write deferral to `TIM7` (P1) and 1 ms stuck-bus recovery polling.
- **`barefoc_core::motor::dc::commissioning`**
  - `BootSeedDefaults`, `BootConfigDecision`, `evaluate_boot_config`, and `apply_blank_nvm_defaults` — pure cold-boot NVM validation, blank-sector detection, 3-tier node-ID persistence gating, and default kinematics seeding.
- **`barefoc_core::sensors::discovery`**
  - `dispatch_on_demand_scan` — disarmed-gated on-demand I²C scan with automatic bus-frequency restore (`400_000` Hz fallback).
  - `resolve_sensor_proxy_dma_status` — maps arming state to `SENSOR_PROXY_STATUS_MOTORS_ARMED` / `SENSOR_PROXY_STATUS_UNSUPPORTED_BUS`.
- **`barefoc_core::common::diagnostics`**
  - `RawHilTelemetry::pack` — wrap-safe `sample_loop_us` saturation (`u16::MAX`) and `NaN` phase-current fallback for raw HIL telemetry publishing.


