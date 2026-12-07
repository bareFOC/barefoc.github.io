---
layout: default
title: "Extended Telemetry"
parent: "Control Table"
nav_order: 2
permalink: /communication/control_table/extended_telemetry/
---

# Extended Telemetry

The `extended-telemetry-controls` expansion grows the Control Table from 384 to 512 bytes (`CONTROL_TABLE_SIZE = 0x200`). The EEPROM area stays at 224 bytes (`0x00..0xDF`); the volatile RAM area grows from 160 to 288 bytes (`0xE0..0x1FF`). The expansion is additive: every existing offset, including the [multi-zone thermal registers](/sensors/temperature/), keeps its address and meaning.

---

## 1. Allocation Principles

```mermaid
flowchart LR
    EEPROM["EEPROM 0x00..0xDF<br/>224 bytes, unchanged"]
    LEG["Legacy RAM 0xE0..0x179<br/>unchanged offsets & semantics"]
    RES1["Reserved 0x17A..0x17F<br/>thermal tail"]
    NEW["New telemetry 0x180..0x1F7<br/>32/64-bit aligned channels"]
    CAP["Capability mask 0x1F8<br/>u32 RO"]
    RES2["ConfigGeneration 0x1FC<br/>u32 RO apply counter"]
    EEPROM --> LEG --> RES1 --> NEW --> CAP --> RES2
```

- **Expand, never relocate.** All new channels live in `0x180..0x1FF`; multi-zone thermal registers remain at `0x142`, `0x16A`, `0x16E`, `0x100`, `0x172`, and `0x176`.
- **No RW aliasing.** `HardwareCapabilities` (`0x1F8`) does not overlap `BoardName` (`0x11..0x1F`) or `FaultHistory` (`0x1E8..0x1F8`).
- **Natural alignment.** Every `f32`/`u32` channel begins at a 4-byte boundary, the `f64` channel at `0x1E0` is 8-byte aligned, and every `u16` channel is 2-byte aligned.
- **Unequipped sentinels.** Float channels report `f32::NAN`; integer and status channels report `0`. A master reads the capability mask first and skips queries for unequipped channels.
- **Legacy error word unchanged.** The 16-bit `HardwareErrorStatus` at `0x140` is not widened in place.

---

## 2. Capability Bitmask (`0x1F8`, `u32`, RO)

`REG_HARDWARE_CAPABILITIES` publishes the peripherals fitted to a node via `ControlTable::set_hardware_capabilities`:

| Bit | Constant (`barefoc::control_table::capabilities`) | Meaning |
|:---:|---|---|
| 0 | `CURRENT_SENSE` | On-board current sensing fitted |
| 1 | `DUAL_ENCODER` | Second encoder fitted; gear deflection available |
| 2 | `TEMPERATURE` | At least one temperature channel fitted |
| 3 | `BRAKE_CHOPPER` | Brake chopper / dump switch fitted |
| 4 | `MAGNETIC_DIAGNOSTICS` | Magnetic field magnitude and status available |
| 5 | `POWER_TELEMETRY` | Bus current / power / energy telemetry available |
| 6 | `WATCHDOG` | Communication watchdog implemented |
| 7 | `RTOS_PROFILING` | Loop time, jitter and CPU load available |

---

## 3. Canonical Register Allocation (`0x180..0x1FF`)

Float channels default to `f32::NAN` and integer/status channels to `0` when unequipped.

| Offset | Register Name | Data Type | Access | Description |
|:---:|---|---|:---:|---|
| `0x180` | `PresentBusCurrent` | `f32` | RO | Measured DC bus current (A) |
| `0x184` | `PresentBusPower` | `f32` | RO | Measured DC bus power (W) |
| `0x188` | `AccumulatedEnergy` | `f32` | RO | Integrated energy (W·h) |
| `0x18C` | `FocIqMeasured` | `f32` | RO | Measured FOC quadrature current (A) |
| `0x190` | `FocIdMeasured` | `f32` | RO | Measured FOC direct current (A) |
| `0x194` | `ModulationIndex` | `f32` | RO | SVPWM modulation index |
| `0x198` | `BrakeChopperDuty` | `u8` | RO | Brake chopper duty cycle |
| `0x19C` | `PresentTorque` | `f32` | RO | Estimated shaft torque (N·m) |
| `0x1A0` | `PresentAcceleration` | `f32` | RO | Estimated shaft acceleration (rad/s²) |
| `0x1A4` | `TrackingError` | `f32` | RO | Goal minus present position (rad) |
| `0x1A8` | `GearDeflection` | `f32` | RO | Rotor/ratio minus horn angle (rad) |
| `0x1AC` | `GoalTorqueFF` | `f32` | R/W | Inverse-dynamics torque feedforward (N·m) |
| `0x1B0` | `ImpedanceKp` | `f32` | R/W | Virtual joint stiffness (N·m/rad) |
| `0x1B4` | `ImpedanceKd` | `f32` | R/W | Virtual joint damping (N·m·s/rad) |
| `0x1B8` | `MagFieldMagnitude` | `f32` | RO | Magnetic field magnitude (mT) |
| `0x1BC` | `MagStatusFlags` | `u8` | RO | Magnetic sensor status flags |
| `0x1BE` | `SensorCrcErrors` | `u16` | RO | Cumulative sensor CRC error count |
| `0x1C0` | `WatchdogTimeoutMs` | `u16` | R/W | Bus-silence watchdog timeout (ms) |
| `0x1C2` | `WatchdogTimeLeftMs` | `u16` | RO | Watchdog countdown (ms) |
| `0x1C4` | `TrajectoryStatus` | `u8` | RO | Trajectory generator state |
| `0x1C8` | `InPositionBand` | `f32` | RO | In-position indicator |
| `0x1CC` | `PositionDeadband` | `f32` | R/W | Position deadband half-width (rad) |
| `0x1D0` | `LoopTimeUs` | `u16` | RO | Latest control-loop execution time (µs) |
| `0x1D2` | `MaxLoopJitterUs` | `u16` | RO | Maximum loop jitter (µs) |
| `0x1D4` | `CpuLoadPct` | `u8` | RO | RTOS CPU load (%) |
| `0x1D8` | `HardwareErrorStatusExt` | `u32` | RO | Extended flags, bits 16..20 (legacy `0x140` unchanged) |
| `0x1DC` | `TotalOperatingHours` | `f32` | RO | Lifetime operating hours |
| `0x1E0` | `TotalRevolutions` | `f64` | RO | Lifetime shaft revolutions |
| `0x1E8..0x1F8` | `FaultHistory` | `4 × 4B` | RO | Bounded fault FIFO (code, zone, `u16` LE timestamp) |
| `0x1F8` | `HardwareCapabilities` | `u32` | RO | Equipped-peripheral bitmask; 4-byte aligned, does not overlap `BoardName` |
| `0x1FC` | `ConfigGeneration` | `u32` | RO | Applied-config generation counter; increments once per successful transactional `CmdApplyConfig` commit (see [Memory Map §5](/communication/control_table/memory_map/)) |

The legacy 16-bit `HardwareErrorStatus` remains at `0x140`; the extended 32-bit `HardwareErrorStatusExt` is a separate shadow at `0x1D8`. See [Multi-Zone Temperature Sensing](/sensors/temperature/) for the sensor drivers and zone flags.

---

## 4. Telemetry Groups

- **Electrical power & energy**: `PresentBusCurrent` (A), `PresentBusPower` (W), `AccumulatedEnergy` (W·h), `FocIqMeasured` / `FocIdMeasured`, `ModulationIndex` ($\in [0, 1]$), and `BrakeChopperDuty`. `ControlTable::accumulate_energy(power_w, dt_s)` integrates power into watt-hours with a non-negative clamp.
- **Robotics dynamics & impedance**: `PresentTorque` (N·m), `PresentAcceleration` (rad/s²), `TrackingError` (rad), and `GearDeflection` ($\delta = \theta_{\text{rotor}}/R - \theta_{\text{horn}}$). A master writes `GoalTorqueFF` (N·m) to inject feedforward torque and configures `ImpedanceKp` / `ImpedanceKd` for virtual joint stiffness and damping.
- **Sensor integrity**: `MagFieldMagnitude` (mT), `MagStatusFlags`, and saturating `SensorCrcErrors`. `set_magnet_fault(status_bit)` latches `MAGNET_FAULT` in the extended error word.
- **Communication watchdog**: `WatchdogTimeoutMs` (RW, `0` disables) and `WatchdogTimeLeftMs` (RO). Writing the timeout re-arms the countdown; expiration in `tick_watchdog(dt_ms)` clears `TorqueEnable` and latches `BUS_WATCHDOG`.
- **Trajectory & profiling**: `TrajectoryStatus`, `InPositionBand`, `PositionDeadband`, `LoopTimeUs`, `MaxLoopJitterUs`, and `CpuLoadPct`.
- **Lifecycle odometer & Fault FIFO**: `TotalOperatingHours` (f32) and `TotalRevolutions` (f64), plus `FaultHistory` (`0x1E8..0x1F8`, four 4-byte records: `code: u8`, `zone: u8`, `timestamp_ms: u16 LE`, overwriting the oldest record when full).

---

## 5. Extended Error Flags (`0x1D8`, `u32`, RO)

`HardwareErrorStatusExt` is a separate shadow of `HardwareErrorStatus` (`0x140`). Bits 16..20 are defined:

| Bit | Constant (`error_flags_ext`) | Trip condition |
|:---:|---|---|
| 16 | `STALL_DETECTED` | Rotor stalled while torque is commanded |
| 17 | `BUS_WATCHDOG` | Watchdog countdown expired |
| 18 | `SENSOR_LOSS` | Position sensor signal lost |
| 19 | `MAGNET_FAULT` | Magnetic field outside valid range |
| 20 | `PHASE_OPEN` | Motor phase open-circuit |

---

## 6. Protocol & Client Surfaces

MultiBus register pointers are 16-bit big-endian (`[ptr_hi, ptr_lo]`), so offsets at `0x180+` address directly without modulo-256 aliases. `SmartServoCommander` adds `CUR`, `PWR`, `NRG`, `TRQ`, `ACC`, `MAG`, `ODOM`, `WDT`, `CPU`, `CAP`, and `ERRX` queries.

**barefoc.cfg:**

```ini
[safety]
max_voltage: 24.0
max_current: 5.0

[defaults]
node_id: 1
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::control_table::{ControlTable, capabilities, error_flags_ext};

let mut table = ControlTable::new();
table.set_hardware_capabilities(capabilities::CURRENT_SENSE | capabilities::POWER_TELEMETRY);
table.set_present_bus_power(24.0);
table.accumulate_energy(24.0, 3600.0); // 24 W·h
table.set_watchdog_timeout_ms(500);
table.feed_watchdog();
if table.tick_watchdog(500) {
    table.set_error_flag_ext(error_flags_ext::BUS_WATCHDOG);
}
assert!(!table.torque_enable());
```
