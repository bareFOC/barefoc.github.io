---
layout: default
title: "bareConfig User Manual"
parent: "Tools"
has_children: true
nav_order: 1
permalink: /tools/bareconfig/
---

# bareConfig User Manual

`bareConfig` is the graphical workbench for setting up, flashing, calibrating, tuning, and monitoring **BareFOC** motor controllers and **BareBoot** bootloaders.

---

## 1. Launching bareConfig

### Web Browser (WebAssembly)
Open [https://barefoc.github.io/bareConfig/](https://barefoc.github.io/bareConfig/) in any modern browser.

### Desktop Application
```bash
cd bareFOC/bareConfig
cargo run --release
```

---

## 2. Navigation Overview

The top bar switches between three main workspaces:

- **Home:** Shows auto-detected adapters/probes, a **New Board** wizard (**BareFOC (`barefoc.cfg`)** or **BareBOOT (`bareboot.cfg`)**), and a grid of ready-to-use board presets (**Sync from GitHub** updates presets online).
- **Setup:** Automatically adapts to either **BareFOC Setup** or **BareBOOT Setup** based on the loaded `.cfg` file, with three tabs:
  1. **Overview & Bus** — Board pinout summary, live config validation, host bus settings, and **Apply & Connect**.
  2. **Flash** — Flash BareFOC firmware or BareBoot/Katapult bootloaders over SWD, UART, I2C/I3C, or CAN, with a **Preserve Calibration** toggle.
  3. **Config Editor** — Edit `.cfg` INI files directly; changes sync immediately to **Overview & Bus** and **Flash**.
- **Workbench:** Appears once connected to a running BareFOC board, giving access to **Calibration**, **Oscilloscope**, **Loop Tuning**, **Vector Scope**, **Control Table**, and **Bus Sniffer**.

On narrow screens (tablets or small windows under `900px`), sidebars automatically collapse into horizontal tabs above the workspace. The top-right bar also provides a **GitHub** shortcut, an **MCP** status button (desktop), and a **Theme** toggle (**System** / **Dark** / **Light**).

---

## 3. Supported Connections & Programmers

Click **Refresh** on the **Home** screen to scan for connected hardware:

- **USB Serial (UART):** `/dev/ttyACM*`, `/dev/ttyUSB*` (`115200..2000000` baud, default `250000`).
- **I2C Bus:** Linux `/dev/i2c-*` adapters.
- **I3C Bus:** Linux `/dev/i3c-*` adapters.
- **CAN Bus:** Linux SocketCAN (`can*`, `vcan*`).
- **SWD Programmer:** Raspberry Pi Debugprobe, ST-Link, WCH-Link, and CMSIS-DAP probes.
- **Simulation (Offline Demo):** Built-in virtual motor node for testing without hardware.

---

## Manual Sections

- [Setup & Flashing](/tools/bareconfig/setup-and-flashing/) — Board presets, `.cfg` editing, and flashing BareFOC / BareBoot.
- [Runtime Profiles & Sensors](/tools/bareconfig/runtime-profiles-and-sensors/) — Backing up/restoring `{board_name}-{profile_name}.cfg` INI profiles, scanning sensors, and assigning slots.
- [Workbench & Tuning](/tools/bareconfig/workbench-and-tuning/) — Calibration, 2-DOF boundaries, oscilloscope, PID tuning, and bus diagnostics.
- [AI Assistant (MCP)](/tools/bareconfig/mcp-server/) — Connecting AI tools to `bareConfig` on desktop.
