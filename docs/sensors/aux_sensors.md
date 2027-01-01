---
layout: default
title: "Auxiliary Sensors & IMUs"
parent: "Sensors"
nav_order: 10
permalink: /sensors/aux_sensors/
---

# Auxiliary Sensors & IMUs

`bareFOC` supports typed, `#![no_std]`, zero-heap auxiliary sensors (accelerometers, 6-axis IMUs, magnetometers, and tap detectors) that stream calibrated SI values alongside the motor FOC loop — unlike the disarm-only raw `SensorProxy*` passthrough (`0xDA..=0xE0`).

---

## Core Abstraction (`barefoc-core/src/sensors/aux.rs`)

- **`AuxSensor` trait**: Unified `capabilities()`, `init(AuxSensorConfig) -> Result<AuxSensorEffectiveConfig, Self::Error>`, and `read_sample(timestamp_us) -> Result<AuxSensorReading, Self::Error>`.
- **Capability & Status Bitflags**:
  - `AuxCapability` (`u32`): `ACCEL3 = 1 << 0`, `GYRO3 = 1 << 1`, `TEMP = 1 << 2`, `TAP = 1 << 3`, `MAG3 = 1 << 4`.
  - `AuxSensorStatus` (`u16`): `READY`, `DATA_VALID`, `STALE`, `BUS_ERROR`, `NOT_PRESENT`, `CONFIG_ERROR`, `OVERFLOW`.
  - `AuxEvent` (`u16`, R/W1C): `SINGLE_TAP`, `DOUBLE_TAP`, `FREE_FALL`, `WAKE_UP`.
- **Snap-and-Report Configuration**:
  `AuxSensorConfig` holds only normalized SI knobs (`odr_hz`, `accel_range_g`, `gyro_range_dps`, `tap_enable`). Each driver snaps each knob to its nearest supported hardware step and returns the actual programmed settings in `AuxSensorEffectiveConfig`.
- **Shared `RegBus` Trait**:
  Register-based drivers are written once against `RegBus` (`read_regs`, `write_reg`, `read_reg`). Callers supply either `I2cRegBus<I>` (any `embedded_hal::i2c::I2c`) or `SpiRegBus<S>` (any `embedded_hal::spi::SpiDevice`, e.g. `SpiRegBus::new_msb_read(spi)` using `reg | 0x80` read framing).

---

## Extended Control-Table Telemetry Block (`0x2C0..0x304`)

Placed immediately after `SampleTimestampUs..=PhaseCurrentC` (`0x2A8..0x2C0`), aligned on 4-byte boundaries and encoded little-endian via `ControlTable::aux_imu_telemetry_bytes()` (40 bytes) and `ControlTable::aux_mag_telemetry_bytes()` (24 bytes):

| Address | Name | Type | Access | Description |
|---|---|---|---|---|
| `0x2C0` | `AuxCapabilityMask` | `u32` | RO | Equipped capability flags (`ACCEL3`, `GYRO3`, `TEMP`, `TAP`, `MAG3`) |
| `0x2C4` | `ImuStatus` | `u16` | RO | IMU/Accel health and validity flags |
| `0x2C6` | `ImuEvents` | `u16` | R/W1C | Latched event flags (tap/double-tap/free-fall/wake-up) |
| `0x2C8` | `ImuTimestampUs` | `u32` | RO | Sample timestamp (µs) |
| `0x2CC` | `ImuSeq` | `u32` | RO | Monotonic sequence counter |
| `0x2D0` | `ImuAccelX/Y/Z` | `f32[3]` | RO | Linear acceleration (m/s²) |
| `0x2DC` | `ImuGyroX/Y/Z` | `f32[3]` | RO | Angular velocity (rad/s); zeroed when `GYRO3` is clear |
| `0x2E8` | `ImuTempC` | `f32` | RO | Die temperature (°C); zeroed when `TEMP` is clear |
| `0x2EC` | `MagStatus` | `u16` | RO | Magnetometer status (`0x2EE..0x2F0` reserved pad) |
| `0x2F0` | `MagTimestampUs` | `u32` | RO | Sample timestamp (µs) |
| `0x2F4` | `MagSeq` | `u32` | RO | Monotonic sequence counter |
| `0x2F8` | `MagX/Y/Z` | `f32[3]` | RO | Magnetic flux density (µT) |

---

## Standalone Driver Crates (`barefoc-drivers/`)

Both crates are `#![no_std]`, `unsafe_code = "forbid"`, and support both I2C and SPI via `RegBus`:

### `stk8328-rs` — Sensortek STK8328 3-Axis Accelerometer
- Constructors: `Stk8328::new_i2c(i2c, addr)` (`0x18`/`0x19`) and `Stk8328::new_spi(spi)` (MSB-read `0x80`).
- `WHO_AM_I` (`CHIPID`, `0x00`): verifies `0x2A`.
- Snaps `accel_range_g` to `±2/±4/±8/±16 g` and `odr_hz` to `15/31/62/125/250/500/1000 Hz`.
- Converts 12-bit left-justified signed outputs to m/s² (`_G = 9.80665`).
- Capabilities: `AuxCapability::ACCEL3` (gyro/temp reported as `0.0`).

### `lsm6dsv-rs` — ST LSM6DSV 6-Axis IMU
- Constructors: `Lsm6dsv::new_i2c(i2c, addr)` (`0x6A`/`0x6B`) and `Lsm6dsv::new_spi(spi)` (MSB-read `0x80`).
- `WHO_AM_I` (`0x0F`): verifies `0x70`.
- Enables `BDU | IF_INC` in `CTRL3`, snaps `accel_range_g` to `±2/±4/±8/±16 g`, `gyro_range_dps` to `±125/±250/±500/±1000/±2000/±4000 dps`, and `odr_hz` to `0/15/30/60/120/240/480/960/1920/3840 Hz`.
- Reads the contiguous 14-byte burst (`0x20..=0x2D`) into calibrated m/s², rad/s, and °C (`25.0 + raw / 256.0`).
- Capabilities: `AuxCapability::ACCEL3 | AuxCapability::GYRO3 | AuxCapability::TEMP` (plus `AuxCapability::TAP` when `tap_enable` is set).

---

## Board Configuration Schema (`[aux_sensor <name>]`)

Declare optional auxiliary sensors in `barefoc.cfg` using `[aux_sensor <name>]` sections. `bare-bsp` validates driver/kind matching, bus protocol constraints, address/CS conflicts, and FOC bus-sharing opt-in at build time, then emits `AUX_SENSORS: &[AuxSensorConfig]` and `N_AUX_SENSORS` (empty slice / `0` when none are configured — zero overhead for existing boards).

### Fields

| Field | Type | Default | Notes |
|---|---|---|---|
| `kind` | string | *(required)* | `imu6`, `accel3`, or `mag3` |
| `driver` | string | *(required)* | `lsm6dsv` (`imu6`), `stk8328` (`accel3`), or `tmag5273` (`mag3`) |
| `bus` | string | *(required)* | Declared `[communication.<name>]` key or recognized MCU peripheral (`i2c1`, `spi2`, etc.) |
| `role` | string | `aux` | `aux` (dedicated, armed-safe) or `foc` (shared with motor encoder; requires `allow_shared_foc: true`) |
| `allow_shared_foc` | bool | `false` | Explicit opt-in required when `role: foc` |
| `address` | `u8` | — | 7-bit I2C address (`0x01..=0x7F`). Required for I2C/I3C; rejected for SPI |
| `cs_pin` | `PinSpec` | — | Chip-select GPIO pin. Required for SPI; rejected for I2C/I3C |
| `int_pin` | `PinSpec` | — | Optional data-ready / tap interrupt GPIO pin |
| `rate_hz` | `u16` | `200` | Polling / ODR rate in Hz (must be `> 0`) |
| `accel_range_g` | `u8` | `8` | Optional accelerometer full-scale range (±g) |
| `gyro_range_dps` | `u16` | `500` | Optional gyroscope full-scale range (±dps) |
| `tap_enable` | bool | `false` | Request hardware tap detection if supported |

### Example `barefoc.cfg`

```ini
[communication aux_i2c]
protocol: i2c
role: master
scl_pin: PB8
sda_pin: PB9

[aux_sensor imu]
kind: imu6
driver: lsm6dsv
bus: aux_i2c
role: aux
address: 0x6A
int_pin: PA2
rate_hz: 240
accel_range_g: 4
gyro_range_dps: 1000
tap_enable: true

[aux_sensor mag]
kind: mag3
driver: tmag5273
bus: aux_i2c
role: aux
address: 0x35
rate_hz: 100

[aux_sensor accel]
kind: accel3
driver: stk8328
bus: SPI1
role: foc
allow_shared_foc: true
cs_pin: PA4
rate_hz: 250
```

### Low-Priority Polling & Fault Isolation (`AuxSensorPoller`)

HAL runners poll auxiliary sensors using `barefoc_core::sensors::AuxSensorPoller` outside the FOC ISR:

- Enforces `role: foc` / `allow_shared_foc` before issuing any bus read.
- Schedules reads using wrap-safe `u32` microsecond timestamps at `1_000_000 / rate_hz`.
- Never panics or faults the motor on `Err(_)` — marks status with `AuxSensorStatus::BUS_ERROR | AuxSensorStatus::STALE`, clears `DATA_VALID`, backs off retry interval (`AUX_DEFAULT_ERROR_BACKOFF_US = 100_000` µs), and automatically resets backoff on recovery.
