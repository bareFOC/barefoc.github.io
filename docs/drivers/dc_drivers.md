---
layout: default
title: "DC Drivers"
nav_order: 4
parent: "Drivers & Inverters"
permalink: /drivers/dc_drivers/
---

# DC Motor Drivers

BareFOC provides first-class brushed DC motor driver support in `barefoc-core` via the `DCDriver` trait (`barefoc_core::traits::driver`), concrete PWM driver implementations (`barefoc_core::drivers::dc_1pwm`, `barefoc_core::drivers::dc_2pwm`), and integrated current-mirror sensing (`barefoc_core::current_sense::current_mirror`).

<div class="bfoc-viz" data-viz="dc_1pwm_vs_2pwm"></div>

---

## 1. 1-PWM Sign-Magnitude Driver (`DCDriver1PWM`)

`DCDriver1PWM<PWM, DIR, EN>` drives Phase/DIR (sign-magnitude) H-bridges such as the TI DRV8871, DRV8874, DRV8876 (PH/EN mode), or A4950 using a single PWM channel for magnitude and a digital GPIO for direction polarity.

- **Positive voltage (`u > 0`)**: `DIR` is driven low (or high when `with_dir_reversed(true)` is set) and PWM duty is scaled to `u / voltage_power_supply`.
- **Negative voltage (`u < 0`)**: `DIR` is inverted and PWM duty is scaled to `|u| / voltage_power_supply`.
- **Zero voltage (`u == 0`)**: PWM duty is set to `0`.

**barefoc.cfg:**

```ini
[safety]
max_voltage: 12.0

[defaults]
voltage_limit: 12.0

[gate_driver]
type: generic_1pwm
pwm_pin: PA8
dir_pin: PB0
en_pin: PB1
```

**Rust (`barefoc_core`):**

```rust,no_run
use barefoc_core::drivers::dc_1pwm::DCDriver1PWM;
use barefoc_core::traits::driver::DCDriver;

let mut driver = DCDriver1PWM::new(pwm_ch, dir_pin, Some(enable_pin));
driver.params_mut().voltage_power_supply = 12.0;
driver.params_mut().voltage_limit = 12.0;
driver.init().unwrap();
driver.enable();

// Forward at 50% duty (6.0 V on a 12.0 V rail)
driver.set_pwm(6.0);
```

---

## 2. 2-PWM Complementary H-Bridge Driver (`DCDriver2PWM`)

`DCDriver2PWM<P1, P2, EN>` drives dual-PWM H-bridges (such as the TI DRV8411A, DRV8833, TB6612FNG, or L298N) with independent control of both half-bridges.

To prevent shoot-through and accidental cross-conduction, `DCDriver2PWM::set_pwm` always zeroes the inactive half-bridge before updating the active half-bridge:

- **Forward (`u > 0`)**: `pin2` duty is set to `0`, then `pin1` duty is set to `u / voltage_power_supply`.
- **Reverse (`u < 0`)**: `pin1` duty is set to `0`, then `pin2` duty is set to `|u| / voltage_power_supply`.
- **Zero (`u == 0`)**: both `pin1` and `pin2` duties are set to `0`.

**Rust (`barefoc_core`):**

```rust,no_run
use barefoc_core::drivers::dc_2pwm::DCDriver2PWM;
use barefoc_core::traits::driver::DCDriver;

let mut driver = DCDriver2PWM::without_enable(pwm_a, pwm_b);
driver.params_mut().voltage_power_supply = 12.0;
driver.params_mut().voltage_limit = 10.0;
driver.init().unwrap();
driver.enable();

driver.set_pwm(-5.0);
```

---

## 3. TI DRV8411A Dual H-Bridge + IPROPI Current Mirror

The TI DRV8411A is a dual H-bridge driver with integrated current-mirror outputs (`IPROPI`), allowing lossless current sensing without inline shunt resistors. When `type: drv8411a` is declared in `barefoc.cfg`, `bare-bsp` automatically infers `topology: h_bridge` and binds the `dc_quad` runner.

**barefoc.cfg (4-axis FishyServo configuration):**

```ini
[safety]
max_voltage: 6.0
max_current: 2.0
max_velocity_rad: 50.0

[gate_driver]
type: drv8411a
high_pwm_pin: PA9, PA8, PA6, PA15
low_pwm_pin: PB0, PB15, PA7, PB5
current_sense: lowside
current_adc_pin: PA5, PA3, PA4, PA2
ripropi_ohms: 1000.0
```

**Rust (`barefoc_core`):**

```rust,no_run
use barefoc_core::current_sense::current_mirror::CurrentMirrorSense;
use barefoc_core::drivers::dc_2pwm::DCDriver2PWM;
use barefoc_core::motor::dc::DCMotor;
use barefoc_core::motor::enums::{MotionControlType, TorqueControlType};
use barefoc_core::traits::driver::DCDriver;

let mut driver = DCDriver2PWM::without_enable(pwm_a, pwm_b);
driver.params_mut().voltage_power_supply = 6.0;
driver.params_mut().voltage_limit = 6.0;
driver.init().unwrap();

// DRV8411A IPROPI ratio = 200 uA/A, R_SENS = 1000 Ohms, 3.3 V 12-bit ADC
let mut cs = CurrentMirrorSense::new(adc_pin, 200.0, 1000.0, 3.3, 12);
cs.calibrate_offsets(&clock);

let mut motor = DCMotor::new(&clock);
motor.controller = MotionControlType::angle;
motor.torque_controller = TorqueControlType::dc_current;
motor.link_driver(driver);
motor.link_sensor(sensor);
motor.link_current_sense(cs);
motor.init();
```
