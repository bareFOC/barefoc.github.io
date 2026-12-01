---
layout: default
title: "Parity Matrix"
parent: "Home"
nav_order: 2
description: "SimpleFOC parity overview, detailed subsystem parity matrix, and architectural comparison between Arduino SimpleFOC and BareFOC."
permalink: /parity/
---

# SimpleFOC Parity Matrix

BareFOC is an embedded Rust port of the [Arduino SimpleFOC](https://simplefoc.com) motor control library, targeting `#![no_std]` real-time microcontrollers via the `embedded-hal` 1.0 trait ecosystem. This page tracks algorithmic, driver, protocol, and platform parity with upstream Arduino SimpleFOC.

---

## 1. Upstream Parity Overview

The status of BareFOC features relative to upstream Arduino SimpleFOC is categorized into three levels:
- **Parity**: Direct port of SimpleFOC algorithms, mathematical models, control loops, and driver behaviors.
- **Exceeds Parity (Extended)**: Additional modules, zero-allocation Rust architecture, or specialized tooling conveniences not present in the upstream Arduino library.
- **Lacks Parity (Not Ported)**: Upstream SimpleFOC features or legacy microcontroller platforms (e.g., 8-bit AVR) that are currently unimplemented or outside BareFOC's 32-bit scope.

| Functional Domain | Parity Status | Description |
|---|:---:|---|
| **Coordinate Transforms & Math** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Forward/Inverse Clarke, Forward/Inverse Park, SVPWM, SinePWM |
| **Control Regimes & PID Loops** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Angle, Velocity, Torque (Voltage, DC Current, FOC Current) |
| **BLDC & Stepper Motor Topologies** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 3-phase BLDC, 2-phase Stepper, Hybrid Stepper, Brushed DC |
| **Inverter Driver Interfaces** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 3-PWM, 6-PWM complementary with dead-time, 4-PWM, 2-PWM |
| **Sensor Trait & Implementations** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Magnetic SPI, Magnetic I2C, PWM, Quadrature ABI, Digital Hall |
| **Current Sensing Systems** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Inline, Low-side, phase alignment, Clarke/Park current calculation |
| **SimpleFOC Commander Grammar** | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Full compatibility with SimpleFOC ASCII serial command syntax |
| **Multi-Axis Kinematics & Transmissions** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Reduction ratios, leadscrews, 2-DOF differential coupling, unwrapping |
| **Universal Control Table & Motor Bank** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Standardized 512-byte memory map with 4-axis motor parameter bank |
| **ODrive GUI & Fibre RPC Protocol** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Binary RPC protocol natively compatible with ODrive Web GUI |
| **MultiBus Protocol & Burst Telemetry** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Register server for I2C/SPI with 32-byte burst read and hooks |
| **Software-in-the-Loop (SIL) Engine** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | 4th-order ODE electromechanical simulation with mock peripherals |
| **Hardware Bootloader Hand-Off** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Dynamic vector table mailbox hand-off with guaranteed PWM disarm |
| **Flash Ping-Pong Persistence** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Atomic dual-slot flash rotation with 32-bit CRC verification |
| **Silicon Unique ID (`HardwareUid`)** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Silicon electronic serial extraction across STM32, ESP32, RP2350, CH32 |
| **Real-Time Terminal (RTT) Transport** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Embedded SWD debug channel streaming via `embedded-io` |
| **Memory & Execution Safety** | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | `#![no_std]`, zero heap allocation, compile-time memory safety |
| **Target Architecture Breadth** | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | Focuses on 32-bit Cortex-M, ESP32, RISC-V; excludes 8-bit AVR / SAMD21 |
| **Arduino IDE Library Manager** | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | BareFOC uses Cargo and Crates.io; not distributed via Arduino IDE |
| **High-Side Current Sensing** | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | High-side sensing drivers are currently not ported |

---

## 2. Detailed Parity Matrix by Subsystem

### A. Core Mathematical Engines & Transforms

| Algorithm / Feature | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Clarke Transform** | `_clarke()` | `barefoc::math::clarke()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Identical forward 3-phase to 2-phase orthogonal transform |
| **Inverse Clarke Transform** | `_inv_clarke()` | `barefoc::math::inv_clarke()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Reconstructs phase voltages from $\alpha$-$\beta$ frame |
| **Park Transform** | `_park()` | `barefoc::math::park()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Projects stationary $\alpha$-$\beta$ coordinates onto rotating $d$-$q$ frame |
| **Inverse Park Transform** | `_inv_park()` | `barefoc::math::inv_park()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Transforms rotating $d$-$q$ setpoints back to stationary $\alpha$-$\beta$ |
| **Space Vector PWM (SVPWM)** | Included | `barefoc::math::space_vector_pwm()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Maximizes bus voltage utilization by $\approx 15.5\%$ |
| **Sinusoidal Modulation** | Included | `barefoc::math::sine_pwm()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Pure sinusoidal duty cycle modulation |
| **Trapezoidal 120° / 150° Modulation** | Included | `barefoc::math::trapezoidal_pwm()` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Six-step and extended-conduction commutation |
| **Float Math Engine** | `math.h` (`sin`, `cos`) | `libm` (`sinf`, `cosf`) | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | `#![no_std]` software float math using `libm` |

---

### B. Control Loops, Regimes & Signal Conditioning

| Feature | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Torque Control: Voltage** | `MotionControlType::torque` | `OperatingMode::Torque` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Direct voltage vector angle alignment |
| **Torque Control: DC Current** | `TorqueControlType::dc_current` | `TorqueControlType::dc_current` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Uses single current magnitude feedback |
| **Torque Control: FOC Current** | `TorqueControlType::foc_current` | `TorqueControlType::foc_current` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Full closed-loop $i_d = 0$, $i_q = I_{\text{target}}$ control |
| **Velocity Closed Loop** | `MotionControlType::velocity` | `OperatingMode::Velocity` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Cascaded angle derivative PID loop |
| **Position Closed Loop** | `MotionControlType::angle` | `OperatingMode::Position` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Single-turn angle P control $[-\pi, +\pi]$ |
| **Multi-Turn Position** | Limited | `OperatingMode::MultiTurnPosition` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Dedicated extended unwrapped position accumulator |
| **Current-Based Position** | Limited | `OperatingMode::CurrentBasedPosition`| <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Active current clamping during position moves |
| **Open-Loop Regimes** | Voltage, Velocity, Angle | Voltage, Velocity, Angle | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Deterministic open-loop commutation modes |
| **PID Anti-Windup Clamping** | Integrated | Integrated | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Integrator saturation prevention |
| **PID Output Ramp Limiting** | Integrated | Integrated | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Limits rate of change of output per iteration |
| **PID Derivative Filter** | First-order LPF | First-order LPF | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Low-pass filtered derivative on error signal |
| **Monotonic Timing Source** | Global `millis()`/`micros()` | Trait-based `Clock` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Allows deterministic mock clocks, Embassy, or RTIC |

---

### C. Actuator Topologies & Kinematics

| Feature | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Brushless DC (BLDC)** | `BLDCMotor` | `BLDCMotor` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 3-phase permanent magnet synchronous motors |
| **Stepper Motor FOC** | `StepperMotor` | `StepperMotor` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 2-phase bipolar stepper FOC control |
| **Hybrid Stepper** | Partial / Community | `HybridStepperMotor` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Dual-regime open-loop / closed-loop with stall detection |
| **Brushed DC Motor** | Community drivers | `DCMotor` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Single-phase H-bridge closed-loop PID control |
| **1-DOF Joint Modeling** | Not supported | `barefoc::kinematics::Joint1DOF` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Models gear reductions, leadscrews, and limits |
| **2-DOF Differential Joint** | Not supported | `barefoc::kinematics::Joint2DOF` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Differential kinematics for wrist and pan/tilt mechanisms |
| **Trapezoidal Trajectory Profile**| Limited / External | `TrapezoidalTrajectory` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Real-time position, velocity, and acceleration profiling |
| **Actuator Multi-Axis Assembly** | Not supported | `ActuatorAssembly` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Multi-motor coordination up to 4 axes per controller |

---

### D. Sensors & Encoders

| Sensor Type | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Magnetic Sensor SPI** | `MagneticSensorSPI` | `MagneticSensorSPI` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 14-bit, 12-bit SPI encoders with parity checks |
| **Magnetic Sensor I2C** | `MagneticSensorI2C` | `MagneticSensorI2C` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | AS5600, AS5048B, and compatible I2C sensors |
| **Magnetic Sensor PWM** | `MagneticSensorPWM` | `MagneticSensorPWM` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Duty-cycle pulse length encoding |
| **Quadrature Encoder (ABI)** | `Encoder` | `Encoder` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Hardware timer or GPIO interrupt quadrature inputs |
| **Digital Hall Sensors** | `HallSensor` | `HallSensor` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 3-phase 60°/120° commutation sectors |
| **MagnTek MT6701 SSI Driver** | In `Arduino-FOC-drivers`| `mt6xxx-rs` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Fast SSI bus interface with CRC validation |
| **TI TMAG5273 3D Hall** | In `Arduino-FOC-drivers`| `tmag-rs` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | I2C 3D Hall angle and temperature sensor |

---

### E. Gate Inverter Drivers

| Driver Topology | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **BLDC 3-PWM** | `BLDCDriver3PWM` | `BLDCDriver3PWM` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | 3 half-bridges with individual PWM |
| **BLDC 6-PWM** | `BLDCDriver6PWM` | `BLDCDriver6PWM` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Complementary PWM with hardware dead-time |
| **Stepper 4-PWM** | `StepperDriver4PWM` | `StepperDriver4PWM` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Dual full-bridge stepper drive |
| **Stepper 2-PWM** | `StepperDriver2PWM` | `StepperDriver2PWM` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Step/direction or dual half-bridge drive |
| **TI DRV8316 / DRV8311 Drivers**| In `Arduino-FOC-drivers`| `drv83xx-rs` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | SPI register diagnostics, PGA gain, and fault flags |

---

### F. Current Sensing & Phase Alignment

| Architecture | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Inline Current Sensing** | `InlineCurrentSense` | `InlineCurrentSense` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Shunt resistors in series with motor phases |
| **Low-Side Current Sensing** | `LowsideCurrentSense` | `LowsideCurrentSense` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Synchronized ADC reading at bottom PWM peaks |
| **Phase Alignment (`driver_align`)** | Integrated | Integrated | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Automates current sensor gain sign and phase mapping |
| **Current Reconstruction** | Clarke & Park | Clarke & Park | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Computes $i_d$ and $i_q$ from measured phase currents |
| **High-Side Current Sensing** | Partial / Experimental | Not supported | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | Currently omitted in favor of inline/low-side |

---

### G. Communication Protocols & Diagnostics

| Protocol / Tool | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **Commander ASCII Protocol** | `Commander` | `barefoc-commander` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | SimpleFOC command grammar compatibility |
| **Smart Servo Commander** | Not supported | `SmartServoCommander` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Multi-motor setpoints, kinematics, and bootloader |
| **ODrive Web GUI (Fibre RPC)** | Not supported | `barefoc-fibre` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Binary RPC over WebSerial for ODrive GUI |
| **MultiBus Protocol (I2C/SPI)** | Not supported | `barefoc-multibus` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Register server with 32-byte telemetry burst window |
| **CAN Bus Frame Architecture** | Community examples | `barefoc::communication::can` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | Standardized 8-byte setpoints, feedback, and boot triggers |
| **SEGGER RTT Transport** | Not supported | `barefoc-rtt` | <i class="fa fa-plus-circle bfoc-ico-ext" aria-hidden="true"></i> **Exceeds Parity** | High-speed SWD debugging implementing `embedded-io` |
| **SimpleFOCStudio Integration** | Supported via ASCII | Supported via ASCII | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Compatible with the Python SimpleFOCStudio GUI |

---

### H. Platform Hardware Support

| Microcontroller Platform | SimpleFOC (C++) | BareFOC (Rust) | Status | Notes |
|---|:---:|:---:|:---:|---|
| **STM32 (Cortex-M4/M7/M33)** | Primary platform | `barefoc-stm32` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | Advanced timer 6-PWM, ADC injected sampling, flash |
| **ESP32 / ESP32-S3** | Primary platform | `barefoc-esp32` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | MCPWM, LEDC, PCNT pulse accumulation |
| **Raspberry Pi RP2040 / RP2350** | Arduino-Pico core | `barefoc-rp` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | RP2350 dual-core ARM Cortex-M33 / Hazard3 RISC-V |
| **CH32 RISC-V (WCH)** | Partial / Community | `barefoc-ch32` | <i class="fa fa-check-circle bfoc-ico-ok" aria-hidden="true"></i> **Parity** | QingKe RISC-V timer PWM and ADC sampling |
| **8-Bit AVR (ATMega328P)** | Supported | Not supported | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | BareFOC targets 32-bit embedded platforms |
| **SAMD21 / SAMD51** | Supported | Not supported | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | Can be implemented via generic `embedded-hal` |
| **Teensy / NXP i.MX RT** | Supported | Not supported | <i class="fa fa-minus-circle bfoc-ico-warn" aria-hidden="true"></i> **Lacks Parity** | Can be implemented via generic `embedded-hal` |

---

## 3. Software Architecture & Design Differences

```mermaid
graph LR
    subgraph Upstream ["Arduino SimpleFOC (C++)"]
        CPP_ALLOC["Dynamic Memory / C++ RTTI<br/>Virtual function dispatch • Heap pointers"]
        CPP_TIME["Arduino Core Dependency<br/>Global millis() / micros() • Wiring.h"]
        CPP_HAL["Chip-Specific Inlining<br/>#ifdef STM32 / ESP32 branching in core"]
    end

    subgraph BareFOC ["BareFOC (Rust)"]
        RS_NOSTD["Strict #![no_std]<br/>Zero-heap • Monomorphized static traits"]
        RS_CLOCK["Decoupled Clock Trait<br/>Mockable • Embassy & RTIC compatible"]
        RS_HAL["embedded-hal 1.0<br/>Clean platform crate isolation (barefoc-hal)"]
    end

    Upstream -.->|"Architecture Porting"| BareFOC
```

### Key Architectural Differences

1. **Memory Model & Allocation**:
   - *SimpleFOC*: Utilizes C++ virtual tables, dynamic object instantiation, and pointers.
   - *BareFOC*: Strict `#![no_std]` zero-allocation design. All data structures, buffers, and parsers are statically bounded at compile time without dynamic heap allocation.

2. **Hardware Abstraction Boundary**:
   - *SimpleFOC*: Embeds architecture-specific `#ifdef` macros throughout the core library to support various Arduino boards.
   - *BareFOC*: Strict separation of concerns. The core `bareFOC` crate contains purely hardware-independent algorithms, mathematical transforms, and traits. Silicon-specific drivers reside in dedicated crates (`barefoc-stm32`, `barefoc-esp32`, `barefoc-rp`, `barefoc-ch32`) adhering to `embedded-hal` 1.0.

3. **Asynchronous & Multi-Rate Execution**:
   - *SimpleFOC*: Typically executes inside the standard Arduino `loop()` function, combining sensor reading, PID computation, PWM modulation, and serial communications in a single cooperative thread.
   - *BareFOC*: Designed for cooperative multitasking and interrupt-driven execution (such as Embassy and RTIC). Fast control loops (e.g. 20 kHz current loops) run inside high-priority timer interrupts, while telemetry, trajectory generation, and multi-transport communications execute in lower-priority background tasks.
