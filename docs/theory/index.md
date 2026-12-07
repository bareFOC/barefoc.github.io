---
layout: default
title: "Theory"
parent: "Home"
nav_order: 3
has_children: true
permalink: /theory/
---

# Theory & Mathematics of Field Oriented Control

Field Oriented Control (FOC) is a vector control methodology for brushless motors that decouples electromagnetic torque production from magnetic rotor flux. By projecting three-phase alternating quantities into an orthogonal two-coordinate frame rotating synchronously with the rotor, AC machines are controlled with the linear simplicity of a separately excited DC machine.

---

## Core Theoretical Concepts

```mermaid
flowchart LR
    Sensor["Angle Sensor<br/>θm (mech)"] --> Elec["Electrical Angle<br/>θe = PP · θm − θoff"]
    PhaseI["Phase Currents<br/>(Ia, Ib)"] --> Clarke["Clarke<br/>(Iα, Iβ)"]
    Clarke --> Park["Park(θe)<br/>(Id, Iq)"]
    Elec --> Park
    Park --> PID["PID Controllers<br/>Id→0, Iq→Iq*"]
    PID --> InvPark["Inv Park(θe)<br/>(Vα, Vβ)"]
    Elec --> InvPark
    InvPark --> Mod["Modulator<br/>SVPWM / SinePWM"]
    Mod --> Driver["BLDCDriver<br/>(Ta, Tb, Tc)"]
```

The BareFOC mathematical engine is divided into four primary topics:

1. [**FOC Principles**](/theory/foc_principles/):
   The electromagnetic relationship between stator magnetic flux and permanent magnet rotor poles. Explains direct axis ($d$) flux, quadrature axis ($q$) torque, and electrical angle calculation ($\theta_e = PP \cdot \theta_m$).

2. [**Coordinate Transforms**](/theory/transforms/):
   The Clarke transform ($a, b, c \to \alpha, \beta$) and Park transform ($\alpha, \beta \to d, q$), along with their inverse operations and normalized angle mathematics using `libm`.

3. [**Modulation Schemes**](/theory/modulation/):
   Voltage synthesis strategies including Space Vector PWM (SVPWM), standard Sine PWM (`SinePWM`), and 120° / 150° Trapezoidal commutation.

4. [**Controllers & Filters**](/theory/control_loops/):
   Cascaded control topologies (Torque $\to$ Velocity $\to$ Angle), the `PIDController` algorithm with anti-windup clamping and derivative filtering, and the first-order `LowPassFilter`.

5. [**Math Optimization & Acceleration**](/theory/math_optimization/):
   Uniform `sincos()` dispatch for `fast-trig-lut`, the `fmodf`-free fast `normalize_angle`, STM32G4 hardware CORDIC wiring, and the optional Q15/Q16.16 fixed-point inner loop for no-FPU MCUs — with measured sizes and honestly-marked code-only items.

6. [**Active Disturbance Rejection Control**](/theory/adrc/):
   The 2nd-order linear ADRC outer loop: 3-state Extended State Observer, Gao bandwidth parameterization ($\omega_c$, $\omega_o$, $b_0$), and saturated-output anti-windup, selectable per joint in place of the outer PID.
