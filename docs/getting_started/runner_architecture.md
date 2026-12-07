---
layout: default
title: "Runner Architecture"
nav_order: 4
parent: "Getting Started"
permalink: /getting_started/runner_architecture/
---

# Runner Architecture

`bareFOC/src/runners/` is a **thin wrapper** around the `#![no_std]`
library crates: every reusable policy (calibration, commissioning,
safety supervision, kinematics, sensor factories) lives in
`barefoc-core` / `barefoc-drivers` with host `cargo test` coverage, and
the runner only wires `barefoc.cfg` + Embassy peripherals into those
APIs. There are no per-board runner files; selecting a topology is
driven purely by the capability `--cfg` flags that `bareFOC/build.rs`
emits from your `barefoc.cfg` (`has_dc`, `has_bldc_3pwm`,
`has_bldc_6pwm`, `has_stepper`, `has_foc`, …).

```mermaid
flowchart TD
    Cfg["barefoc.cfg"] --> Build["bareFOC/build.rs<br/>bare-bsp codegen + capability cfgs"]
    Build --> Run["runners::run()<br/>(capability dispatch)"]
    Run --> Sup["foc.rs unified supervisor<br/>dc_only section / FOC tier"]
    Sup --> Ch["motor_channel.rs<br/>per-topology channel constructors"]
    Sup --> Core["barefoc-core<br/>motors, calibration, commissioning,<br/>kinematics, ControlTable"]
    Ch --> Core
    Sup --> Comms["board.rs + comms.rs<br/>SHARED_CONTROL_TABLE / GLOBAL_STORAGE<br/>register bridges, NVM persistence"]
```

## File map

| Concern | File |
|---|---|
| Capability dispatch | `bareFOC/src/runners/mod.rs` |
| Unified supervisor (DC-only section + FOC/hybrid entry) | `bareFOC/src/runners/foc.rs` |
| Per-topology channel construction (BLDC 3-PWM, BLDC 6-PWM, hybrid DC+BLDC, DC channel views) | `bareFOC/src/runners/motor_channel.rs` |
| Shared board services (`SHARED_CONTROL_TABLE`, `GLOBAL_STORAGE`, bootloader mailbox, clocks) | `bareFOC/src/runners/board.rs` |
| Host-bus register bridges + save-config hooks | `bareFOC/src/runners/comms.rs` |
| ASCII unified commands | `bareFOC/src/runners/commands.rs` |
| Sensor factory re-export | `bareFOC/src/runners/sensor.rs` → `barefoc_drivers::universal_sensor` |

Older documentation refers to per-topology runner files
(`dc/`, `bldc_foc_3pwm.rs`, `bldc_foc_6pwm.rs`, `stepper.rs`). Those
were consolidated by the `unify-dc-supervisor` change: DC-only
behaviour is the `dc_only` section of `foc.rs`, and the BLDC variants
are the `assemble_motor_channels!` macro selections in
`motor_channel.rs`.

## Calibration & commissioning live in `barefoc-core`

| Policy | Core API |
|---|---|
| Guided BLDC electrical calibration (align → step → pole-pairs → save) | `motor::calibration::CalibrationStateMachine` |
| Standstill `di/dt` R/L commissioning sweep | `motor::commissioning::{fit_didt, run_didt_sweep}` |
| 1-DOF autonomous limit discovery | `kinematics::calibration::AutonomousCalibrator` |
| 2-DOF perimeter / star-scan / freedrive calibration | `kinematics::calibration::Autonomous2DCalibrator` |
| DC calibration probe enter/restore, probe-limit planning, 2-DOF command classification, freedrive travel envelope, supervisory stepping | `motor::dc::commissioning::{enter_calibration_probe, restore_calibration_probe, plan_dc_calibration_probe, classify_dc_calib_command, DcFreedriveTravel, step_supervisor, apply_calib2d_result}` |
| Sensorless observers / sensorless start | `motor::observer`, `motor::sensorless` (`UniversalSensorless`) |

The supervisor's 1-DOF/2-DOF calibration branches only *publish*
decisions: probe ceilings come from
`plan_dc_calibration_probe(...)`, raw `calib_cmd` values are mapped by
`classify_dc_calib_command(...)`, and freedrive min/max tracking is
`DcFreedriveTravel`. All three are pure functions/structs in
`barefoc-core` with host unit tests.

## ControlTable / UniversalSensor / NVM parity per board

| Board (`barefoc.cfg`) | Topology | ControlTable + NVM | UniversalSensor |
|---|---|---|---|
| `fishyservo` | DC-only (`dc_only`) | **Full**: boot loads `ControlTable` + kinematics config from Sector-15 NVM (`load_config_v2`), sensors are built from the persisted table, `CMD_SAVE_CONFIG` persists back; `bareConfig` `{board}-{profile}.cfg` backup/restore works end-to-end | ✓ `build_from_control_table` |
| `miniata` | BLDC 3-PWM bench (Ortega sensorless) | Partial: `board.rs`/`comms.rs` are compiled for STM32H503 FOC boards and share `SHARED_CONTROL_TABLE`, but the bench loop does not yet publish tuning/sensor state into it or persist to NVM — calibration lives in the sensorless observer until that wiring lands | ✓ MT6701 (SPI) |
| `microspora` | BLDC 6-PWM | Core `BLDCMotor::init_foc` alignment; no host register-bridge loop yet | ✓ MT6701 (SPI) |
| `hybrid` | DC + BLDC 3-PWM | DC sensor is built from a default `ControlTable`; BLDC channel uses the fallback sensor | ✓ (DC slot) |

The design goal — identical `bareConfig` backup/restore on every
topology — is complete on the DC path; the FOC bench channels are the
documented remaining gap and are tracked in `PORTING_STATUS.md`.

## Execution tiers

- **1 kHz supervisor** (`foc.rs`): command handling, safety
  supervision (`step_supervisor`), telemetry publish, and
  `MotorControl::move_motor` per channel.
- **High-rate FOC tier** (`motor_channel.rs` variants):
  `BLDCMotor::loop_foc` runs between supervisor ticks at the PWM rate
  on BLDC channels.
