---
layout: default
title: "Setup & Flashing"
parent: "bareConfig User Manual"
nav_order: 1
permalink: /tools/bareconfig/setup-and-flashing/
---

# Setup & Flashing

Use **Home** and **Setup** to configure board hardware and flash either **BareFOC** motor firmware or **BareBoot** bootloaders.

---

## 1. Choosing or Creating a Board Config

- **From Home Presets:** Click any board card (such as FishyServo, Miniata, or MicroSpora) to load its `barefoc.cfg` into **Setup**. Use **Sync from GitHub** to fetch the latest presets.
- **New Board:** Click **New Board** and choose either **BareFOC (`barefoc.cfg`)** or **BareBOOT (`bareboot.cfg`)**. **Setup** detects the file type automatically.

---

## 2. Overview & Bus

The **Overview & Bus** tab shows:
- **Hardware Pinout & Validation:** Immediately flags missing pins, bus mismatches (for example, an I2C sensor assigned to an SPI bus), or safety limit violations.
- **Host Bus Parameters:** Auto-populated from the `.cfg` (protocol, bitrate, node address, or serial port).
- **Apply & Connect:** Connects to the target board over the selected bus and opens the **Workbench** tab once verified.

---

## 3. Flashing Firmware & Bootloaders

Open the **Flash** tab to program a board:

1. Select the target connection (**SWD Programmer**, **UART**, **I2C/I3C**, or **CAN**).
2. Choose whether to flash the **BareFOC Application** or the **BareBoot / Katapult Bootloader**.
3. Keep **Preserve Calibration** enabled when updating application firmware so saved motor/sensor calibration and runtime profiles in Flash are kept intact.
4. Click **Flash** and watch progress in the built-in log console.

> **Tip:** When switching a board's bootloader protocol (for example, UART to I3C), flash the matching application firmware at the same time so the host port remains responsive.

---

## 4. Config Editor

The **Config Editor** tab lets you inspect and edit the `.cfg` INI text directly. Any valid edit updates **Overview & Bus** and **Flash** immediately.
