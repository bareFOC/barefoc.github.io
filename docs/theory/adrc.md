---
layout: default
title: "Active Disturbance Rejection Control"
nav_order: 6
parent: "Theory"
permalink: /theory/adrc/
---

# Active Disturbance Rejection Control (ADRC)

Linear ADRC (LADRC) is an alternative outer-loop controller for robot joints whose effective inertia, gravity torque, friction, and cross-coupling reaction torques vary substantially with configuration and load. Where a PID controller reacts only to the tracking error, ADRC additionally estimates the total disturbance acting on the joint and cancels it in the control law. The implementation is `AdrcController` in `barefoc-core/src/common/adrc.rs`, selectable per joint in place of the outer PID (see [Dual-Loop Cascade](/kinematics/dual_loop_actuators/)).

<div class="bfoc-viz" data-viz="pid_lpf"></div>

---

## Plant Model

The joint is modeled as a nominal double integrator driven by the outer command $u$ (a joint velocity setpoint in the cascaded actuators):

$$\ddot{\theta} = b_0 u + f(\theta, \dot{\theta}, \tau_{\text{ext}}, \Delta J)$$

Here $b_0$ is the nominal control gain and $f$ lumps all unmodeled dynamics: gravity torque, payload inertia mismatch $\Delta J$, tendon/gearbox friction, and 2-DOF cross-coupling torques. No separate model of these effects is required; $f$ is estimated online.

## Extended State Observer (ESO)

The observer state is $z = [z_1, z_2, z_3]^T = [\hat{\theta}, \hat{\dot{\theta}}, \hat{f}]^T$. With measurement $\theta_{\text{meas}}$ and observer error $e = z_1 - \theta_{\text{meas}}$:

$$\begin{aligned}
\dot{z}_1 &= z_2 - \beta_1 e \\
\dot{z}_2 &= z_3 + b_0 u_{\text{sat}} - \beta_2 e \\
\dot{z}_3 &= -\beta_3 e
\end{aligned}$$

$z_3$ tracks the lumped disturbance $f$ continuously, while $z_2$ provides a smooth velocity estimate derived from position measurement alone. Integration is forward Euler with the outer-loop step $\Delta t$.

## Bandwidth Parameterization (Gao)

Following Gao's bandwidth-parameterization method, all observer and controller gains are placed by two bandwidths, $\omega_c$ (controller) and $\omega_o$ (observer), plus the nominal gain $b_0$:

$$\beta_1 = 3\omega_o, \qquad \beta_2 = 3\omega_o^2, \qquad \beta_3 = \omega_o^3, \qquad k_p = \omega_c^2, \qquad k_d = 2\omega_c$$

The disturbance-cancelling control law is:

$$u = \frac{k_p(\theta_{\text{ref}} - z_1) - k_d z_2 - z_3}{b_0}$$

The gains $\beta_{1..3}$, $k_p$, $k_d$ are precomputed whenever $\omega_c$, $\omega_o$, or $b_0$ changes (a dirty-flag recompute, as in `LowPassFilter`'s cached coefficient) and are not recomputed per tick. Typical tuning uses $\omega_o \approx 3\text{–}5\,\omega_c$; the host simulation tests use $\omega_c = 8\ \text{rad/s}$, $\omega_o = 80\ \text{rad/s}$ for robust tracking across a $1\times\text{–}5\times$ inertia change.

```mermaid
flowchart LR
    Ref["θref"] --> Law["Control law<br/>u = (kp(θref−z1) − kd·z2 − z3)/b0"]
    Law --> Sat["Clamp to limit<br/>usat"]
    Sat --> Plant["Joint plant<br/>θ̈ = b·u + f"]
    Plant --> Meas["θmeas"]
    Meas --> ESO["Extended State Observer<br/>z1, z2, z3"]
    Sat --> ESO
    ESO --> Law
```

## Saturation Anti-Windup

The ESO is driven by $u_{\text{sat}}$, the actual saturated command applied on the previous tick, never by the raw $u$. When the output clamps at the configured limit — or at a downstream velocity/current limit — the observer explains the measured motion with the command the plant actually received, and $z_3$ converges to the true disturbance instead of winding up. A direct host test pins the measurement and saturates the output, verifying $z_3 \to -b_0 \cdot \text{limit}$ (bounded) rather than accumulating against the unsaturated command.

## Stability and Noise Guards

- $\omega_c$, $\omega_o$, and $b_0$ must be finite and strictly positive. Setters reject invalid values without modifying the current tuning; transactional register applies reject the whole candidate (see the [control-table memory map](/communication/control_table/memory_map/)).
- Because $\beta_3 = \omega_o^3$, a high observer bandwidth amplifies encoder quantization noise. At a 1 kHz outer loop, $\omega_o \le 120\ \text{rad/s}$ is the recommended ceiling for 12–14-bit magnetic encoders. This is tuning guidance; the hard validity envelope is finite $\omega_c \le 1000$, $\omega_o \le 2000$, $b_0 \le 10^6$.
- Underestimating $b_0$ relative to the true gain raises the effective loop gain and can cause ringing. Tune $b_0$ slightly high.
- `reset(meas)` re-seeds the observer ($z_1 = \theta_{\text{meas}}$, $z_2 = z_3 = u_{\text{sat}} = 0$) and is called automatically on every outer-controller mode switch, so a stale disturbance estimate cannot kick the joint.

## Rust API (`#![no_std]`)

```rust
use barefoc_core::common::adrc::AdrcController;

// ωc = 8 rad/s, ωo = 80 rad/s, b0 = 10, output limit 30 (command units).
let mut adrc = AdrcController::new(8.0, 80.0, 10.0, 30.0);
adrc.reset(theta_meas); // seed on enable / mode switch

loop {
    let u_sat = adrc.update(theta_target, theta_meas, dt_s);
    // u_sat is the clamped joint-velocity command (rad/s) and is also
    // fed back into the ESO on the next tick (anti-windup).
}
```

Per-joint selection in the cascaded actuators:

```rust
use barefoc_core::kinematics::{Actuator1DOF, OuterController};

let mut joint = Actuator1DOF::new(motor, gear, output_sensor, pid_position);
joint.configure_adrc(8.0, 80.0, 10.0, 30.0); // ωc, ωo, b0, limit
joint.set_outer_controller(OuterController::Adrc, theta_meas);
// ... joint.step_outer(...) now runs the ADRC law; set_outer_controller(
//     OuterController::Pid, theta_meas) restores the PID path exactly.
```

`Actuator2DOF` selects per axis via `outer_controllers: [α, β]` and `configure_adrc_axis(axis, …)`. Default on every joint is `OuterController::Pid`, which is behavior-identical to the pre-ADRC firmware.

## Verification Status

Host simulation tests (fixed-step plant in `cargo test`, no hardware) cover: ESO convergence to the true constant disturbance, velocity-estimate tracking of a ramp, step tracking across $1\times$–$5\times$ inertia without retuning, disturbance rejection versus a P-only PID baseline on the same plant, saturation anti-windup bounds and recovery, parameter-change gain recomputation, and invalid-tuning rejection. On-motor tuning has not been performed; ADRC operation on hardware should be commissioned incrementally (conservative $\omega_o$, verified $b_0$, current-limited bench setup first).

## References

- Z. Gao, "Scaling and bandwidth-parameterization based tuning techniques for active disturbance rejection control," *IEEE Transactions on Industrial Informatics*, 2006.
- J. Han, "From PID to active disturbance rejection control," *IEEE Transactions on Industrial Electronics*, 2009.
