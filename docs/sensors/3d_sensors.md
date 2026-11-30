---
layout: default
title: "3D Sensors"
nav_order: 6
parent: "Sensors & Encoders"
permalink: /sensors/3d_sensors/
---

# 3D Magnetic Flux Sensors (`tmag-rs`)

For high-resolution contactless angle measurement—including off-axis, side-shaft, and 2-DOF spherical or joystick geometries where a traditional end-of-shaft diametric disc magnet is impractical—`tmag-rs` provides a `#![no_std]` driver for the Texas Instruments **TMAG5273** 3D Hall-effect sensor.

- Measures magnetic flux density across all three spatial axes ($B_X, B_Y, B_Z$) in millitesla (mT).
- Computes in-plane angle using coordinate arc-tangents selected via `AxisConfig` (`XY`, `XZ`, or `YZ`), e.g. $\theta = \text{atan2}(B_Y, B_X)$.
- Supports ultra-fast 1-byte I2C read modes delivering up to 20,000 samples per second, plus programmable I2C addresses (`0x35`, `0x22`, `0x78`, `0x44`) for multi-sensor chains.

<div class="bfoc-viz" data-viz="hall_3d_tmag"></div>

---

## Axis Plane Selection (`AxisConfig`)

| Variant | Active Plane | Angle Formula | Typical Mounting |
|---|---|---|---|
| `AxisConfig::XY` | $X$–$Y$ plane | $\theta = \text{atan2}(B_Y, B_X)$ | On-axis diametric magnet above IC |
| `AxisConfig::XZ` | $X$–$Z$ plane | $\theta = \text{atan2}(B_Z, B_X)$ | Side-shaft / radial-offset magnet |
| `AxisConfig::YZ` | $Y$–$Z$ plane | $\theta = \text{atan2}(B_Z, B_Y)$ | Orthogonal side-shaft / linear-rotary |

---

## Configuration & Usage

**barefoc.cfg:**

```ini
[communication i2c1]
role: master
scl_pin: PB6
sda_pin: PB7

[sensor rotor]
type: tmag5273
bus: i2c1
motor: 0
```

**Rust (`barefoc-core` + `tmag-rs`):**

```rust,no_run
use tmag_rs::{TMAG5273, AxisConfig, SamplingRate};
use barefoc_core::traits::sensor::Sensor;

let mut tmag = TMAG5273::new(i2c_bus, AxisConfig::XY, SamplingRate::Sps10k);
tmag.init();

// Implements Sensor trait with zero heap allocation
tmag.update();
let shaft_angle = tmag.get_angle();
```
