---
layout: default
title: "Feature Catalog"
parent: "Home"
nav_order: 1
description: "Comprehensive feature catalog of BareFOC and exclusive embedded Rust architectural additions."
permalink: /features/
---

# BareFOC Feature Catalog

BareFOC is an embedded Rust port of the [Arduino SimpleFOC](https://simplefoc.com) motor control library, targeting `#![no_std]` real-time microcontrollers via the `embedded-hal` 1.0 trait ecosystem. While faithfully maintaining algorithmic and mathematical alignment with SimpleFOC, BareFOC incorporates design adaptations required for bare-metal `#![no_std]` environments, multi-axis robotics, and modern embedded Rust tooling.

For a subsystem-by-subsystem comparison against Arduino SimpleFOC, see the [Parity Matrix](/parity/).

---

## BareFOC Additions & Quality-of-Life Conveniences

Arduino SimpleFOC provides an accessible, versatile, and well-designed foundation for motor control across educational, maker, and hobbyist platforms.

When porting these algorithms to embedded Rust, BareFOC introduced several design adaptations and supplementary modules. These additions primarily address the constraints of bare-metal `#![no_std]` microcontrollers, integration with modern Rust embedded tooling, and specific multi-axis robotics requirements:

```mermaid
flowchart TD
    subgraph Core ["Embedded Rust Foundations"]
        NOSTD["Strict #![no_std] Operation<br/>Deterministic stack memory without heap allocation"]
        CLOCK["Trait-Based Clock Abstraction<br/>Decoupled from global Arduino timing functions"]
        UID["Silicon Unique ID (HardwareUid)<br/>Reads factory serial numbers for bus addressing"]
        WDG["Watchdog + FocPlatform<br/>Hardware-agnostic board service traits"]
    end

    subgraph Actuation ["Actuator & Storage Helpers"]
        TABLE["Standardized 512-Byte Control Table<br/>Structured EEPROM/RAM register layout with 4-axis bank"]
        FLASH["Dual-Slot Flash Storage (ConfigStorage)<br/>CRC32-verified ping-pong flash persistence"]
        KIN["Kinematic & Transmission Helpers<br/>Gear reductions, leadscrews, and differential joints"]
    end

    subgraph CommSim ["Tooling & Diagnostics"]
        FIBRE["ODrive Web GUI Compatibility<br/>Fibre binary RPC for browser-based oscilloscope tuning"]
        MULTIBUS["MultiBus Register Protocol<br/>32-byte burst telemetry reading and command hooks"]
        SIM["Headless SIL Simulation Engine<br/>Host-based electromechanical physics for offline testing"]
        BOOT["Bootloader Hand-Off Utility<br/>Safe PWM disarm and mailbox hand-off to Katapult"]
    end

    Core --> Actuation
    Actuation --> CommSim
```

### Overview of BareFOC Additions

1. **Strict `#![no_std]` Zero-Heap Design**:
   Because many real-time microcontrollers operate without dynamic memory allocators, all core algorithms, state machines, and register maps execute strictly on the stack or in static memory with zero runtime heap allocation (`alloc`-free). Memory usage is deterministic and known at compile time.

2. **Trait-Based Monotonic `Clock` Abstraction**:
   Rather than relying on global Arduino `millis()` or `micros()` functions, timing is abstracted behind the `barefoc::traits::Clock` trait. This allows applications to use RTIC monotonic timers, Embassy async timers, or inject deterministic mock clocks for automated unit testing on the host without real hardware.

3. **Standardized 512-Byte Control Table (`barefoc::control_table`)**:
   Designed for multi-axis smart actuators and modular servos, this module provides a structured register layout with explicit boundaries between non-volatile configuration memory (EEPROM: `0x00..0xDF`, 224 bytes) and volatile operational telemetry (RAM: `0xE0..0x1FF`, 288 bytes), including a dedicated 4-axis motor parameter bank (`0x60..0xDF`, 32 bytes per motor).

4. **Kinematic & Transmission Utilities (`barefoc::kinematics`)**:
   Supplementary helpers for common mechanical configurations, including gear reduction ratios, leadscrew translation, 1-DOF and 2-DOF differential joint kinematics, and continuous multi-turn shaft angle unwrapping (`MultiTurnAccumulator`).

5. **Headless Software-in-the-Loop Simulation (`barefoc-sim`)**:
   A lightweight, host-based electromechanical simulation harness implementing coupled state equations for electrical $d$-$q$ dynamics and Newtonian rotational physics. This allows algorithms and control loops to be tested and validated offline on desktop machines without physical motor hardware.

6. **ODrive Web GUI Tooling Compatibility (`barefoc-fibre`)**:
   An optional communication bridge implementing the binary Fibre RPC protocol, allowing developers who prefer browser-based graphical tuning to connect to the official [ODrive Web GUI](https://gui.odriverobotics.com) alongside SimpleFOCStudio.

7. **MultiBus Register Framework (`barefoc-multibus`)**:
   A descriptor-based register server for addressable multi-drop buses (I2C, SPI, I3C), offering convenient 32-byte telemetry burst reads and autonomous command self-clearing hooks (`CMD_SAVE_CONFIG`, `CMD_REBOOT_BOOTLOADER`).

8. **Bootloader Hand-Off Utility (`BootloaderHandoff`)**:
   A standardized hand-off helper targeting Katapult/BareBoot bootloaders. It ensures gate driver outputs are safely disarmed into high-impedance coast mode before writing a request token to SRAM and executing a soft-reset.

9. **Dual-Slot Flash Persistence (`ConfigStorage`)**:
   A simple on-chip flash storage driver providing atomic ping-pong slot rotation, CRC32 verification, and wear leveling for boards lacking dedicated external EEPROM ICs.

10. **Silicon Electronic Signature Trait (`HardwareUid`)**:
    A lightweight hardware trait to read factory-programmed unique electronic signatures across STM32, ESP32, RP2350, and CH32 microcontrollers, simplifying node address assignment on shared multi-drop buses.

11. **SEGGER RTT Stream Transport (`barefoc-rtt`)**:
    A convenience stream adapter implementing `embedded-io` over SWD debug probe RTT channels, enabling console logging and Commander CLI interaction without dedicating hardware UART pins.

12. **Guided Motor Calibration State Machine (`CalibrationStateMachine`)**:
    A non-blocking, multi-stage calibration engine operating under safe low-voltage clamps (`CALIBRATION_VOLTAGE`, register `0x24`, default 1.5 V). It guides electrical zero alignment, phase direction discovery, and pole pair verification without violent jerks, persisting calibration to non-volatile flash to enable silent fast boot (< 1 ms) on future power cycles.

13. **Declarative Application Macro (`barefoc_app!`)**:
    A concise macro reducing board initialization boilerplate from >1,000 lines to under 25 lines of declarative Rust, wiring driver PWM pins, sensor buses, static Embassy async tasks (20 kHz FOC loop, 1 kHz comms), and unified transport bridges into the shared Universal Control Table.

14. **Hardware-Agnostic HAL Portability Traits**:
    A set of `#![no_std]` interfaces — `Watchdog` (independent watchdog + BareBoot boot-loop guard), `BlobStorage` (keyed variable-length flash records), `CsaGainControl` (programmable current-sense gain), `MultiBusTarget` (I2C/I3C/SPI target polling), bootloader bus-metadata hand-off via `set_active_bus`, and the top-level `FocPlatform` bundle — decouple runners from chip-specific HAL crates so the same logic runs on STM32, RP, PY32, ESP32, and CH32. See [HAL Portability Traits](/platforms/hal_portability_traits/).
