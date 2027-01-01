---
layout: default
title: "Sensors"
parent: "Supported Hardware"
nav_order: 3
has_children: true
permalink: /sensors/
---

# Sensors

Field Oriented Control requires continuous knowledge of rotor position to maintain the stator magnetic flux vector perpendicular to the rotor magnets. BareFOC abstracts all position and velocity sensing behind the `Sensor` trait.

---

## Sensor Topics

1. [**The `Sensor` Trait**](/sensors/sensor_trait/):
   The zero-cost trait contract: `get_mechanical_angle()`, `get_angle()`, `get_velocity()`, `update()`, angle unwrapping, and velocity filtering.

2. [**AnySensor Dynamic Dispatch**](/sensors/any_sensor/):
   Zero-heap `AnySensor` enum dispatcher allowing runtime selection between I2C, SPI, QEI encoder, Hall, 3D Hall, and virtual sensors driven by `ControlTable`'s `REG_MOTORx_SENSOR_TYPE`.

3. [**Magnetic Encoders**](/sensors/magnetic_sensors/):
   Absolute angle sensor ICs over I2C (AS5600), SPI (AS5048A, AS5047P), SSI (`MT6701` in `mt6xxx-rs`), and analog/PWM interfaces.

4. [**Quadrature Encoders**](/sensors/quadrature_encoders/):
   Incremental optical and magnetic encoders with A/B/Z index channels. Explains software decoding and microcontroller hardware timer decoders (`Stm32Encoder`, `Esp32PcntSensor`).

5. [**Hall Effect Sensors**](/sensors/hall_sensors/):
   Digital 3-phase 60° commutation Hall sensors (`HallSensor`) with velocity-based sector interpolation.

6. [**3D Sensors**](/sensors/3d_sensors/):
   Three-axis magnetic flux Hall sensors (`tmag-rs` with the TI TMAG5273) supporting `AxisConfig` plane selection (`XY`, `XZ`, `YZ`) and up to 20 kSPS 1-byte I2C streaming.

7. [**Multi-Zone Temperature Sensing**](/sensors/temperature/):
   `TemperatureSensor` trait, NTC thermistor and factory-calibrated MCU drivers, the MOSFET / MCU / motor register map, per-zone fault bits, and the `TM` / `TU` / `TW` / `LT` Commander commands.

8. [**Sensorless BEMF & Sine Slow-Start**](/sensors/sensorless_bemf/):
   AM32-style 6-step BEMF zero-crossing commutation (`BemfZeroCrossDetector`) paired with dual-mode (`V/f` and `I/f`) low-speed synchronous sine startup (`SensorlessController`) and `TIM1`-synchronized `ADC1` sampling.

9. [**Sensorless Sinusoidal FOC (`OrtegaFluxFoc` & `HybridHfiFoc`)**](/sensors/sensorless_foc/):
   Active-Flux Ortega observer (`sensorless_ortega`), `V0`-synced Square-Wave / `HFI_45` with Flux-Intensifying `FI` bias (`sensorless_hfi`), and the automated saliency/SNR commissioning gate.

10. [**Auxiliary Sensors & IMUs**](/sensors/aux_sensors/):
    `AuxSensor` trait, shared `RegBus` (I2C + SPI), extended `0x2C0..0x304` telemetry block, and standalone `stk8328-rs` and `lsm6dsv-rs` driver crates.

---

## Configuring Sensors in `barefoc.cfg`

When using the declarative `barefoc` runner, declare one or more `[sensor <name>]` sections (e.g. `[sensor motor]` and optional `[sensor output]`):

```ini
[sensor motor]
type: mt6701_ssi      # mt6701_ssi | mt6701 | tmag5273 | as5048 | as5600
bus: SPI2             # `[communication <name>]` key OR a real hardware peripheral (SPI2); strictly validated
clk_pin: PA12         # Optional when bus pins are defined in [communication <bus>]
data_pin: PA15
cs_pin: !PA11         # Active-low chip select

[sensor output]
type: mt6701_ssi
bus: SPI2
cs_pin: !PC15         # Shares SPI2 with [sensor motor] using a distinct CS pin
```

**Strict `bus` validation**: `[sensor <name>]` `bus:` must name either the exact `<name>` key of a declared `[communication <name>]` block or a real hardware peripheral identifier for the target MCU (e.g. `SPI1`..`SPI4`, `I2C1`..`I2C4`, `I3C1`/`I3C2`, `SPI2`, `I2C2`). A referenced `[communication <name>]` must have `role: master` or `role: both` and resolve a peripheral. Unknown strings / typos are rejected before codegen; no `peripherals::<TYPO>` is emitted.

For I2C-chained sensors (such as multiple TMAG5273 axes), specify `bus`, `addresses`, and `supported`:

```ini
[sensor joints]
type: tmag5273
bus: I2C2
addresses: 0x35, 0x22, 0x23, 0x24
supported: mt6701_ssi, tmag5273
```
