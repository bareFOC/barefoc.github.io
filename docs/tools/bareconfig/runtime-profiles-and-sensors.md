---
layout: default
title: "Runtime Profiles & Sensors"
parent: "bareConfig User Manual"
nav_order: 2
permalink: /tools/bareconfig/runtime-profiles-and-sensors/
---

# Runtime Profiles & Sensors

The same motor controller PCB (such as FishyServo) can be used in different parts of a robot with different motors, PID tuning, and sensors. `bareConfig` manages these per-unit settings using human-readable **runtime INI profiles** without requiring firmware rebuilds.

---

## 1. Runtime INI Profiles (`{board_name}-{profile_name}.cfg`)

Runtime profiles use the same `[section]` / `key: value` INI format as `barefoc.cfg`, named `{board_name}-{profile_name}.cfg` (for example, `fishyservo-lowerleg.cfg` or `fishyservo-torso.cfg`).

### Backing Up Settings from a Board
1. Connect to the board and open **Setup** (or **Config Editor**).
2. Click **Backup Runtime INI** (or **Export**).
3. `bareConfig` reads the board's live settings (node ID, PID gains, limits, sensor settings, kinematics, and calibration) and saves them to `{board_name}-{profile_name}.cfg` (or triggers a file download in the browser).

### Editing & Live Sync
When you edit runtime settings in `bareConfig` or update the runtime INI in **Config Editor** and save/apply:
- The INI file is updated on your computer.
- The updated settings are transferred to the connected board and saved to Flash.

### Restoring Settings to Another Board
1. Load a `{board_name}-{profile_name}.cfg` file and click **Restore Runtime INI**.
2. `bareConfig` checks that the profile's `[identity]` matches the connected board type.
   - **Same board type (e.g., FishyServo -> FishyServo):** All settings are transferred and saved to Flash.
   - **Different board type (e.g., MicroSpora -> FishyServo):** The restore is **rejected** before any settings are written, protecting hardware from incompatible configs.

---

## 2. On-Demand Sensor Discovery & Slot Assignment

Boards boot deterministically from their saved sensor configuration—they never guess or auto-assign sensors at power-up.

To discover and assign sensors manually:
1. Open **Workbench -> Calibration -> 0. On-Demand Sensor Discovery & Slot Assignment**.
2. Click **Scan Sensors**. `bareConfig` asks the board to probe its sensor bus across `50 kHz`, `100 kHz`, `400 kHz`, and `1 MHz`.
3. Review the discovered sensors (type, I2C address or SPI CS, and maximum reliable bus speed).
4. Select a target motor (`Motor 0..3`) and click **Assign**.

### Locked Onboard Sensors vs. External Connectors
- **Locked Onboard Slots** (such as MicroSpora's soldered encoder) are marked `(Locked)` in `bareConfig`. Their sensor type cannot be changed, though tuning/calibration remains editable.
- **External Connector Slots** only allow sensor types compatible with that connector's physical bus (I2C sensors on I2C headers, SPI/SSI sensors on SPI headers). Incompatible assignments are disabled automatically.

---

## 3. Runtime Motor Types & the Half-Bridge Budget

Each motor slot's topology is a runtime setting, persisted in the profile as
`[motor m0..m3]` sections (`motor_type: bldc|dc|stepper|none`) and applied to
the board's `Motor{i}Type` registers. The available types are filtered by the
driver slot's capable-motor mask (from its `bare-bsp` driver preset):

- **Locked drivers** (dedicated STEP/DIR silicon such as `tmc2209`, or a fixed
  `generic_hbridge`) show a single `… (Locked)` entry — e.g. `Stepper (Locked)`
  — and cannot be switched at runtime. Firmware rejects locked-slot changes
  transactionally (config generation unchanged).
- **Half-bridge budget**: a visual allocator shows the claimed half-bridges,
  e.g. `[Stepper (4)][DC (2)][DC (2)]  8 / 8 Half-Bridges Used`. Claims that
  would overcommit the board's total half-bridges are rejected on apply.
- **Degraded BLDC mode**: drivers without per-phase shunts (e.g. `drv8411a`,
  IPROPI total-current mirror) label BLDC as
  *"BLDC (Voltage / Total-Current Mode)"*.

See [Smart Drivers](/drivers/smart_gate_drivers/) for the full preset table.
