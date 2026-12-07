---
layout: default
title: "AnySensor"
nav_order: 2
parent: "Sensors"
permalink: /sensors/any_sensor/
---

# AnySensor Dynamic Multi-Interface Dispatcher

In BareFOC's "Flash Once and Forget" architecture, embedded actuator boards are flashed at manufacturing time. Actuator hardware often supports multiple sensor interfaces:
- Onboard magnetic sensors (e.g. AS5600 over I2C or MT6701 over SPI).
- Expansion connectors for external optical or magnetic quadrature encoders (timer QEI).
- 3-phase digital Hall effect position sensors.
- Open-loop testing modes with virtual angles.

Because standard SimpleFOC generic monomorphization binds `BLDCMotor<'clk, S, ...>` to a single concrete sensor type `S` at compile time, users traditionally had to recompile and reflash firmware to change sensor hardware.

The `barefoc-stm32` HAL provides [`AnySensor`], a zero-heap, `#![no_std]` dynamic enum dispatcher that wraps I2C, SPI, timer QEI, Hall, and virtual sensors. It implements [`Sensor<C>`] with fully inlined method delegation, allowing runtime interface selection via `ControlTable`'s `REG_MOTORx_SENSOR_TYPE` register.

```mermaid
flowchart TD
    Reg["ControlTable: REG_MOTORx_SENSOR_TYPE"] --> Enum["AnySensor Enum (Zero-Heap)"]
    Enum -->|"I2c"| I2C["MagneticSensorI2C (AS5600 / AS5048B)"]
    Enum -->|"Spi"| SPI["MagneticSensorSPI (MT6701 / AS5047P)"]
    Enum -->|"Encoder"| QEI["Stm32Encoder (Timer QEI)"]
    Enum -->|"Hall"| HALL["HallSensor (3-Phase GPIO)"]
    Enum -->|"Tmag5273"| TMAG["Tmag5273Sensor (3D Hall I2C)"]
    Enum -->|"Virtual"| VIRT["DummySensor (Open-Loop)"]
    I2C & SPI & QEI & HALL & TMAG & VIRT -->|"Inline Sensor Trait"| FOC["BLDCMotor FOC Loop"]
```

---

## 1. AnySensor Architecture

`AnySensor` is defined as a fixed-size enum generic over the underlying bus and timer peripheral types:

```rust
pub enum AnySensor<
    I2C: embedded_hal::i2c::I2c,
    SPI: embedded_hal::spi::SpiDevice<u16>,
    QEI: GeneralInstance4Channel,
    C: Clock = DwtClock,
> {
    /// I2C magnetic position sensor (AS5600, AS5048B, TMAG5273)
    I2c(MagneticSensorI2C<C, I2C>),
    /// SPI magnetic position sensor (MT6701, AS5047P, MA730)
    Spi(MagneticSensorSPI<C, SPI>),
    /// Hardware timer quadrature encoder (Stm32Encoder)
    Encoder(Stm32Encoder<'static, QEI>),
    /// 3-phase digital Hall effect sensor
    Hall(HallSensor<C>),
    /// Virtual dummy sensor for open-loop diagnostics
    Virtual(DummySensor),
    /// TMAG5273 3D magnetic angle sensor via I2C
    #[cfg(feature = "tmag")]
    Tmag5273(tmag_rs::barefoc::Tmag5273Sensor<I2C>),
    /// Safe unconfigured fallback returning 0.0 rad
    Unconfigured(SensorBase),
}
```

### Zero-Allocation Guarantees
- **No Dynamic Memory**: The enum is sized statically on the stack or in static memory (`max(size_of::<Variant>()) + discriminant` $\approx 64$ bytes).
- **Inlined Delegation**: All trait methods (`get_sensor_angle`, `base`, `base_mut`, `init`, `update`, `get_mechanical_angle`, `get_angle`, `get_velocity`, `needs_search`) use direct compiler inlining (`#[inline]`), eliminating vtable indirection in the high-speed FOC commutation loop.
- **In-Place Mutation**: Switching between sensor variants occurs in place via `sensor.switch_variant(...)` or `sensor.switch_to_virtual(...)` without memory reallocation.

---

## 2. Runtime Sensor Selection Matrix (`SensorType` + `UniversalSensor`)

`barefoc-registers` defines the canonical `SensorType` (`0=None`, `1=Virtual`, I2C: `2=Tmag5273`, `3=As5600`, `4=As5048b`, SPI/SSI: `5=Mt6701`, `6=As5047p`, `7=As5048a`, `8=Ma730`, `9=GenericSsi`, Timer/GPIO: `10=Qei`, `11=Hall`) and `SensorTransport` (`None`, `Virtual`, `I2c`, `Spi`, `Ssi`, `Qei`, `Hall`) persisted per slot in EEPROM (`REG_SENSOR0_TYPE..REG_SENSOR3_TYPE` at `0x73/0x93/0xB3/0xD3` and `REG_SENSOR0_BUS_ADDR..REG_SENSOR3_BUS_ADDR` at `0x44..0x47`), with per-slot capability masks exposed via `Sensor0..3SupportedMask` (`0x230..0x23C`, bit 15 = locked). `barefoc_drivers::universal_sensor::UniversalSensor::build_from_control_table(slot, &table, i2c, spi)` (feature `universal-sensor`) instantiates the selected sensor on the board's compile-time I2C/SPI bus peripherals at runtime without per-board special-casing.

**Compile-time pruning of unreachable drivers.** At build time, `bareFOC/build.rs` derives transport-presence cfgs (`has_i2c_sensors`, `has_spi_sensors`, `has_ssi_sensors`, `has_qei_sensors`) from the union of the board slots' `supported_mask` in `barefoc.cfg`, and the `barefoc-drivers` build script emits the same cfgs for the dispatcher crate from the same `BAREFOC_BOARD` config (custom cfgs do not propagate from a binary crate into its dependencies). `UniversalSensor` variants/builders for transports the PCB does not support are compiled out: an I2C-only board (e.g. FishyServo) carries no `Mt6701`/`As5047p`/`As5048a`/`GenericSsi` code, and an SSI board (e.g. Miniata/Microspora) carries no TMAG5273/AS5600 code. If a pruned `SensorType` is nevertheless selected at runtime, the factory falls back to the dummy sensor. When `BAREFOC_BOARD` is unset (standalone library builds, host tests), all transports are enabled.

| Type ID | Enum Variant | Transport | Target Hardware & Protocol | Default Address / Settings |
|:---:|---|---|---|---|
| `0` | `None` | `None` | Fallback `DummySensor` | Open-loop / unequipped |
| `1` | `Virtual` | `Virtual` | Virtual dummy sensor | Open-loop diagnostics |
| `2` | `Tmag5273` | `I2c` | TI TMAG5273 16-bit 3D Hall sensor | I2C (`0x35` default or `SensorBusAddr`) |
| `3` | `As5600` | `I2c` | ams AS5600 12-bit I2C sensor | I2C (`0x36` default or `SensorBusAddr`) |
| `4` | `As5048b` | `I2c` | ams AS5048B 14-bit I2C sensor | I2C (`0x40` default or `SensorBusAddr`) |
| `5` | `Mt6701` | `Ssi` | MagnTek MT6701 14-bit SSI/SPI sensor | SPI/SSI Mode 1 |
| `6` | `As5047p` | `Spi` | ams AS5047P 14-bit SPI sensor | SPI |
| `7` | `As5048a` | `Spi` | ams AS5048A 14-bit SPI sensor | SPI |
| `8` | `Ma730` | `Spi` | MPS MA730 14-bit SPI sensor | SPI |
| `9` | `GenericSsi` | `Ssi` | Generic 14-bit SSI encoder | SPI/SSI |
| `10` | `Qei` | `Qei` | Quadrature Encoder Interface | Hardware timer ABZ pins |
| `11` | `Hall` | `Hall` | 3-phase Hall-effect sensors | GPIO pins |

---

## 3. Usage & Runtime Switching Example

### Initializing and Building from Factory Type

Declare multiple `[sensor <name>]` sections in `barefoc.cfg` and `bare-bsp` binds each axis to an `AnySensor` slot automatically, or construct and swap `AnySensor` variants directly in firmware code.

**barefoc.cfg:**

```ini
[sensor motor]
type: mt6701_ssi
bus: SPI2
clk_pin: PA12
data_pin: PA15
cs_pin: !PA11

[sensor output]
type: mt6701_ssi
bus: SPI2
cs_pin: !PC15
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_stm32::{AnySensor, SensorType, Stm32Encoder};
use barefoc_core::traits::sensor::Sensor;

// Initialize board peripherals
let i2c = // board I2C peripheral ...
let spi = // board SPI peripheral ...

// Instantiate AnySensor linked to ControlTable REG_MOTORx_SENSOR_TYPE
let sensor_type_id = control_table.motor_sensor_type(0); // e.g. 1 for AS5600
let mut any_sensor = AnySensor::build_from_type(
    sensor_type_id,
    Some(i2c),
    Some(spi),
    None, // encoder
    None, // hall
).expect("Failed to initialize requested sensor variant");

// Pass any_sensor directly into motor FOC loop
motor.set_sensor(&mut any_sensor);
```

### In-Place Runtime Variant Switching

Actuator diagnostics and calibration routines can switch between sensors on the fly:

**barefoc.cfg:**

```ini
[sensor motor]
type: encoder
pin_a: PA6
pin_b: PA7
cpr: 4000
```

**Rust (`barefoc-core`):**

```rust,no_run
// Switch to virtual sensor for open-loop testing
any_sensor.switch_to_virtual(0.0);
assert_eq!(any_sensor.sensor_type(), Some(SensorType::Virtual));

// Update virtual angle
if let Some(virtual_sensor) = any_sensor.as_virtual_mut() {
    virtual_sensor.set_angle(core::f32::consts::PI);
}
assert_eq!(any_sensor.get_sensor_angle(), core::f32::consts::PI);

// Switch to hardware quadrature encoder
let encoder = Stm32Encoder::new(tim3, ch1_pin, ch2_pin, 1000);
any_sensor.switch_variant(AnySensor::from_encoder(encoder));
assert_eq!(any_sensor.sensor_type(), Some(SensorType::Qei));
```
