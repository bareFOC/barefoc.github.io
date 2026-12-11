---
layout: default
title: "The Sensor Trait"
nav_order: 1
parent: "Sensors"
permalink: /sensors/sensor_trait/
---

# The `Sensor` Trait

All position and velocity sensors in BareFOC implement the `Sensor` trait defined in `barefoc::traits::sensor::Sensor`.

---

## Trait Definition

```rust
pub trait Sensor {
    /// Read the raw mechanical shaft angle in radians within [0, 2π)
    fn get_mechanical_angle(&mut self) -> f32;

    /// Update internal tracking state (unwraps angle, updates velocity calculation)
    fn update(&mut self);

    /// Get continuous multi-turn shaft angle in radians (-∞ to +∞)
    fn get_angle(&mut self) -> f32;

    /// Get current shaft rotational velocity in radians/second
    fn get_velocity(&mut self) -> f32;

    /// Reset multi-turn counter to zero at current position
    fn reset_angle(&mut self);
}
```

---

## Multi-Turn Angle Unwrapping

Most absolute magnetic sensors report raw angles bounded strictly within $[0, 2\pi)$. For position servo control across multiple revolutions, BareFOC maintains a continuous multi-turn accumulator:

$$\Delta\theta = \theta_{\text{raw}}[k] - \theta_{\text{raw}}[k-1]$$

- If $\Delta\theta < -\pi$, a forward wrap occurred (transition from $\approx 2\pi$ to $\approx 0$): `full_rotations += 1`.
- If $\Delta\theta > +\pi$, a reverse wrap occurred (transition from $\approx 0$ to $\approx 2\pi$): `full_rotations -= 1`.

The continuous multi-turn angle is then evaluated as:

$$\theta_{\text{continuous}} = \theta_{\text{raw}} + 2\pi \cdot \text{full\_rotations}$$

### Unwrapping State Machine:

```mermaid
stateDiagram-v2
    [*] --> Sampling : update() triggered
    Sampling --> WrapCheck : Δθ = θraw[k] - θraw[k-1]
    WrapCheck --> ForwardWrap : Δθ < -π (Crossed 2π → 0)
    WrapCheck --> ReverseWrap : Δθ > +π (Crossed 0 → 2π)
    WrapCheck --> Normal : -π ≤ Δθ ≤ +π
    ForwardWrap --> Accumulate : full_rotations += 1
    ReverseWrap --> Accumulate : full_rotations -= 1
    Normal --> Accumulate
    Accumulate --> ContinuousAngle : θcontinuous = θraw + 2π·rotations
    ContinuousAngle --> [*]
```

---

## Velocity Estimation & Conditioning

Shaft angular velocity is calculated on each `update()` call by differentiating consecutive angle samples:

$$\omega = \frac{\Delta\theta}{\Delta t}$$

When sampling at high frequencies or using sensors with finite bit depth (e.g., 12-bit or 14-bit resolution), quantization steps cause discrete jumps in $\Delta\theta$. BareFOC conditions the velocity estimate using an internal first-order lowpass filter (`LPF_velocity`) to ensure smooth derivative action in velocity PID loops:

```mermaid
flowchart LR
    ThetaRaw["Raw Shaft Angle<br/>θraw[k]"] --> Diff["Time Derivative<br/>Δθ / Δt"]
    Diff --> RawVel["Raw Angular Velocity<br/>ωraw (rad/s)"]
    RawVel --> LPF["1st-Order Low-Pass Filter<br/>LPF_velocity (Tf)"]
    LPF --> FilteredVel["Conditioned Velocity<br/>ωfiltered = get_velocity()"]
```

---

## Supported Sensor Topologies

| Sensor Family | Common ICs | Bus Interface | Type | Resolution | Max Refresh Rate |
|---|---|---|---|---|---|
| **I2C Magnetic** | AS5600, MLX90393 | `embedded-hal::i2c` | Absolute on-axis | 12-bit (4096 CPR) | $\approx 1\text{ kHz}$ |
| **SPI Magnetic** | AS5048A, AS5047P, MA730 | `embedded-hal::spi` | Absolute on-axis | 14-bit (16384 CPR) | $\ge 25\text{ kHz}$ |
| **SSI Magnetic** | MT6701, MagnTek series | Synchronous Serial | Absolute on-axis | 14-bit (16384 CPR) | $\ge 25\text{ kHz}$ |
| **Quadrature (ABI)** | Optical / Magnetic Encoders | Timer QEI / GPIO IRQ | Relative increment | Up to 100,000 CPR | $\gt 1\text{ MHz}$ edge rate |
| **3-Phase Hall** | Digital Hall latches (U, V, W) | GPIO IRQ / Timer capture | Commutation feedback | 60° electrical (6 CPR/elec) | Dynamic interpolation |

---

## Runtime Sensor & Bus Configuration

`bareFOC::traits::sensor` also defines two `#![no_std]` traits for live runtime reconfiguration without tearing down hardware peripherals:

- **`SensorBusControl`**: Inspects and reconfigures sensor bus clock frequency (`bus_frequency_hz`, `set_bus_frequency_hz`) and recovers stuck bus states (`recover_bus`). Implemented on STM32H5/G4 via `barefoc_stm32::Stm32I2cBusControl` (which updates `TIMINGR` with `PE=0/1` sequencing and provides `probe_max_frequency_hz`).
- **`SensorRuntimeConfig`**: Reads and applies portable `SensorConfig` (`range`, `averaging`, `power_mode`, `crc_enabled`, `glitch_filter`, `tempco`, `read_mode`, `gain_channel`, `gain`, `offset_1`, `offset_2`) in-place via `sensor_config` and `apply_sensor_config`. Implemented across `tmag_rs::barefoc::Tmag5273Sensor`, `mt6xxx_rs::Mt6701`, `As5048a`, `As5047p`, `As5600`, `GenericSsi`, `MagneticSensorI2C`, and `MagneticSensorSPI`, as well as `barefoc_drivers::universal_sensor::UniversalSensor` (feature `universal-sensor`).
- **ControlTable & MultiBus Persistence:** Exposed via `RegisterId` (`0xB5..=0xBF`: `SensorBusFreqHz`, `SensorRange`, `SensorAveraging`, `SensorCrcEnable`, `SensorFaultStatus`, `SensorTempco`, `SensorReadMode`, `SensorGainChannel`, `SensorGain`, `SensorOffset1`, `SensorOffset2`) and persisted in `ControlTable` EEPROM (`REG_SENSOR_*`) across `SaveConfig`.

---

## Usage

**barefoc.cfg:**

```ini
[sensor motor]
type: mt6701_ssi
bus: SPI2
clk_pin: PA12
data_pin: PA15
cs_pin: !PA11
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::traits::sensor::Sensor;

fn read_rotor<S: Sensor>(sensor: &mut S) -> (f32, f32) {
    sensor.update();
    (sensor.get_angle(), sensor.get_velocity())
}
```

---

## Async acquisition (`SensorAsync`)

For DMA-capable buses, `barefoc-core` also provides `SensorAsync<C: Clock>` alongside the blocking `Sensor` trait (which is unchanged):

```rust,no_run
use barefoc_core::traits::sensor::{SensorAsync, SensorError};

pub trait SensorAsync<C> {
    async fn update_async(&mut self, clock: &C) -> Result<(), SensorError>;
    fn cached_angle(&self) -> f32; // never performs bus I/O
}
```

`SensorError` distinguishes `Timeout`, `Bus` and `Invalid`. Driver adapters (`Tmag5273SensorAsync`, `Mt6701SensorAsync`) do the bus transaction in `update_async`; the blocking `Sensor` impl on the same type reads only the cached angle. Runners bound each await with `embassy_time::with_timeout` and call `SensorBusControl::recover_bus()` after repeated failures (see `runners/sensor.rs::read_sensor_async`).
