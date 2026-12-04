---
layout: default
title: "Sensorless BEMF"
parent: "Sensors"
nav_order: 8
permalink: /sensors/sensorless_bemf/
---

# Sensorless BEMF Commutation & Sine Slow-Start

BareFOC supports AM32-style sensorless 6-step Back-EMF (BEMF) zero-crossing commutation paired with a low-speed synchronous sine startup ("slow start") for high torque near zero speed.

## Architecture

- **`BemfZeroCrossDetector` (`barefoc_core::motor::sensorless`)**:
  - Maps each `Trapezoid_120` sector (`0..6`) to its floating (`PHASE_OFF`) phase and expected crossing slope (`Rising` / `Falling`).
  - Rejects switching and demagnetization ringing with a configurable blanking window (`blanking_fraction` and `min_blanking_us`) and consecutive-sample digital filter (`filter_samples`).
  - Tracks the 60° electrical commutation interval with an exponential moving average (`interval_ema_alpha`) and schedules the next commutation at `30° - timing_advance_deg`.
  - Enters `BemfFault::StuckOrDesync` and disables all phases after `max_blind_retries` consecutive timeouts (`bemf_timeout_us`).
- **`SensorlessController` (`barefoc_core::motor::sensorless`)**:
  - State machine: `Idle -> Align -> SineSlowStart -> Handover -> BemfClosedLoop -> Fault`.
  - Supports **two** low-speed sine excitation modes:
    - `SineStartMode::VoltageVf` (`sine_start_mode: voltage`): Open-loop `SpaceVectorPWM` at bounded `start_voltage_vf`.
    - `SineStartMode::CurrentIf` (`sine_start_mode: current`): Current-limited `I/f` excitation regulating `start_current_if` (recommended for low-resistance motors such as Miniata's `0.55 Ω` 1104 motor).
  - Performs phase-aligned handover at `electrical_angle == 0` into `FOCModulationType::Trapezoid_120`, with optional hysteresis re-entry (`reentry_elec_velocity`) on deceleration.
- **`Stm32H5BemfAdc` (`barefoc_stm32::bemf_adc`)**:
  - Non-blocking `TIM1_TRGO`-synchronized `ADC1` injected conversions sampling `COMMON` (`PA0`) and the active floating phase (`PH_A/B/C` on `PA1/PA2/PA3`).

## `barefoc.cfg` Configuration

```ini
[sensor motor]
type: sensorless_bemf
common_pin: PA0
phase_pins: PA1, PA2, PA3
bemf_divider_gain: 11.0
sine_start_mode: current        # current (I/f) | voltage (V/f)
start_voltage_vf: 1.5
start_current_if: 1.0
changeover_elec_velocity: 250.0
reentry_elec_velocity: 180.0
timing_advance_deg: 0.0
blanking_fraction: 0.25
filter_samples: 3
bemf_timeout_us: 25000
```
