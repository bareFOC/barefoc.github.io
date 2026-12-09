---
layout: default
title: "Magnetic Encoders"
nav_order: 3
parent: "Sensors"
permalink: /sensors/magnetic_sensors/
---

# Magnetic Encoders

Magnetic angle sensors measure the orientation of a diametrically magnetized disc attached to the motor shaft. They provide absolute position across power cycles and withstand vibration and dust.

<div class="bfoc-viz" data-viz="magnetic_encoder_3d"></div>

<svg viewBox="0 0 640 190" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Diametric magnetic encoder acquisition and interface pipeline into BareFOC Sensor trait" style="max-width: 100%; height: auto; display: block; margin: 1rem 0;">
  <defs>
    <marker id="mag-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/>
    </marker>
    <marker id="mag-arrow-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981"/>
    </marker>
  </defs>
  <!-- Diametric Magnet -->
  <circle cx="62" cy="95" r="36" fill="none" stroke="#3b82f6" stroke-width="2"/>
  <line x1="62" y1="59" x2="62" y2="131" stroke="#64748b" stroke-width="1.5" stroke-dasharray="3 2"/>
  <text x="44" y="100" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="700" fill="#ef4444" text-anchor="middle">N</text>
  <text x="80" y="100" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="700" fill="#3b82f6" text-anchor="middle">S</text>
  <text x="62" y="149" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5" font-weight="600" fill="currentColor" text-anchor="middle">Diametric Disc</text>
  <!-- Flux / Air Gap -->
  <line x1="98" y1="95" x2="146" y2="95" stroke="#3b82f6" stroke-width="2" marker-end="url(#mag-arrow)"/>
  <text x="122" y="84" font-family="ui-monospace, monospace" font-size="9.5" fill="#64748b" text-anchor="middle">B(θ)</text>
  <!-- Sensor IC -->
  <rect x="152" y="54" width="142" height="82" rx="6" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="223" y="78" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Hall / AMR Array</text>
  <text x="223" y="96" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" fill="currentColor" text-anchor="middle">+ AFE + CORDIC</text>
  <text x="223" y="116" font-family="ui-monospace, monospace" font-size="9.5" fill="#f59e0b" text-anchor="middle">12 to 16-bit θ_raw</text>
  <!-- Bus Branches -->
  <polyline fill="none" stroke="#3b82f6" stroke-width="1.8" points="294,95 322,95 322,42 346,42" marker-end="url(#mag-arrow)"/>
  <line x1="294" y1="95" x2="346" y2="95" stroke="#3b82f6" stroke-width="1.8" marker-end="url(#mag-arrow)"/>
  <polyline fill="none" stroke="#3b82f6" stroke-width="1.8" points="294,95 322,95 322,148 346,148" marker-end="url(#mag-arrow)"/>
  <!-- Interface Boxes -->
  <rect x="352" y="22" width="136" height="40" rx="5" fill="none" stroke="#3b82f6" stroke-width="1.8"/>
  <text x="420" y="39" font-family="ui-monospace, monospace" font-size="10.5" font-weight="600" fill="currentColor" text-anchor="middle">SSI / SPI</text>
  <text x="420" y="53" font-family="ui-sans-serif, system-ui, sans-serif" font-size="9.5" fill="#64748b" text-anchor="middle">MT6701, AS5047P</text>
  <rect x="352" y="75" width="136" height="40" rx="5" fill="none" stroke="#3b82f6" stroke-width="1.8"/>
  <text x="420" y="92" font-family="ui-monospace, monospace" font-size="10.5" font-weight="600" fill="currentColor" text-anchor="middle">I2C Bus</text>
  <text x="420" y="106" font-family="ui-sans-serif, system-ui, sans-serif" font-size="9.5" fill="#64748b" text-anchor="middle">AS5600, TMAG5273</text>
  <rect x="352" y="128" width="136" height="40" rx="5" fill="none" stroke="#3b82f6" stroke-width="1.8"/>
  <text x="420" y="145" font-family="ui-monospace, monospace" font-size="10.5" font-weight="600" fill="currentColor" text-anchor="middle">Analog / PWM</text>
  <text x="420" y="159" font-family="ui-sans-serif, system-ui, sans-serif" font-size="9.5" fill="#64748b" text-anchor="middle">ADC / Timer Capture</text>
  <!-- Merge to Sensor Trait -->
  <polyline fill="none" stroke="#10b981" stroke-width="1.8" points="488,42 510,42 510,95 524,95"/>
  <line x1="488" y1="95" x2="524" y2="95" stroke="#10b981" stroke-width="1.8" marker-end="url(#mag-arrow-g)"/>
  <polyline fill="none" stroke="#10b981" stroke-width="1.8" points="488,148 510,148 510,95 524,95"/>
  <!-- BareFOC Sensor Trait -->
  <rect x="530" y="58" width="98" height="74" rx="6" fill="none" stroke="#10b981" stroke-width="2"/>
  <text x="579" y="82" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700" fill="currentColor" text-anchor="middle">Sensor</text>
  <text x="579" y="99" font-family="ui-monospace, monospace" font-size="9.5" fill="#10b981" text-anchor="middle">get_angle()</text>
  <text x="579" y="114" font-family="ui-monospace, monospace" font-size="9.5" fill="#10b981" text-anchor="middle">get_velocity()</text>
</svg>

---

## Supported Magnetic Sensor Interfaces

BareFOC and `barefoc-drivers` provide ready-to-use drivers across all common digital interfaces:

| Sensor IC | Resolution | Interface | Driver Crate / Struct | Key Features |
|---|---|---|---|---|
| **AS5600** | 12-bit (4096 CPR) | I2C | `barefoc_drivers::encoders::AS5600` | Low cost, AGC magnet strength status |
| **AS5048A** | 14-bit (16384 CPR) | SPI | `barefoc_drivers::encoders::AS5048A` | Odd parity check, error flags |
| **AS5048B** | 14-bit (16384 CPR) | I2C | `barefoc_drivers::encoders::AS5048B` | Configurable I2C address pins |
| **AS5047P / AS5047D** | 14-bit (16384 CPR) | SPI | `barefoc_drivers::encoders::AS5047P` | DAEC dynamic angle error compensation up to 28,000 RPM |
| **MT6701** | 14-bit (16384 CPR) | SSI / SPI | `mt6xxx_rs::MT6701` | High-speed simplex SSI, hardware CRC-6 checking |
| **TMAG5273** | 16-bit (65536 CPR) | I2C | `tmag_rs::Tmag5273` | On-demand discovery (`0x35, 0x22, 0x78, 0x44`), CORDIC, 1-byte stream, 2-DOF plane angles |
| **Generic SSI** | 10–18 bit | SSI | `barefoc_drivers::encoders::GenericSSI` | Configurable bit depth and framing |
| **Analog / PWM** | Continuous | ADC / Timer | `barefoc::sensors::MagneticSensorAnalog` | Linear voltage to angle mapping |

---

## 1. MagnTek MT6701 via SSI (`mt6xxx-rs`)

The MT6701 is an optimal sensor for high-performance BLDC servos due to its low latency and robust simplex Synchronous Serial Interface (SSI).

**barefoc.cfg:**

```ini
[communication sensor_bus]
protocol: spi
role: master
sck_pin: PA5
miso_pin: PA6
mosi_pin: PA7
# peripheral omitted: resolved to SPIx; set `peripheral: SPI1` to override

[sensor motor]
type: mt6701
bus: sensor_bus
cs_pin: !PA4
```

**Rust (`barefoc-core`):**

```rust,no_run
use mt6xxx_rs::{MT6701, SsiConfig};
use barefoc_core::traits::sensor::Sensor;

// Initialize SPI peripheral in mode 1 or mode 2
let mut encoder = MT6701::new_ssi(spi_device, SsiConfig::default());

// Reads 14-bit angle, verifies CRC-6 checksum, updates multi-turn tracker
encoder.update();
let angle_rad = encoder.get_angle();
let vel_rad_s = encoder.get_velocity();
```

### Async DMA Reads (`Mt6701SensorAsync`)

With the `async` feature, `Mt6701Async` drives the same SSI frame over `embedded-hal-async` SPI (DMA). `Mt6701SensorAsync` wraps it with a cached `Sensor` implementation so the control loop's trait calls stay non-blocking:

```rust,no_run
use mt6xxx_rs::{Mt6701Async, Mt6701SensorAsync};
use barefoc_core::traits::sensor::Sensor;

let mut sensor = Mt6701SensorAsync::new(Mt6701Async::new(spi_device));
// Bounded DMA read; use embassy_time::with_timeout(...) around it on hardware.
let angle = sensor.poll(&clock).await;
let cached = Sensor::get_sensor_angle(&sensor);
```

On a CRC exhaustion or bus error the driver holds the last known good angle and raises a sticky fault, so the adapter never injects a discontinuous angle into the FOC loop.

---

## 2. ams AS5047P via SPI (`barefoc-drivers`)

The AS5047P includes DAEC (Dynamic Angle Error Compensation) which internally cancels propagation delay at high rotational velocities:

**barefoc.cfg:**

```ini
[communication sensor_bus]
protocol: spi
role: master
sck_pin: PA5
miso_pin: PA6
mosi_pin: PA7
# peripheral omitted: resolved to SPIx; set `peripheral: SPI1` to override

[sensor motor]
type: as5047p
bus: sensor_bus
cs_pin: !PA4
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_drivers::encoders::AS5047P;
use barefoc_core::traits::sensor::Sensor;

let mut sensor = AS5047P::new(spi_device);
sensor.init();

sensor.update();
let shaft_angle = sensor.get_mechanical_angle();
```

---

## 3. ams AS5600 via I2C (`barefoc-drivers`)

**barefoc.cfg:**

```ini
[communication sensor_bus]
protocol: i2c
role: master
sda_pin: PB7
scl_pin: PB6
# peripheral omitted: resolved to I2Cx; set `peripheral: I2C1` to override

[sensor motor]
type: as5600
bus: sensor_bus
i2c_addr: 0x36
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_drivers::encoders::AS5600;

let mut sensor = AS5600::new(i2c_bus);
let magnet_detected = sensor.is_magnet_detected();
let agc_gain = sensor.get_agc(); // Gain verification for magnet air gap
```

---

## 4. 3D Hall-Effect Angle Sensors (TMAG5273)

The TI **TMAG5273** (`tmag-rs`) can also operate as a 16-bit I2C rotary angle encoder via its integrated CORDIC and selectable `XY` / `XZ` / `YZ` planes, in addition to full 3-axis ($B_X, B_Y, B_Z$) 2-DOF joint sensing.

[Read full TMAG5273 & 3D Sensors documentation](/sensors/3d_sensors/){: .btn .btn-docs }
