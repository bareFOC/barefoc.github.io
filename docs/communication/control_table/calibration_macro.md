---
layout: default
title: "Calibration Macro"
parent: "Control Table"
nav_order: 3
permalink: /communication/control_table/calibration_macro/
---

# Calibration Macro

BareFOC implements a "Flash Once and Forget" runtime calibration pipeline that decouples compile-time constants from runtime hardware characteristics, ensuring safety on cold boot and allowing single-command calibration over serial bus protocols.

---

## 1. Runtime Calibration Interfaces

### A. MultiBus Register `0x1D7` (`CALIB_CMD`)

The MultiBus protocol profile registers `REG_CALIB_CMD` (`0x1D7`) with self-clearing command semantics:

| Command Byte | Constant | Description | Action |
|:---:|---|---|---|
| `0x01` | `CMD_CALIB_ALIGN` | Electrical Zero Alignment | Runs electrical alignment sweep, updates zero angle and direction in `ControlTable`, auto-commits to Flash, and transitions to `Ready`. |
| `0x02` | `CMD_CALIB_SWEEP` | Step Sweep | Executes step-response motor sweep test. |
| `0x03` | `CMD_CALIB_SAVE` | Manual Flash Save | Commits active EEPROM configuration to Flash storage immediately. |
| `0x04` | `CMD_CALIB_SET_ORIGIN` | Set Mechanical Origin | Records current shaft angle as `HomingOffset` in `ControlTable` and auto-commits to Flash. |

### B. Smart Servo Commander Calibration Commands

The ASCII console commander exposes matching calibration triggers:

- `ALIGN` or `M<id> ALIGN`: Triggers electrical zero search on the specified motor (or joint 0 if omitted), synchronizes measured zero angle and direction to `ControlTable`, and commits to non-volatile Flash.
- `ZERO` or `M<id> ZERO`: Sets the current shaft angle as the mechanical origin offset and commits to Flash.

```text
>> M0 ALIGN
ALIGN OK
>> M0 ZERO
ZERO OK
>> SAVE
CONFIG SAVED
```

---

## 2. Guided Calibration State Machine (`CalibrationStateMachine`)

To eliminate violent startup jerks and current spikes, BareFOC introduces the guided `CalibrationStateMachine` operating under software low-voltage clamps (`CALIBRATION_VOLTAGE`, register `0x24`, default 1.5 V):

```mermaid
flowchart TD
    IDLE["1. Idle<br/>Triggered via Register 0x0C CMD_RUN_CALIBRATION"] --> CLAMP["Apply Low-Voltage Safe Clamp<br/>CALIBRATION_VOLTAGE (0x24)"]
    CLAMP --> ALIGN["2. AlignPhaseA<br/>Hold stator at 0 rad electrical<br/>Measure baseline sensor angle"]
    ALIGN --> STEP["3. StepCw<br/>Step 1.0 rad forward<br/>Verify movement & determine CW/CCW direction"]
    STEP --> DETECT["4. DetectPolePairs<br/>Rotate through electrical cycle<br/>Verify pole pairs & compute zero angle"]
    DETECT --> SAVE["5. SaveAndLock<br/>Write zero angle & direction to ControlTable<br/>Set CALIBRATION_VALID = 0x01<br/>Commit to Flash via ConfigStorage"]
    SAVE --> COMPLETE["6. Complete<br/>Motor transitions to Ready<br/>Silent boot (< 1 ms) enabled on future boots"]
```

### Key Safety Guarantees

- **Low-Voltage Safe Clamp (`CALIBRATION_VOLTAGE`, `0x24`)**: The alignment torque is strictly bounded by software voltage limits (typically 1.5 V, or 10-15% of bus voltage), preventing overcurrent trips and mechanical strain on gearboxes.
- **Movement Threshold Verification**: If the rotor is mechanically stalled or locked, the state machine aborts with `CalibrationError::MovementTooSmall` and keeps the inverter in safe high-Z standby.
- **Silent Fast Boot (< 1 ms)**: Once calibrated, `CALIBRATION_VALID` (`0x28`) is stored in non-volatile flash. On subsequent power cycles, `motor.hydrate_from_control_table()` loads offsets instantly, enabling immediate closed-loop operation without rotor wiggles or movement.

---

## 3. Declarative Application Macro (`barefoc_app!`) & Unified Transport Bridge

The `barefoc_app!` macro and `UnifiedTransportBridge` reduce board setup boilerplate from over 1,000 lines of manual Embassy code to under 25 lines of clean, declarative Rust.

**barefoc.cfg:**

```ini
[motor_driver]
type: generic_3pwm
pwm_pin: PA8, PA9, PA10

[sensor motor]
type: mt6701_ssi
bus: SPI1

[communication host_bus]
protocol: i2c
scl_pin: PB6
sda_pin: PB7
address: 0x40
# peripheral omitted: resolved to I2Cx; set `peripheral: I2C1` to override
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::barefoc_app;

barefoc_app! {
    driver: {
        type: BLDCDriver3PWM,
        pins: [PA8, PA9, PA10],
        voltage_limit: 12.0,
    },
    sensor: {
        type: MagneticSensorSPI,
        bus: SPI1,
    },
    transports: {
        multibus: { address: 0x40 },
        commander: { enabled: true },
    },
    foc_frequency: 20_000,
    comms_frequency: 1_000,
}
```

### Unified Transport Bridge

All active communication transports (MultiBus, Fibre, Commander, RTT) route register reads and writes to the single shared 512-byte `ControlTable`:

- **Dynamic Gain Tuning**: Writing a 4-byte float to Register `0x48` (`KP_VELOCITY`) takes effect immediately on the next 20 kHz control cycle without restarting the inverter.
- **Hands-Free Bootloader Entry**: Writing `0x01` to Register `0x0B` (`CMD_REBOOT_BOOTLOADER`) disarms PWM, writes the cross-reset SRAM cookie (`0x5984E3FA6CA1589B`), and executes warm reset into BareBoot.
- **Autonomous Flash Persistence**: Writing `0x55` to Register `0x123` (`REG_SAVE_CONFIG_CMD`) commits the non-volatile EEPROM section to flash.
