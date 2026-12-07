---
layout: default
title: "Microcontrollers"
parent: "Supported Hardware"
nav_order: 5
has_children: true
permalink: /microcontrollers/
---

# Microcontrollers

Hardware abstraction bridges in `barefoc-hal`. BareFOC maintains portable core algorithms by delegating silicon-specific peripheral control to target HAL bridge crates.

---

## Supported Microcontroller Architectures

1. [**STM32 Bridge (`barefoc-stm32`)**](/microcontrollers/stm32/):
   Targets ARM Cortex-M microcontrollers (STM32F4, STM32G4, STM32H5) using `embassy-stm32`. Provides complementary 6-PWM generation with dead-time, hardware timer quadrature decoding, STM32G4 CORDIC math acceleration, and internal OPAMP configuration.

2. [**ESP32 Bridge (`barefoc-esp32`)**](/microcontrollers/esp32/):
   Targets Espressif SoCs (ESP32, ESP32-S3, ESP32-C3, ESP32-C6) using `esp-hal`. Covers MCPWM complementary 6-PWM, LEDC 3-PWM fallback with `hpoint` center-alignment, and PCNT pulse counter encoders.

3. [**CH32 RISC-V Bridge (`barefoc-ch32`)**](/microcontrollers/ch32/):
   Targets WCH RISC-V microcontrollers (CH32V307) using `ch32-hal`. Complementary PWM generation, hardware dead-time, and system timer monotonic clocks.

4. [**RP2040 & RP2350 Bridge (`barefoc-rp`)**](/microcontrollers/rp/):
   Targets Raspberry Pi RP2040 (Cortex-M0+) and RP2350 (Cortex-M33) using `embassy-rp`. Slice-based 3-PWM and dead-time 6-PWM, PIO quadrature encoder, 4 KiB XIP flash NVM, and BareBoot USB/UART handoff.

5. [**Puya PY32 Bridge (`barefoc-py32`)**](/microcontrollers/py32/):
   Targets Puya PY32F072 (Cortex-M0+) and PY32F403 (Cortex-M4). Register-level TIM1 3-PWM and complementary 6-PWM with BDTR dead-time, ADC, 96-bit UID, and BareBoot handoff.

6. [**Nordic nRF Bridge (`barefoc-nrf`)**](/microcontrollers/nrf/):
   Targets Nordic nRF52840 (Cortex-M4F @ 64 MHz). EasyDMA center-aligned PWM for smart 3x-PWM/H-bridge drivers, 12-bit SAADC, TWIM bus control (<= 400 kHz), NVMC config storage, FICR UID, and GPREGRET BareBoot handoff. Code-only verification; hardware bring-up pending.
