---
layout: default
title: "Platform & Boot"
parent: "Cores & Protocol"
nav_order: 3
has_children: true
permalink: /platforms/
---

# Platform & Boot

BareFOC provides portable `#![no_std]` system services for bootloader hand-off, power-loss-resilient Flash configuration persistence, silicon unique IDs, and zero-host-setup autonomous deployment.

---

## Core Platform Services

1. [**Bootloader Soft-Reset (`barefoc::traits::bootloader`)**](/platforms/bootloader/):
   Coordinating safe PWM disarm and soft-resets into BareBoot bootloaders using dynamic SRAM mailbox tokens.

2. [**Flash Configuration Persistence (`barefoc::traits::storage`)**](/platforms/flash_storage/):
   Power-loss-resilient dual-sector ping-pong Flash storage with sequence tracking and IEEE 802.3 CRC32 data integrity verification.

3. [**Hardware Unique ID (`barefoc::traits::uid`)**](/platforms/hardware_uid/):
   Factory silicon electronic serial number abstractions across STM32, RP2040/RP2350, ESP32, and CH32 with zero-heap canonical hex formatting.

4. [**Flash Once and Play Architecture**](/platforms/flash_once_play/):
   Autonomous multi-tier address binding, cold boot setpoint hydration (zero startup jerk), MultiBus-to-NVM parameter persistence, and 2 ms overcurrent emergency stall protection.

5. [**HAL Portability Traits**](/platforms/hal_portability_traits/):
   Hardware-agnostic `#![no_std]` interfaces — `Watchdog`, `BlobStorage`, bootloader bus metadata hand-off, `CsaGainControl`, `MultiBusTarget`, and the top-level `FocPlatform` bundle — that let runners reuse the same logic across STM32, RP, PY32, ESP32, and CH32 HALs.
