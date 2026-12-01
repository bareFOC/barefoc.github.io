---
layout: default
title: "Supported Hardware"
nav_order: 3
has_children: true
permalink: /hardware/
description: "Supported gate drivers, inverters, position sensors, encoders, and current sensing topologies in BareFOC."
---

# Supported Hardware

BareFOC decouples core Field Oriented Control algorithms from silicon-specific peripherals via `embedded-hal` v1.0 traits and `bare-bsp` board manifests. Use the hardware tree below to explore supported power stages, position sensors, and current-sensing topologies.

[Motors](/actuators/){: .btn .btn-docs }
[Drivers](/drivers/){: .btn .btn-docs }
[Sensors](/sensors/){: .btn .btn-docs }
[Current Sense](/current_sensing/){: .btn .btn-docs }
[Microcontrollers](/microcontrollers/){: .btn .btn-docs }

## Hardware Support Tree

```mermaid
flowchart LR
    ROOT["Supported Hardware"]

    ROOT --> ACT["Actuators & Motors"]
    ACT --> BLDC["BLDC Motors"]
    ACT --> STEP["Stepper Motors"]
    ACT --> HYB["Hybrid Steppers"]
    ACT --> DC["Brushed DC Motors"]

    ROOT --> DRV["Drivers & Inverters"]
    DRV --> DTR["Driver Traits"]
    DRV --> BPWM["BLDC Drivers<br/>3PWM / 6PWM"]
    DRV --> STPD["Stepper Drivers<br/>4PWM / 2PWM"]
    DRV --> DCD["DC Drivers<br/>1PWM / 2PWM"]
    DRV --> SMART["Smart Drivers (drv83xx-rs)<br/>DRV8311 / DRV8316 / DRV8323 / DRV8353 / DRV8411A"]

    ROOT --> SNS["Sensors & Encoders"]
    SNS --> STR["The Sensor Trait"]
    SNS --> ANYS["AnySensor Dynamic Dispatch"]
    SNS --> MAG["Magnetic Encoders<br/>MT6701 / AS5600 / AS5048A / AS5047P<br/>MA730 / TLE5012B"]
    SNS --> QUAD["Quadrature Encoders"]
    SNS --> HALL["Hall Effect Sensors"]
    SNS --> SNS3D["3D Sensors<br/>TMAG5273 (tmag-rs)"]
    SNS --> TEMP["Multi-Zone Temperature Sensing"]

    ROOT --> CS["Current Sensing"]
    CS --> CTR["The CurrentSense Trait"]
    CS --> INL["Inline Current Sensing"]
    CS --> LOW["Low-Side Current Sensing"]
    CS --> MIR["Current Mirror Sensing"]

    ROOT --> MCU["Microcontrollers"]
    MCU --> STM["STM32 Bridge"]
    MCU --> ESP["ESP32 Bridge"]
    MCU --> CH32["CH32 RISC-V Bridge"]
    MCU --> RP["RP2040 / RP2350 Bridge"]
    MCU --> PY32["Puya PY32 Bridge"]

    click ACT "/actuators/" "Actuators & Motors"
    click BLDC "/actuators/bldc/" "BLDC Motors"
    click STEP "/actuators/stepper/" "Stepper Motors"
    click HYB "/actuators/hybrid_stepper/" "Hybrid Steppers"
    click DC "/actuators/dc_motors/" "Brushed DC Motors"

    click DRV "/drivers/" "Drivers & Inverters"
    click DTR "/drivers/driver_traits/" "Driver Traits"
    click BPWM "/drivers/bldc_drivers/" "BLDC Drivers"
    click STPD "/drivers/stepper_drivers/" "Stepper Drivers"
    click DCD "/drivers/dc_drivers/" "DC Drivers"
    click SMART "/drivers/smart_gate_drivers/" "Smart Drivers"

    click SNS "/sensors/" "Sensors & Encoders"
    click STR "/sensors/sensor_trait/" "The Sensor Trait"
    click ANYS "/sensors/any_sensor/" "AnySensor Dynamic Dispatch"
    click MAG "/sensors/magnetic_sensors/" "Magnetic Encoders"
    click QUAD "/sensors/quadrature_encoders/" "Quadrature Encoders"
    click HALL "/sensors/hall_sensors/" "Hall Effect Sensors"
    click SNS3D "/sensors/3d_sensors/" "3D Sensors"
    click TEMP "/sensors/temperature/" "Multi-Zone Temperature Sensing"

    click CS "/current_sensing/" "Current Sensing"
    click CTR "/current_sensing/current_sense_trait/" "The CurrentSense Trait"
    click INL "/current_sensing/inline/" "Inline Current Sensing"
    click LOW "/current_sensing/lowside/" "Low-Side Current Sensing"
    click MIR "/current_sensing/current_mirror/" "Current Mirror Sensing"

    click MCU "/microcontrollers/" "Microcontrollers"
    click STM "/microcontrollers/stm32/" "STM32 Bridge"
    click ESP "/microcontrollers/esp32/" "ESP32 Bridge"
    click CH32 "/microcontrollers/ch32/" "CH32 RISC-V Bridge"
    click RP "/microcontrollers/rp/" "RP2040 & RP2350 Bridge"
    click PY32 "/microcontrollers/py32/" "Puya PY32 Bridge"
```

## Hardware Categories

| Category | Overview | Key Supported Devices & Topologies |
|---|---|---|
| <i class="fa fa-cog bfoc-ico-blue" aria-hidden="true"></i> **[Actuators & Motors](/actuators/)** | Electromagnetic motor topologies and state machines | `BLDCMotor`, `StepperMotor`, `HybridStepperMotor`, `DCMotor` |
| <i class="fa fa-bolt bfoc-ico-amber" aria-hidden="true"></i> **[Drivers & Inverters](/drivers/)** | Power-stage abstractions and smart gate drivers | `BLDCDriver3PWM`, `BLDCDriver6PWM`, `DRV8311`, `DRV8316`, `DRV8323`, `DRV8411A` |
| <i class="fa fa-compass bfoc-ico-cyan" aria-hidden="true"></i> **[Sensors & Encoders](/sensors/)** | Rotor angle, velocity, and thermal sensing | `MT6701`, `AS5600`, `AS5048A`, `TMAG5273`, ABI Quadrature, 120 deg Hall, NTC/Internal Temp |
| <i class="fa fa-tachometer bfoc-ico-green" aria-hidden="true"></i> **[Current Sensing](/current_sensing/)** | Phase current reconstruction for torque FOC | Inline Shunt, Low-Side Shunt, Current Mirror (`IPROPI` / `SOx`) |
| <i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> **[Microcontrollers](/microcontrollers/)** | Silicon-specific `barefoc-hal` peripheral bridges | `STM32` (`F4`/`G4`/`H5`), `ESP32` (`S3`/`C3`/`C6`), `CH32` (`CH32V307`), `RP2040`/`RP2350`, `PY32` (`F072`/`F403`) |
