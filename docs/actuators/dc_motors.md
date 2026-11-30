---
layout: default
title: "Brushed DC Motors"
nav_order: 4
parent: "Actuators & Motors"
permalink: /actuators/dc_motors/
---

# Brushed DC Motors

BareFOC extends its motion control loop architecture to brushed DC motors via the `barefoc-drivers` crate.

---

## Brushed DC Architecture

While DC motors mechanically commutate via brushes and commutator segments, closed-loop position and velocity control still require deterministic PID loops, voltage clamping, and current sensing:

- **`DCDriver1PWM`**: Sign-magnitude (Phase/DIR) driver interface controlling an H-bridge via a single PWM speed channel and a digital direction GPIO, with optional enable pin.
- **`DCDriver2PWM`**: Hardware driver interface controlling an H-bridge via two complementary PWM channels.
- **`DCMotor`**: Motion controller struct providing closed-loop velocity and angle control using standard BareFOC `PIDController` and `LowPassFilter`. When `feature = "kinematics"` is enabled, `DCMotor` implements `barefoc::kinematics::MotorControl<C>` to plug directly into cascaded actuator assemblies and multi-topology kinematics.
- **`CurrentMirrorSense`**: Lossless current sensing using integrated current mirror outputs found in modern smart H-bridge ICs.

---

## 1-PWM Sign-Magnitude Driving (DCDriver1PWM)

For microcontrollers with asymmetric timer pinouts or dedicated Phase/DIR motor drivers (such as DRV8874, A4950), `DCDriver1PWM` maps signed voltage demands to duty cycle and direction polarity:

```rust,no_run
use barefoc_drivers::dc::driver_1pwm::DCDriver1PWM;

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

```rust,no_run
use barefoc_drivers::dc::driver_2pwm::DCDriver2PWM;
use barefoc_drivers::dc::motor::DCMotor;
use barefoc_core::motor::enums::MotionControlType;

// 1. Initialize 2-PWM H-Bridge driver
let mut driver = DCDriver2PWM::new(pwm_pin_a, pwm_pin_b);
driver.voltage_power_supply = 12.0;
driver.voltage_limit = 10.0;
driver.init();

// 2. Initialize DC Motor controller
let mut dc_motor = DCMotor::new();
dc_motor.controller = MotionControlType::angle;
dc_motor.P_angle.P = 15.0;
dc_motor.PID_velocity.P = 0.2;
dc_motor.PID_velocity.I = 2.0;

// 3. Execution loop
loop {
    dc_motor.move_motor(&mut driver, &mut sensor, &clock, target_angle_rad);
}
```

---

## Simple (`barefoc.cfg`) vs Expert (`barefoc-core` Rust)

### Simple: `barefoc.cfg`

Using `drv8411a` auto-infers `topology: h_bridge` and binds the `dc_quad` runner:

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

### Expert: `barefoc-core` Rust

Instantiate `DCDriver2PWM` and `DCMotor` directly as shown in the Rust example above.
