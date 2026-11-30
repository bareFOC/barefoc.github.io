---
layout: default
title: "Brushed DC Motors"
nav_order: 4
parent: "Actuators & Motors"
permalink: /actuators/dc_motors/
---

# Brushed DC Motors

BareFOC provides first-class brushed DC motor support directly in `barefoc-core` (`barefoc_core::motor::dc`, `barefoc_core::drivers::dc_1pwm`, `barefoc_core::drivers::dc_2pwm`, and `barefoc_core::current_sense::current_mirror`), with thin re-exports in `barefoc-drivers::dc`.

---

## Brushed DC Architecture

While DC motors mechanically commutate via brushes and commutator segments, closed-loop position and velocity control still require deterministic PID loops, voltage clamping, and current sensing:

- **`DCDriver1PWM`**: Sign-magnitude (Phase/DIR) driver interface controlling an H-bridge via a single PWM speed channel and a digital direction GPIO, with optional enable pin.
- **`DCDriver2PWM`**: Hardware driver interface controlling an H-bridge via two complementary PWM channels.
- **`DCMotor`**: Motion controller struct providing closed-loop velocity and angle control using standard BareFOC `PIDController` and `LowPassFilter`. When `feature = "kinematics"` is enabled, `DCMotor` implements `barefoc_core::kinematics::MotorControl<C>` to plug directly into cascaded actuator assemblies and multi-topology kinematics.
- **`CurrentMirrorSense`**: Lossless current sensing using integrated current mirror outputs found in modern smart H-bridge ICs.

<div class="bfoc-viz" data-viz="dc_hbridge"></div>

---

## 1-PWM Sign-Magnitude Driving (DCDriver1PWM)

For microcontrollers with asymmetric timer pinouts or dedicated Phase/DIR motor drivers (such as DRV8874, A4950), `DCDriver1PWM` maps signed voltage demands to duty cycle and direction polarity:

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

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::drivers::dc_1pwm::DCDriver1PWM;
use barefoc_core::traits::driver::DCDriver;

// Construct 1-PWM driver with PWM channel and direction GPIO
let mut driver = DCDriver1PWM::new(pwm_ch, dir_pin, Some(enable_pin));
driver.params_mut().voltage_power_supply = 12.0;
driver.params_mut().voltage_limit = 12.0;
driver.init().unwrap();
driver.enable();

// Commanded positive voltage drives forward polarity
driver.set_pwm(6.0);
```

---

## Example: DC Servo Position Control

Using `drv8411a` auto-infers `topology: h_bridge` and binds the `dc_quad` runner.

**barefoc.cfg:**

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

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::drivers::dc_2pwm::DCDriver2PWM;
use barefoc_core::motor::dc::DCMotor;
use barefoc_core::motor::enums::MotionControlType;
use barefoc_core::traits::driver::DCDriver;

// 1. Initialize 2-PWM H-Bridge driver
let mut driver = DCDriver2PWM::without_enable(pwm_pin_a, pwm_pin_b);
driver.params_mut().voltage_power_supply = 12.0;
driver.params_mut().voltage_limit = 10.0;
driver.init().unwrap();

// 2. Initialize DC Motor controller
let mut dc_motor = DCMotor::new(&clock);
dc_motor.controller = MotionControlType::angle;
dc_motor.P_angle.P = 15.0;
dc_motor.PID_velocity.P = 0.2;
dc_motor.PID_velocity.I = 2.0;
dc_motor.link_driver(driver);
dc_motor.link_sensor(sensor);
dc_motor.init();

// 3. Execution loop
loop {
    dc_motor.move_motor(target_angle_rad);
}
```
