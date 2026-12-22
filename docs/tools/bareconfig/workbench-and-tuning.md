---
layout: default
title: "Workbench & Tuning"
parent: "bareConfig User Manual"
nav_order: 3
permalink: /tools/bareconfig/workbench-and-tuning/
---

# Workbench & Tuning

Once connected to a running BareFOC board, the **Workbench** tab unlocks live commissioning, tuning, and diagnostics.

---

## 1. Calibration

- **Sensor Discovery & Assignment:** Scan for attached sensors and bind them to motor slots (`Motor 0..3`).
- **Motor & Sensor Alignment:** Run zero-angle and direction calibration so FOC commutation matches the encoder.
- **2-DOF Joint Calibration (Multi-Motor Boards):**
  - Run **Autonomous 2-DOF Scan** to discover joint center and a polar workspace boundary around asymmetric stops.
  - Or use **Freedrive "Teach & Trace"** to move the joint by hand around its physical limits while the board records the safe perimeter.
  - One-time absolute calibration (`AbsoluteOnce`) boots with zero homing motion when an output 2D sensor is present or motor travel is under one full turn.
- **1-Click Auto-Calibrate (6-Stage Wizard):**
  - Runs Pre-Flight checks (`Vbus`, fault flags, CRC errors), Sensor Setup (`CMD_SCAN_SENSORS` and optional TMAG5273 ellipse calibration), FOC Alignment (`zero_angle`, `sensor_dir`, `pole_pairs`), Workspace & Homing (`AbsoluteOnce` vs `CornerAtBoot` / `BoundaryLut2D`), Outer-Loop Auto-Tune (PID or ADRC), and Commit & Backup (`CMD_SAVE_CONFIG` + `{board_name}-{profile_name}.cfg`).
  - Supports **Abort / E-Stop** at any time while keeping real-time stall/runaway guards on the MCU.
- **Detect Kinematics (Host-Side `f64` Fitting):**
  - Fits `(theta_mot, theta_out)` samples in `f64` against `LinearGear`, `EccentricCam`, `FourBarLinkage` (Freudenstein), `CoupledDifferential` (`2x2` matrix), and automatic `LutTransmission<32>` fallback when best analytical RMSE exceeds `1.5 deg`.
  - Displays a measured-vs-fitted `egui_plot` overlay ranked by RMSE / $R^2$ before writing parameters to `ControlTable` (supports temporary clip-on output sensors).

---

## 2. Loop Tuning

- Adjust **Position PID**, **Velocity PID**, **Low-Pass Filter**, and **Voltage / Current / Velocity Limits** in real time.
- Configure **TMAG5273** sensor options where supported (range, averaging, `NdFeB 0.12%/C` temperature compensation, I2C CRC-8, fast read mode, and volatile gain/offset calibration).
- Click **Save to Flash** to persist changes across power cycles, or export them to `{board_name}-{profile_name}.cfg`.

---

## 3. Oscilloscope & Vector Scope

- **Oscilloscope:** Plot live target vs. measured angle, velocity, current, and bus voltage.
- **Vector Scope:** Inspect 3-phase / $I_d, I_q$ vector state and 2-DOF joint workspace limits.

---

## 4. Control Table & Bus Sniffer

- **Control Table:** Inspect and edit individual registers with live readback and type formatting.
- **Bus Sniffer:** Monitor raw bus traffic and protocol frames while debugging host communication.
