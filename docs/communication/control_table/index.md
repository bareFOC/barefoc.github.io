---
layout: default
title: "Universal Control Table"
parent: "Communication"
nav_order: 8
has_children: true
permalink: /communication/control_table/
---

# Universal Control Table (`barefoc::control_table`)

The `barefoc::control_table` module provides a standardized 512-byte (`0x200`) register map and configuration engine for Dynamixel-grade smart servos and multi-axis actuator modules. It models high-performance industrial actuators with strict separation between non-volatile configuration parameters (EEPROM) and high-speed operational registers (RAM).

---

## Subpages

1. [**Memory Map (0x00..0x17F)**](/communication/control_table/memory_map/):
   EEPROM (`0x00..0xDF`), 4-Axis Motor Bank, volatile RAM (`0xE0..0x17F`), Board/Joint/Motor Bank management, `sync_from_control_table`, and `hydrate_from_control_table` cold-boot hydration.
2. [**Extended Telemetry (0x180..0x1FF)**](/communication/control_table/extended_telemetry/):
   Allocation principles, `HardwareCapabilities` bitmask (`0x1F8`), canonical extended registers (`0x180..0x1FF`), telemetry groups, `HardwareErrorStatusExt` (`0x1D8`), and protocol surfaces.
3. [**Guided Calibration & App Macro**](/communication/control_table/calibration_macro/):
   MultiBus `CALIB_CMD` (`0xB0`), `CalibrationStateMachine` (`0x24`, `0x0C`), and the `barefoc_app!` declarative macro with `UnifiedTransportBridge`.

---

## 1. Memory Architecture & Partitioning

The Control Table occupies a contiguous 512-byte memory block divided into two primary functional areas:

```mermaid
flowchart TD
    subgraph EEPROM ["Non-Volatile EEPROM Area (0x00..0xDF, 224 Bytes)"]
        direction TB
        ID["Identification & Addressing (0x00..0x03)<br/>ModelNumber • FirmwareVersion • ProtocolVersion"]
        BOARD["Board Identity (0x04..0x1F)<br/>HardwareUid (12B RO) • BoardNodeId (0x10) • BoardName (15B RW)"]
        JOINTS["Joint Identity Slots (0x20..0x5F, 4x 16B)<br/>Joint0 (Addr + Name) • Joint1 • Joint2 • Joint3"]
        subgraph BANK ["Linear 4-Axis Motor Bank (0x60..0xDF, 4x 32B)"]
            direction LR
            M0["Motor 0<br/>0x60..0x7F"]
            M1["Motor 1<br/>0x80..0x9F"]
            M2["Motor 2<br/>0xA0..0xBF"]
            M3["Motor 3<br/>0xC0..0xDF"]
        end
    end

    subgraph RAM ["Volatile RAM Area (0xE0..0x1FF, 288 Bytes)"]
        direction TB
        MODE["Operating Configuration (0xE0..0xE3)<br/>Reserved (0xE0) • SecondaryId • TopologyPreset • CouplingMask"]
        LIMITS["Safety Ceilings & Calibration (0xE4..0x10B)<br/>HomingOffset • CurrentLimit • VelocityLimit • VoltageLimit • TempLimit"]
        GAINS["Control Loop Gains (0x10C..0x11F)<br/>Position PID • Velocity PID"]
        CTRL["Execution Controls (0x120..0x12B)<br/>LedStatus • StatusReturnLevel • RebootCmd • SaveConfigCmd • ProfileVelocity • ProfileAcceleration"]
        GOAL["Contiguous Command Block (0x12C..0x13F)<br/>TorqueEnable • OperatingMode • GoalPosition • GoalVelocity • GoalCurrent • GoalVoltage"]
        TELEM["Real-Time Feedback (0x140..0x15F)<br/>HardwareErrorStatus • PresentPosition • PresentVelocity • PresentCurrent • PresentBusVoltage • PresentTemperature (MOSFET alias)"]
        STATUS["Kinematic Status (0x160..0x169)<br/>Moving • MultiTurnRevolutions • MultiTurnAngle"]
        THERM["Multi-Zone Thermal (0x16A..0x179)<br/>PresentTempMcu • PresentTempMotor • TempLimitMcu • TempLimitMotor<br/>Reserved 0x17A..0x17F"]
        EXT["Extended Telemetry (0x180..0x1F7)<br/>Power • Dynamics • Impedance • Diagnostics<br/>Watchdog • Profiling • Odometer • Fault FIFO"]
        CAP["Capability Mask (0x1F8)<br/>u32 RO • 0x1FC..0x1FF reserved"]
    end

    FLASH[("Hardware Flash<br/>H5FlashStorage Ping-Pong")]
    BUS["Bus Interfaces<br/>MultiBus I2C • Commander ASCII • Fibre RPC • CAN"]

    THERM -->|"evaluate_errors_zones()"| TELEM
    EEPROM <-->|"ConfigStorage::load_config()<br/>ConfigStorage::save_config()"| FLASH
    BUS <-->|"Register Read/Write Window (0x00..0x1FF)"| RAM
    BUS <-->|"EEPROM Configuration (0x00..0xDF)"| EEPROM
```

### Area Boundaries

| Memory Area | Address Range | Size | Mutability | Persistence | Purpose |
|---|:---:|:---:|:---:|---|---|
| **EEPROM Area** | `0x00` – `0xDF` | 224 bytes | R/W | Stored in Flash via `ConfigStorage` | Board UID, node address, board name, 4x joint addresses/names, 4-axis motor physical calibration parameters |
| **RAM Area** | `0xE0` – `0x1FF` | 288 bytes | R/W & RO | Volatile (resets to default on boot) | Operating modes, safety limits, PID gains, torque enable, trajectory targets, real-time sensor telemetry, error flags |

---

## 2. Standard Operating Modes

The actuator control loop switches dynamically according to the `OperatingMode` register (`0x12D`):

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum OperatingMode {
    Torque = 0,               // Closed-loop current / torque control
    Velocity = 1,             // Closed-loop velocity PID control
    Position = 2,             // Closed-loop single-turn position control [-pi, +pi]
    MultiTurnPosition = 3,    // Continuous multi-turn extended position control
    CurrentBasedPosition = 4, // Closed-loop position control with active current clamp
    OpenLoopVoltage = 5,      // Direct phase voltage drive without feedback
    OpenLoopVelocity = 6,     // Sensorless velocity stepping
    OpenLoopAngle = 7,        // Sensorless angle positioning
}
```

---

## 3. Safety Protection & Fault Evaluation

The `HardwareErrorStatus` register (`0x140`) is evaluated on every control cycle to protect the actuator from mechanical and electrical failure:

| Bit Flag | Constant Name | Trip Condition | Safety Response |
|:---:|---|---|---|
| `1 << 0` | `OVERCURRENT` | Current $> I_{\text{limit}}$ | Disarms PWM outputs into Coast mode |
| `1 << 1` | `OVERHEAT` | Any zone temperature $> T_{\text{limit}}$ | Aggregate flag; disarms PWM outputs into Coast mode |
| `1 << 8` | `OVERHEAT_MOSFET` | MOSFET stage $> T_{\text{limit,MOSFET}}$ | Disarms PWM outputs; sets aggregate `OVERHEAT` |
| `1 << 9` | `OVERHEAT_MOTOR` | Winding $> T_{\text{limit,MOTOR}}$ | Disarms PWM outputs; sets aggregate `OVERHEAT` |
| `1 << 10` | `OVERHEAT_MCU` | MCU die $> T_{\text{limit,MCU}}$ | Disarms PWM outputs; sets aggregate `OVERHEAT` |
| `1 << 2` | `OVERVOLTAGE` | Supply voltage $> V_{\text{bus,max}}$ | Flags warning; clamps dynamic braking |
| `1 << 3` | `UNDERVOLTAGE` | Supply voltage $< V_{\text{bus,min}}$ | Disarms PWM outputs |
| `1 << 4` | `POSITION_LIMIT`| Target requested outside soft limits | Clamps target to $[P_{\min}, P_{\max}]$ |
| `1 << 5` | `VELOCITY_LIMIT`| Velocity $> V_{\text{limit}}$ | Saturates command to $V_{\text{limit}}$ |
| `1 << 6` | `DRIVER_FAULT` | Hardware gate driver error flag | Latches error; requires manual re-arm |
| `1 << 7` | `FLASH_CORRUPT` | Flash CRC32 header verification failed | Reverts parameters to factory defaults |

`evaluate_errors_zones(current, bus_voltage, ThermalReadings)` evaluates the three zones independently: each trip sets its zone bit, the aggregate bit, and clears `REG_TORQUE_ENABLE`. The legacy `evaluate_errors(current, bus_voltage, temp)` wrapper treats `temp` as the MOSFET zone. `NaN` samples from unequipped sensors never trip a limit. The status word remains 16 bits. Additional fault flags are exposed in `HardwareErrorStatusExt` (`0x1D8`) under [Extended Telemetry (0x180..0x1FF)](/communication/control_table/extended_telemetry/).
