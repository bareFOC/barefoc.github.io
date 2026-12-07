---
layout: default
title: "Smart Drivers"
nav_order: 5
parent: "Drivers"
permalink: /drivers/smart_gate_drivers/
---

# Smart Gate Drivers (`drv83xx-rs`)

Modern smart gate drivers integrate serial communication buses (SPI/tSPI) to configure current sense amplifier (CSA) gains, set dead-time values, detect over-temperature/over-current faults, and manage charge pumps.

The `drv83xx-rs` crate within the BareFOC workspace provides dedicated drivers for Texas Instruments motor driver ICs.

```mermaid
flowchart LR
    MCU["MCU SPI / tSPI"] -->|"16-bit / 24-bit / 32-bit Frame"| DRV["drv83xx-rs Driver"]
    subgraph SmartIC ["TI Smart Gate Driver (DRV8316 / DRV8311)"]
        DRV --> CFG["PWM Mode & Slew Rate"]
        DRV --> CSA["CSA Gain & VREF"]
        DRV --> OCP["OCP / OVP / OTW Faults"]
    end
    CFG --> Stage["3-Phase MOSFET Bridge"]
    OCP -.->|"nFAULT Interrupt"| MCU
```

<div class="bfoc-viz" data-viz="smart_driver_spi_stage"></div>

---

## 1. Texas Instruments DRV8316

The DRV8316 integrates 40V, 8A peak low-$R_{DS(on)}$ MOSFETs and three current sense amplifiers:
- 16-bit SPI register configuration.
- Selectable CSA gain (150 mV/A, 300 mV/A, 600 mV/A, 1200 mV/A).
- Active dynamic braking and hardware cycle-by-cycle overcurrent protection (OCP).

Specialized smart gate drivers (`drv8311`, `drv8316`, `drv8411a`) auto-infer `topology` (`half_bridge` for `drv8311`/`drv8316`; `h_bridge` for `drv8411a`).

**barefoc.cfg:**

```ini
[motor_driver]
type: drv8316
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
cs_pin: !PC4
spi_bus: SPI3
spi_sck_pin: PB3
spi_mosi_pin: PB5
spi_miso_pin: PB4
```

**Rust (`barefoc-core`):**

```rust,no_run
use drv83xx_rs::drv8316::{DRV8316, CsaGain, PwmMode};

let mut drv = DRV8316::new(spi_device, nsleep_pin);
drv.init();

// Configure 3x PWM hardware mode with 300 mV/A CSA gain
drv.set_pwm_mode(PwmMode::Mode3xPwm);
drv.set_csa_gain(CsaGain::Gain300mV_A);
drv.enable();
```

For 6-PWM complementary mode with custom register-level configuration of CSA gain, slew rate, and fault diagnostics:

```rust,no_run
use drv83xx_rs::drv8316::{DRV8316, CsaGain, PwmMode};

let mut drv = DRV8316::new(spi_device, nsleep_pin);
drv.init();
drv.set_pwm_mode(PwmMode::Mode6xPwm);
drv.set_csa_gain(CsaGain::Gain300mV_A);
drv.enable();
```

---

## 2. Texas Instruments DRV8311

The DRV8311 is a compact, ultra-low power 3-phase gate driver supporting advanced SPI protocols:
- **24-bit SPI Mode**: Standard command-address-data framing for MCU register configuration.
- **32-bit tSPI Mode**: Ultra-fast single-cycle read/write framing for real-time telemetry streaming.
- **Substrate Cross-Talk Decoupling**: High-frequency noise suppression between adjacent half-bridges.
- **Hardware PWMG**: Automated PWM generation and fault latching.

**barefoc.cfg:**

```ini
[motor_driver]
type: drv8311
pwm_pin: PB5, PA9, PA8
en_pin: PB1, PB0, PA7
sleep_pin: PB15
fault_pin: ^!PB12
```

**Rust (`barefoc-core`):**

```rust,no_run
use drv83xx_rs::drv8311::{DRV8311, SpiMode};

let mut drv = DRV8311::new(spi_device, nsleep_pin, SpiMode::Mode24Bit);
drv.wake();
drv.clear_faults();
```

---

## 3. Hardware-Only Driver Presets (Data-Driven)

Hardware-variant gate drivers have no SPI register file, so they are not
separate Rust driver structs. In `barefoc.cfg` they are named as
**data-driven presets** in `bare-bsp`
(`bare_bsp::driver_presets::DRIVER_PRESETS`); all of them compile to one
shared firmware stage — the generic half-bridge stage
(`barefoc_core::drivers::half_bridge::HalfBridgeStage`) — differing only in
preset metadata (`half_bridge_count`, `capable_motor_mask`,
`runtime_configurable`, `pwm_mode`, voltage/current ceilings,
`wake_delay_ms`, `has_per_phase_shunts`). Register-configurable SPI chips
(`drv8311s`, `drv8316c`) keep the dedicated `drv83xx-rs` driver above.

| Preset (`type:`) | Firmware impl | Half-bridges | Capable motors | Runtime-configurable |
| :--- | :--- | :---: | :--- | :---: |
| `drv8311h`, `drv8316h` | Generic half-bridge stage | 3 | BLDC \| DC | yes |
| `drv8411a` | Generic half-bridge stage | 4 | DC \| Stepper \| BLDC | yes |
| `generic_3pwm`, `generic_6pwm` | Generic half-bridge stage | 3 | BLDC \| DC | yes |
| `generic_hbridge` | Generic half-bridge stage | 2 | DC | no (locked) |
| `drv8311s`, `drv8316c` (SPI) | `drv83xx-rs` | 3 | BLDC \| DC | yes |
| `tmc2209`, `drv8825` (STEP/DIR) | Step/Dir driver | 0 (indexed) | Stepper | no (locked) |

Adding a new hardware-only driver is a one-row preset entry in `bare-bsp` —
zero new Rust driver code. Codegen emits the preset metadata into
`DriverSlotMeta`, and firmware seeds it into the control table
(`Driver{i}CapableMotorMask`, `Driver{i}HalfBridgeCount`, and the default
`Motor{i}Type`).

### Runtime motor-type selection

The active topology per slot is the runtime `Motor{i}Type` register
(`0=None, 1=BLDC, 2=DC, 3=Stepper`; bytes at `0x12E/0x12F/0x1D5/0x1D6`), not
a compile-time runner choice. Unified modulation over the half-bridge stage:

- **BLDC** (3 HBs): centred sine modulation from DQ voltage via inverse-Park.
- **DC** (2 HBs): centre-aligned complementary H-bridge `0.5 ± u/2`; a third
  half-bridge on a 3-HB stage is placed in Hi-Z.
- **Stepper** (4 HBs): two complementary H-bridges `0.5 ± u_a/2`, `0.5 ± u_b/2`.

Transactional config apply (`CMD_APPLY_CONFIG`) rejects candidates that
violate a driver's lock (`MOTOR_MASK_LOCKED_BIT`), its
`capable_motor_mask`, a per-slot half-bridge claim, or the total
half-bridge budget — generation unchanged, committed type untouched. For
example, `Motor0Type = Bldc` on a `tmc2209` board is rejected, while
`Motor0Type = Dc` on a `drv8311h` board switches the 3-HB stage to a
centre-aligned H-bridge. Because the `drv8411a` has no per-phase shunts
(IPROPI total-current mirror only), BLDC on it is labelled
*"BLDC (Voltage / Total-Current Mode)"*.

Runtime profiles persist the selection per slot in `[motor m0..m3]`
(`motor_type: bldc|dc|stepper|none`) in `{board_name}-{profile_name}.cfg`;
bareConfig filters the motor-type dropdown by each driver's capable mask,
marks locked drivers (e.g. `Stepper (Locked)`), and shows the half-bridge
budget (`X / N Half-Bridges Used`).
