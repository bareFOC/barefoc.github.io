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

### Fault Recovery (Brownout / Bus Wedge)

A TMAG5273 brownout (POR) resets all device registers to defaults (standby mode, CRC off) while the driver's cached `Config` desyncs — reads then succeed with zero-valued conversions forever unless the configuration is rewritten. `UniversalSensor::recover()` (in `barefoc-drivers::universal_sensor`) rewrites the cached configuration via `Tmag5273::reconfigure()` for the TMAG variant and returns `false` for other sensor types. The DC runner (`bareFOC/src/runners/foc.rs`) invokes it (after `SensorBusControl::recover_bus()`) when persistent read errors are detected or the magnetic field norm is exactly zero, rate-limited to ~1/s. See `reports/archives/tmag_lockup_investigation.md` for the full audit.

[Back to Sensors](/sensors/){: .btn .btn-docs } [Magnetic Encoders](/sensors/magnetic_sensors/){: .btn .btn-docs }
