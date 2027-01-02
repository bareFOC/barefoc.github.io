---
layout: default
title: "3D Sensors"
nav_order: 6
parent: "Sensors"
permalink: /sensors/3d_sensors/
---

# 3D Sensors

For high-resolution contactless 3D magnetic flux sensing and angle measurement—including **2-DOF spherical or joystick joints**, off-axis, and side-shaft geometries where a traditional end-of-shaft diametric disc magnet is impractical—`tmag-rs` provides a `#![no_std]` driver for the Texas Instruments **TMAG5273** 3D Hall-effect sensor.

- Measures magnetic flux density across all three spatial axes ($B_X, B_Y, B_Z$) in millitesla (mT).
- Supports **2-DOF joint sensing** from a single IC and axial magnet ($\text{Pitch} = \text{atan2}(B_X, B_Z)$, $\text{Roll} = \text{atan2}(B_Y, \sqrt{B_X^2 + B_Z^2})$), as well as 1-DOF rotary angles via `AxisConfig` (`XY`, `XZ`, or `YZ`).
- Provides zero-config I2C address auto-discovery (`0x35`, `0x22`, `0x78`, `0x44`), integrated CORDIC processing, optional I2C CRC-8 integrity, and 1-byte I2C read modes up to 20,000 samples per second.

---

## 2-DOF Spherical & Joystick Joint Sensing (`Bx, By, Bz`)

When an axially magnetized magnet is mounted inside a ball-and-socket or gimbal joint above a stationary TMAG5273, tilting the joint redirects the 3D magnetic flux vector $\vec{B} = (B_X, B_Y, B_Z)$ across all three Hall elements simultaneously. Reading the 3-axis vector recovers both pitch and roll without mechanical linkages.

<div class="bfoc-viz" data-viz="hall_3d_2dof_joint"></div>

---

## 1-DOF In-Plane Angle & `AxisConfig`

For single-axis rotary shafts (on-axis or side-shaft), select the active coordinate plane with `AxisConfig` so the integrated CORDIC computes the shaft angle in hardware:

| Variant | Active Plane | Angle Formula | Typical Mounting |
|---|---|---|---|
| `AxisConfig::XY` | $X$–$Y$ plane | $\theta = \text{atan2}(B_Y, B_X)$ | On-axis diametric magnet above IC |
| `AxisConfig::XZ` | $X$–$Z$ plane | $\theta = \text{atan2}(B_Z, B_X)$ | Side-shaft / radial-offset magnet |
| `AxisConfig::YZ` | $Y$–$Z$ plane | $\theta = \text{atan2}(B_Z, B_Y)$ | Orthogonal side-shaft / linear-rotary |

<div class="bfoc-viz" data-viz="hall_3d_tmag"></div>

---

## Configuration & Usage (`tmag-rs`)

**`barefoc.cfg`:**

```ini
[communication sensor_bus]
protocol: i2c
role: master
scl_pin: PB6
sda_pin: PB7
# peripheral omitted: resolved to I2Cx; set `peripheral: I2C1` to override

[sensor rotor]
type: tmag5273
bus: sensor_bus
motor: 0
```

**Rust (`barefoc-core` + `tmag-rs`):**

```rust,no_run
use tmag_rs::{discover, discover_with_frequencies, CANDIDATE_FREQUENCIES_HZ, Tmag5273};
use tmag_rs::barefoc::Tmag5273Sensor;
use barefoc_core::traits::sensor::Sensor;

// 1. Auto-discover sensor address (0x35, 0x22, 0x78, 0x44) and silicon variant (A1..D2)
let (addr, variant) = discover(&mut i2c_bus).expect("TMAG5273 not found");

// 2. Initialize driver (with optional I2C CRC-8 integrity) and wrap with BareFOC Sensor adapter
let driver = Tmag5273::builder(i2c_bus, addr)
    .variant(variant)
    .crc_enabled(true) // Appends CRC-8 (poly 0x07, init 0xFF) on writes & verifies reads
    .build()
    .unwrap();
let mut sensor = Tmag5273Sensor::new(driver);

// Implements Sensor trait with zero heap allocation
sensor.update();
let shaft_angle = sensor.get_angle();
```

### Async DMA Reads (`Tmag5273SensorAsync`)

The driver also exposes a non-blocking path over `embedded-hal-async` I2C (`tmag-rs` feature `async`). `Tmag5273SensorAsync` caches the last angle/status so the synchronous `Sensor` trait methods never touch the bus; the DMA transaction is driven explicitly from an async task:

```rust,no_run
use tmag_rs::barefoc::Tmag5273SensorAsync;
use barefoc_core::traits::sensor::Sensor;

let mut sensor = Tmag5273SensorAsync::new(async_driver);

// One DMA read; wrap in embassy_time::with_timeout(...) to bound a wedged bus.
let angle = sensor.poll(&clock).await;
if sensor.consecutive_errors() >= 3 {
    // Escalate: recover the bus / reconfigure the device.
}
let cached = Sensor::get_sensor_angle(&sensor); // no bus I/O
```

`poll_magnetic()` performs the 6-byte 3D burst asynchronously, and `apply_sensor_config_async()` reconfigures the device over the async path.

When `crc_enabled` is `true`, `Tmag5273` verifies CRC-8 (`0x07` polynomial, `0xFF` init) on every 4-data-byte chunk across `read_register`, `read_registers` (including 6-byte `read_magnetic`), `read_stream`, and `read_angle` (in both standard 3-byte and 1-byte short-frame `OneByte16Bit` / `OneByte8Bit` read modes), returning `Error::CrcMismatch` on bus corruption so `Tmag5273Sensor` preserves its last valid angle.

### Temperature Compensation & Volatile Gain/Offset Calibration

`Tmag5273` and `Tmag5273Sensor` support magnetic temperature compensation (`MagneticTempCoefficient`: `None`, `NdBFe` 0.12%/°C, `Ceramic` 0.2%/°C) in `DEVICE_CONFIG_1[6:5]` and volatile gain/offset calibration (`GainChannel` in `SENSOR_CONFIG_2[5:4]`, `MAG_GAIN_CONFIG` `0x09`, `MAG_OFFSET_CONFIG_1` `0x0A`, `MAG_OFFSET_CONFIG_2` `0x0B`) for off-axis ellipse correction.

- **Builder & Reconfigure:** `.mag_tempco(...)`, `.gain_channel(...)`, `.mag_gain_config(...)`, `.mag_offset_1(...)`, `.mag_offset_2(...)`, and `reconfigure()` / `reconfigure_async()`.
- **Live Setters:** `set_mag_tempco()` / `set_mag_tempco_async()` and `set_gain_offset()` / `set_gain_offset_async()`.
- **Float Helpers:** `gain_config_from_factor(factor)` and `offset_config_from_mt(offset_mt, range_mt)`.
- **Discovery:** `discovery::CANDIDATE_FREQUENCIES_HZ` probes `[100_000, 500_000, 1_000_000]` Hz.
- **2-DOF Magnitude Guard & Live XYZ:** `MagneticField3D::plane_angles_guarded(min_magnitude_mt)` (default `1.0` mT) and `Tmag5273Sensor2D` hold the last valid $[\alpha, \beta]$ (`atan2f(x, z)`, `atan2f(y, z)`) when $\|\mathbf{B}\| < \text{min\_magnitude\_mt}$. In `dc` runner, 6-byte `(X, Y, Z)` bursts (`0x12..0x17`) update `SensorMagX`/`Y`/`Z`/`Norm` and compute guarded 2-DOF `JointAngleAlpha`/`JointAngleBeta` on the MCU.

### Scan Health Verification & `bareConfig` Badges

During an on-demand I2C scan (`CMD_SCAN_SENSORS`), a TMAG5273 that passes the one-shot `MANUF_ID` probe is immediately read twice consecutively across `X/Y/Z` and `CONV_STATUS` (`0x12..=0x18`). Each 3-byte compact scan record (`[sensor_type, bus_addr_or_cs, freq_and_flags]`) packs a 2-bit health flag in bits `6..=7` of byte 2 (leaving byte 0, byte 1, and `0..=4` frequency codes intact for healthy sensors):

| Flag | Bits `[7:6]` | `bareConfig` Badge | Meaning |
|---|---|---|---|
| `SCAN_FLAG_LIVE` | `00` | **Live** (green) | Consecutive reads succeeded with non-zero magnetic flux. |
| `SCAN_FLAG_ZERO_FIELD` | `01` | **Zero Field / Fault** (amber) | Sensor responded, but both reads returned all-zero `[X, Y, Z]` (e.g. Standby/brownout reset, missing magnet, or CRC/fault error). |
| `SCAN_FLAG_UNRESPONSIVE` | `10` | **NACK / Unresponsive** (red) | Initial probe succeeded, but follow-up consecutive reads failed (NACK / bus error). |

Flagged sensors remain listed in the scan results and on `bareConfig` sensor cards (with hover tooltips pointing to cold power cycle, wiring, and raw I2C proxy checks at `0x03D4..=0x03E3`) instead of vanishing silently.

### Fault Recovery (Brownout / Bus Wedge)

A TMAG5273 brownout (POR) resets all device registers to defaults (standby mode, CRC off) while the driver's cached `Config` desyncs — reads then succeed with zero-valued conversions forever unless the configuration is rewritten.

- **Blocking path:** `UniversalSensor::recover()` (in `barefoc-drivers::universal_sensor`) rewrites the cached configuration via `Tmag5273::reconfigure()`, followed by `apply_sensor_config(last_sensor_cfg)` and `set_mag_range(mag_range)`.
- **Async DMA path:** `UniversalSensorAsync::recover_async(cfg, angle_plane, mag_range)` (in `barefoc-drivers::universal_sensor`) rewrites `DEVICE_CONFIG_1/2`, `SENSOR_CONFIG_1/2`, `OPERATING_MODE = ContinuousMeasure`, `MAG_CH_EN = XYZ`, the active CORDIC `angle_plane`, and the per-slot magnetic range (`XY_RANGE`, `Z_RANGE`) via `Tmag5273::reconfigure_async()`.

### Per-Slot Magnetic Measurement Range (`MB_SENSOR_MAG_RANGES`, `0x036C`)

Each TMAG5273 slot (`S0..S3`) has an independent 1-byte range register mirroring `SENSOR_CONFIG_2` (`0x03`) bits `[1:0]`:

- **MultiBus address:** `0x036C..=0x036F` (4 bytes `[S0, S1, S2, S3]`)
- **ControlTable / NVM offset:** `0x34..=0x37` (`REG_SENSOR0..3_MAG_RANGE`)
- **Bit layout:**
  - Bit 0 (`0x01`): `Z_RANGE` (`0` = `Range::Low` high-sensitivity, `1` = `Range::High` wide-range)
  - Bit 1 (`0x02`): `X_Y_RANGE` (`0` = `Range::Low` high-sensitivity, `1` = `Range::High` wide-range)
  - Bits `[7:2]`: reserved (`0` on write; masked `& 0x03` on read)
- **Default:** `0x03` (`XY=High, Z=High`). Erased Flash (`0xFF & 0x03 == 0x03`) safely defaults to High/High.
- **Full-scale ranges by chip variant:**
  - **V1 (`A1/B1/C1/D1`):** `Range::Low = ±40 mT`, `Range::High = ±80 mT`
  - **V2 (`A2/B2/C2/D2`):** `Range::Low = ±133 mT`, `Range::High = ±266 mT`

`UniversalSensorAsync::build_from_control_table_async` reads `DEVICE_ID` (`0x0D`) asynchronously at boot/hot-rebind so V1 vs V2 `|B|` mT scaling is exact on both silicon variants.

The DC runner (`bareFOC/src/runners/foc.rs`) invokes the matching recovery helper (after `SensorBusControl::recover_bus()`) for each populated slot when `consecutive_errors() >= 3 || mag_xyz[i][3] == 0.0`, staggered by `i * 32` ticks and rate-limited to ~1/s per slot (`& 0x3FF == 0`). When all motors are disarmed, changing sensor type, bus address, or `REG_SENSOR_MAP` (`0x0378`) also hot-rebinds the affected slot(s) live without a power cycle. See `reports/archives/tmag_lockup_investigation.md` for the full audit.

---

## 1D Sensor Linearization LUT (`SensorLut1D<N>`)

Off-axis and side-shaft TMAG5273 installations exhibit systematic harmonic angular distortion (often several degrees peak-to-peak) beyond what volatile chip gain/offset registers can remove. `barefoc-core` provides a `#![no_std]` piecewise-linear lookup table, **`SensorLut1D<const N: usize>`** (in `barefoc-core/src/sensors/lut.rs`), applied directly to the raw sensor angle before `zero_offset`.

### Features & API (`barefoc-core/src/sensors/lut.rs`)

- **Fixed-capacity, zero-heap storage:** Default MultiBus table uses `N = 16` knots of `(raw_rad, mech_rad)` pairs.
- **Periodic or bounded interpolation:** Controlled by `wrap_2pi`:
  - `wrap_2pi = true` (default for continuous rotary shafts): wraps across the $0 / 2\pi$ seam so the last knot interpolates cleanly back to the first knot.
  - `wrap_2pi = false` (for bounded hinges/joints): clamps or linearly evaluates within the calibrated endpoint range.
- **Runtime register interface:** Exposed per motor via MultiBus extension registers `0x03C0..=0x03CF` (see [Multibus — 1D Sensor Linearization LUT](/communication/multibus/#1d-sensor-linearization-lut-0x03c00x03cf)).

### Flash NVM Persistence (`SLUT` Binary Codec)

LUT tables are serialized in Sector 14/15 non-volatile storage alongside motor calibration using the compact **`SLUT`** tagged binary codec:

- Written when the host commits configuration (`MB_SAVE_CONFIG = 0x55` at `0x0370` or **Save NVM** in `bareConfig`).
- Reloaded automatically on boot so linearized angle feedback is immediately active without host intervention.
- Corrupted, erased (`0xFF`), or mismatched records safely fall back to disabled pass-through (`len = 0`, `enabled = false`).

### Off-Axis TMAG5273 Calibration Workflow

1. **Select motor, plane & range:** Set `MB_MOTOR_SELECT` (`0x0158`), configure the active CORDIC plane (`XY`, `YZ`, or `XZ` via `MB_SENSOR_ANGLE_PLANES` at `0x0368`), and optionally tune per-slot sensitivity via `MB_SENSOR_MAG_RANGES` (`0x036C`).
2. **Clear existing table:** Write `0x01` to `MB_SENSOR_LUT_CTRL` (`0x03C0`) so calibration reads uncompensated angles.
3. **Collect knots:** Move the shaft/joint to evenly spaced reference positions (e.g. 8–16 points around a full revolution for `wrap_2pi`, or across the travel arc for bounded joints). At each point:
   - Read **`MB_RAW_ANGLE`** (`0x03CC`) — or click **Capture Raw** in `bareConfig` Studio.
   - Enter the true mechanical angle (`MB_SENSOR_LUT_MECH`, `0x03C8`).
   - Select the knot index (`MB_SENSOR_LUT_INDEX`, `0x03C3`) and commit with **`MB_SENSOR_LUT_CTRL = 0x02`** (**Commit Knot**).
4. **Enable & verify:** Write `0x03` to `MB_SENSOR_LUT_CTRL` (`0x03C0`) (and `0x05`/`0x06` for `2π Wrap` / `Bounded`). Confirm the plotted `(raw°, mech°)` curve in `bareConfig` smoothly corrects deviations from the `y = x` reference line and that **Linearized Angle** matches true mechanical position.
5. **Persist to Flash:** Write `0x55` to `MB_SAVE_CONFIG` (`0x0370`) (**Save NVM**).

### Automated Time-Based 1-DOF Sweep Workflow

For bounded hard-stop joints with steep off-axis Hall distortion, BareFOC also provides an automated constant-voltage forward/reverse sweep calibration that fits `5..=16` uniform knots and cancels symmetric backlash and filter/I2C lag:

- **Core API (`barefoc-core/src/sensors/lut.rs`, `#![no_std]` + `libm`):**
  - `SensorLut1D::fit_uniform_knots(samples, mech_min, mech_max, knot_count)`
  - `fit_1dof_lut_from_sweeps::<N>(fwd_t, fwd_raw, rev_t, rev_raw, &SweepLutConfig)` returning `(SensorLut1D<N>, SweepLutDiagnostics)` or `SweepLutError` (handles reversed polarity, sequential `2π` unwrapping, leg asymmetry, excessive hysteresis, non-monotonicity, and NaN/Inf guards).
- **Host Service (`bareConfig/crates/core/src/services/host_calib.rs`):**
  - `run_host_calib_1dof_lut(session, actor, &HostCalib1DLutConfig)` widens soft limits to `[-100, +100]` rad during the sweep, clears/disables the existing LUT, performs `-V` home → `+V` forward → `-V` reverse sweeps, **always disarms immediately before post-processing**, trims breakaway stiction/endstop dwell via `trim_sweep_leg`, uploads knots via `MB_SENSOR_LUT_{INDEX, RAW, MECH, CTRL=0x02}`, enables (`0x03`), verifies `LEN` & `FLAGS`, and optionally applies soft limits and saves NVM (`MB_SAVE_CONFIG = 0x55`).
- **MCP Tool (`bareconfig-mcp`):** `bareconfig_host_calibrate_1dof_lut` (requires `motor_slot`, `mech_min_deg`, `mech_max_deg`; optional `knot_count` `5..=16`, `probe_voltage_v`, sweep/guard thresholds, `apply_limits`, `save_nvm`).
- **GUI (`bareconfig-gui`):** In **1D Sensor Linearization LUT**, enter **Min (°)**, **Max (°)**, and **Knots** (`5..=16`), then click **Auto 1-DOF LUT Sweep**.

[Back to Sensors](/sensors/){: .btn .btn-docs } [Magnetic Encoders](/sensors/magnetic_sensors/){: .btn .btn-docs }
