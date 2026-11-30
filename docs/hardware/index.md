---
layout: default
title: "Supported Hardware"
nav_order: 9
has_children: true
permalink: /hardware/
description: "Supported gate drivers, inverters, position sensors, encoders, and current sensing topologies in BareFOC."
---

# Supported Hardware

BareFOC decouples core Field Oriented Control algorithms from silicon-specific peripherals via `embedded-hal` v1.0 traits and `bare-bsp` board manifests. Use the hardware tree below to explore supported power stages, position sensors, and current-sensing topologies.

## Hardware Support Tree

```text
Supported Hardware
├── Drivers & Inverters (/drivers/)
│   ├── Driver Traits (/drivers/driver_traits/)
│   ├── PWM Gate Drivers (/drivers/bldc_drivers/)
│   │   ├── BLDCDriver3PWM (3-PWM / INH+INL)
│   │   ├── BLDCDriver6PWM (6-PWM complementary + dead-time)
│   │   └── StepperDriver2PWM / StepperDriver4PWM / DCDriver
│   └── Smart Gate Drivers (drv83xx-rs) (/drivers/smart_gate_drivers/)
│       ├── TI DRV8311 (3x PWM + SPI / status)
│       ├── TI DRV8316 (3x/6x PWM + SPI config & diagnostics)
│       ├── TI DRV8323 / DRV8353 (SPI smart gate drivers)
│       └── TI DRV8411A (Dual H-bridge + IPROPI current mirror)
├── Sensors & Encoders (/sensors/)
│   ├── The Sensor Trait (/sensors/sensor_trait/)
│   ├── Magnetic Encoders (/sensors/magnetic_sensors/)
│   │   ├── MT6701 (SSI / I2C)
│   │   ├── AS5600 / AS5048A / AS5047P (I2C / SPI)
│   │   ├── MA730 / TLE5012B (SPI)
│   │   └── TMAG5273 (3D Hall I2C)
│   ├── Quadrature Encoders (/sensors/quadrature_encoders/)
│   ├── Hall Effect Sensors (/sensors/hall_sensors/)
│   ├── AnySensor Dynamic Dispatch (/sensors/any_sensor/)
│   └── Multi-Zone Temperature Sensing (/sensors/temperature/)
└── Current Sensing (/current_sensing/)
    ├── The CurrentSense Trait (/current_sensing/current_sense_trait/)
    ├── Inline Current Sensing (/current_sensing/inline/)
    ├── Low-Side Current Sensing (/current_sensing/lowside/)
    └── Current Mirror Sensing (/current_sensing/current_mirror/)
```

## Hardware Categories

| Category | Overview | Key Supported Devices & Topologies |
|---|---|---|
| **[Drivers & Inverters](/drivers/)** | Power-stage abstractions and smart gate drivers | `BLDCDriver3PWM`, `BLDCDriver6PWM`, `DRV8311`, `DRV8316`, `DRV8323`, `DRV8411A` |
| **[Sensors & Encoders](/sensors/)** | Rotor angle, velocity, and thermal sensing | `MT6701`, `AS5600`, `AS5048A`, `TMAG5273`, ABI Quadrature, 120 deg Hall, NTC/Internal Temp |
| **[Current Sensing](/current_sensing/)** | Phase current reconstruction for torque FOC | Inline Shunt, Low-Side Shunt, Current Mirror (`IPROPI` / `SOx`) |
