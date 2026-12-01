---
layout: default
title: "bareConfig"
parent: "Tools"
nav_order: 1
permalink: /tools/bareconfig/
---

# bareConfig

`bareConfig` is the desktop and web workbench for flashing, calibrating, tuning, and monitoring BareFOC motor controllers and BareBoot bootloaders.

---

## 1. Launching bareConfig

### Web Browser (GitHub Pages / WebAssembly)
Open [https://barefoc.github.io/bareConfig/](https://barefoc.github.io/bareConfig/) directly in any modern browser.

### Desktop Application
```

---

## Runtime INI Profiles & Bidirectional Sync

`bareConfig` separates compile-time PCB hardware (`barefoc.cfg`) from deployment-specific runtime settings (`{board_name}-{profile_name}.cfg`, e.g. `fishyservo-lowerleg.cfg`, `fishyservo-torso.cfg`).

- **Board -> INI Backup (`read_runtime_profile_to_ini`):** Reads `ControlTable` identity, `[defaults]`, `[sensor s0..s3]`, `[kinematics j0..j3]`, and `[calibration]` registers and serializes them into `barefoc.cfg`-compatible `[section]\nkey: value` INI text.
- **INI -> Board Restore (`apply_runtime_profile_from_ini`):** Validates `[identity]` (`board_name` and `model_number`) against the connected target via `validate_board_compatibility()` before writing any register, rejecting cross-board restores (e.g. Microspora onto FishyServo) with `BoardMismatch`, then transfers all registers and commits to Flash via `CMD_SAVE_CONFIG` (`0x55`).
- **Live Editor & MCP Sync:** Saving a runtime INI profile in `cfg_editor` or clicking **Backup Runtime INI** / **Restore Runtime INI** in Setup synchronizes both disk and board. The MCP server exposes `bareconfig_backup_ini` and `bareconfig_restore_ini`.

---

## On-Demand Sensor Discovery & Manual Slot Assignment

Firmware boots deterministically from `Sensor0..3Type` and `Sensor0..3BusAddr` in `ControlTable` / Flash without auto-assigning sensors on the bus.

- **Scan Sensors (`CMD_SCAN_SENSORS` / `bareconfig_scan_sensors`):** Triggers an on-demand bus probe across `50 kHz`, `100 kHz`, `400 kHz`, and `1 MHz` (`STANDARD_I2C_FREQUENCIES_HZ`), reporting each discovered `(sensor_type, bus_addr_or_cs, max_freq_hz)` in read-only scan result registers (`REG_SCAN_SENSOR_COUNT` at `0x1BD`, `REG_SCAN_SENSOR0..3`).
- **Manual Assignment (`bareconfig_assign_sensor`):** In **Calibration -> 0. On-Demand Sensor Discovery & Slot Assignment**, users select a target motor slot (`Motor 0..3`) and click **Assign**, writing `Sensor{i}Type` and `Sensor{i}BusAddr`, committing to Flash, and updating `{board_name}-{profile_name}.cfg`.bash
cd bareFOC/bareConfig
cargo run --release
```

---

## Runtime INI Profiles & Bidirectional Sync

`bareConfig` separates compile-time PCB hardware (`barefoc.cfg`) from deployment-specific runtime settings (`{board_name}-{profile_name}.cfg`, e.g. `fishyservo-lowerleg.cfg`, `fishyservo-torso.cfg`).

- **Board -> INI Backup (`read_runtime_profile_to_ini`):** Reads `ControlTable` identity, `[defaults]`, `[sensor s0..s3]`, `[kinematics j0..j3]`, and `[calibration]` registers and serializes them into `barefoc.cfg`-compatible `[section]\nkey: value` INI text.
- **INI -> Board Restore (`apply_runtime_profile_from_ini`):** Validates `[identity]` (`board_name` and `model_number`) against the connected target via `validate_board_compatibility()` before writing any register, rejecting cross-board restores (e.g. Microspora onto FishyServo) with `BoardMismatch`, then transfers all registers and commits to Flash via `CMD_SAVE_CONFIG` (`0x55`).
- **Live Editor & MCP Sync:** Saving a runtime INI profile in `cfg_editor` or clicking **Backup Runtime INI** / **Restore Runtime INI** in Setup synchronizes both disk and board. The MCP server exposes `bareconfig_backup_ini` and `bareconfig_restore_ini`.

---

## On-Demand Sensor Discovery & Manual Slot Assignment

Firmware boots deterministically from `Sensor0..3Type` and `Sensor0..3BusAddr` in `ControlTable` / Flash without auto-assigning sensors on the bus.

- **Scan Sensors (`CMD_SCAN_SENSORS` / `bareconfig_scan_sensors`):** Triggers an on-demand bus probe across `50 kHz`, `100 kHz`, `400 kHz`, and `1 MHz` (`STANDARD_I2C_FREQUENCIES_HZ`), reporting each discovered `(sensor_type, bus_addr_or_cs, max_freq_hz)` in read-only scan result registers (`REG_SCAN_SENSOR_COUNT` at `0x1BD`, `REG_SCAN_SENSOR0..3`).
- **Manual Assignment (`bareconfig_assign_sensor`):** In **Calibration -> 0. On-Demand Sensor Discovery & Slot Assignment**, users select a target motor slot (`Motor 0..3`) and click **Assign**, writing `Sensor{i}Type` and `Sensor{i}BusAddr`, committing to Flash, and updating `{board_name}-{profile_name}.cfg`.

---

## 2. Responsive Top Bar & Navigation

`bareConfig` uses a minimal top navigation bar that adapts cleanly to tablets, small laptops, and wide desktops:

- **Home**: Auto-detected hardware connections, **New Board** modal (choose **BareFOC (`barefoc.cfg`)** or **BareBOOT (`bareboot.cfg`)**), and a fluid 1–3 column grid of board presets fetched from `bareFOC/examples/*/barefoc.cfg` (with **Sync from GitHub**).
- **Setup**: Automatically detects **BareFOC Setup** vs **BareBOOT Setup** from the active `.cfg` and shares one **Active Target Header** across 3 unified tabs:
  1. **Overview & Bus**: Hardware pinout, live `parse_barefoc_cfg` / `parse_bareboot_cfg` validation, auto-populated host bus parameters, and **Apply & Connect**.
  2. **Flash**: Unified **BareFOC App** and **BareBoot / Katapult Bootloader** deployment with a single programmer/bus selector (`probe-rs SWD`, `UART`, `I2C/I3C`, `CAN`), shared **Preserve Calibration (NVM)** toggle, and shared log console.
  3. **Config Editor**: On-disk / browser TOML editor whose edits sync immediately back to **Overview & Bus** and **Flash**.
- **Workbench**: Appears **only** when connected to a verified BareFOC firmware node (`model_number != 0`), providing **Calibration**, **Oscilloscope**, **Loop Tuning**, **Vector Scope**, **Control Table**, and **Bus Sniffer**.

On viewports narrower than `900px` (down to `480x560`), left sidebars automatically switch to horizontal pill tabs stacked above the content with touch-friendly `34–38px` controls.

The top-right utility bar provides a **GitHub** link button and an icon-only **Theme** toggle cycling **System** (default) -> **Dark (Forest)** -> **Light (Fantasy)**.

---

## 3. Connecting to Hardware & Programmers

`bareConfig` auto-detects connected host adapters and debug probes on startup (click **Refresh** in Home to re-scan):

- **USB Serial (UART)**: `/dev/ttyACM*`, `/dev/ttyUSB*` (framed `StreamTransport` at `115200..2000000` baud, default `250000`).
- **I2C Bus**: Linux `i2c-dev` (`/dev/i2c-*`) with 16-bit big-endian register pointers.
- **I3C Bus**: Linux `/dev/i3c-*` devices.
- **CAN Bus**: Linux SocketCAN (`can*`, `vcan*`).
- **SWD Programmer (`probe-rs`)**: Raspberry Pi Debugprobe, ST-Link, WCH-Link, and CMSIS-DAP probes via `probe-rs`.
- **Simulation (Offline Demo)**: Virtual actuator node implementing the canonical 512-byte control table.

---

## 4. Connecting an AI Assistant (MCP — Desktop Only)

On desktop builds, `bareConfig` includes a built-in Model Context Protocol (MCP) server accessible from the **MCP** button in the top bar (HTTP/SSE on `127.0.0.1:8765`) or via headless stdio (`bareconfig --mcp`):

```

---

## Runtime INI Profiles & Bidirectional Sync

`bareConfig` separates compile-time PCB hardware (`barefoc.cfg`) from deployment-specific runtime settings (`{board_name}-{profile_name}.cfg`, e.g. `fishyservo-lowerleg.cfg`, `fishyservo-torso.cfg`).

- **Board -> INI Backup (`read_runtime_profile_to_ini`):** Reads `ControlTable` identity, `[defaults]`, `[sensor s0..s3]`, `[kinematics j0..j3]`, and `[calibration]` registers and serializes them into `barefoc.cfg`-compatible `[section]\nkey: value` INI text.
- **INI -> Board Restore (`apply_runtime_profile_from_ini`):** Validates `[identity]` (`board_name` and `model_number`) against the connected target via `validate_board_compatibility()` before writing any register, rejecting cross-board restores (e.g. Microspora onto FishyServo) with `BoardMismatch`, then transfers all registers and commits to Flash via `CMD_SAVE_CONFIG` (`0x55`).
- **Live Editor & MCP Sync:** Saving a runtime INI profile in `cfg_editor` or clicking **Backup Runtime INI** / **Restore Runtime INI** in Setup synchronizes both disk and board. The MCP server exposes `bareconfig_backup_ini` and `bareconfig_restore_ini`.

---

## On-Demand Sensor Discovery & Manual Slot Assignment

Firmware boots deterministically from `Sensor0..3Type` and `Sensor0..3BusAddr` in `ControlTable` / Flash without auto-assigning sensors on the bus.

- **Scan Sensors (`CMD_SCAN_SENSORS` / `bareconfig_scan_sensors`):** Triggers an on-demand bus probe across `50 kHz`, `100 kHz`, `400 kHz`, and `1 MHz` (`STANDARD_I2C_FREQUENCIES_HZ`), reporting each discovered `(sensor_type, bus_addr_or_cs, max_freq_hz)` in read-only scan result registers (`REG_SCAN_SENSOR_COUNT` at `0x1BD`, `REG_SCAN_SENSOR0..3`).
- **Manual Assignment (`bareconfig_assign_sensor`):** In **Calibration -> 0. On-Demand Sensor Discovery & Slot Assignment**, users select a target motor slot (`Motor 0..3`) and click **Assign**, writing `Sensor{i}Type` and `Sensor{i}BusAddr`, committing to Flash, and updating `{board_name}-{profile_name}.cfg`.json
{
  "mcpServers": {
    "bareconfig": {
      "url": "http://127.0.0.1:8765/sse",
      "command": "bareconfig",
      "args": ["--mcp"]
    }
  }
}
```

---

## Runtime INI Profiles & Bidirectional Sync

`bareConfig` separates compile-time PCB hardware (`barefoc.cfg`) from deployment-specific runtime settings (`{board_name}-{profile_name}.cfg`, e.g. `fishyservo-lowerleg.cfg`, `fishyservo-torso.cfg`).

- **Board -> INI Backup (`read_runtime_profile_to_ini`):** Reads `ControlTable` identity, `[defaults]`, `[sensor s0..s3]`, `[kinematics j0..j3]`, and `[calibration]` registers and serializes them into `barefoc.cfg`-compatible `[section]\nkey: value` INI text.
- **INI -> Board Restore (`apply_runtime_profile_from_ini`):** Validates `[identity]` (`board_name` and `model_number`) against the connected target via `validate_board_compatibility()` before writing any register, rejecting cross-board restores (e.g. Microspora onto FishyServo) with `BoardMismatch`, then transfers all registers and commits to Flash via `CMD_SAVE_CONFIG` (`0x55`).
- **Live Editor & MCP Sync:** Saving a runtime INI profile in `cfg_editor` or clicking **Backup Runtime INI** / **Restore Runtime INI** in Setup synchronizes both disk and board. The MCP server exposes `bareconfig_backup_ini` and `bareconfig_restore_ini`.

---

## On-Demand Sensor Discovery & Manual Slot Assignment

Firmware boots deterministically from `Sensor0..3Type` and `Sensor0..3BusAddr` in `ControlTable` / Flash without auto-assigning sensors on the bus.

- **Scan Sensors (`CMD_SCAN_SENSORS` / `bareconfig_scan_sensors`):** Triggers an on-demand bus probe across `50 kHz`, `100 kHz`, `400 kHz`, and `1 MHz` (`STANDARD_I2C_FREQUENCIES_HZ`), reporting each discovered `(sensor_type, bus_addr_or_cs, max_freq_hz)` in read-only scan result registers (`REG_SCAN_SENSOR_COUNT` at `0x1BD`, `REG_SCAN_SENSOR0..3`).
- **Manual Assignment (`bareconfig_assign_sensor`):** In **Calibration -> 0. On-Demand Sensor Discovery & Slot Assignment**, users select a target motor slot (`Motor 0..3`) and click **Assign**, writing `Sensor{i}Type` and `Sensor{i}BusAddr`, committing to Flash, and updating `{board_name}-{profile_name}.cfg`.
