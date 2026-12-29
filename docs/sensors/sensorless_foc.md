---
layout: default
title: "Sensorless FOC (Ortega & HFI)"
parent: "Sensors"
nav_order: 9
permalink: /sensors/sensorless_foc/
---

# Sensorless Sinusoidal FOC (`OrtegaFluxFoc` & `HybridHfiFoc`)

For continuous sinusoidal Field-Oriented Control (`SpaceVectorPWM`) without an encoder, `bareFOC` implements a two-tier observer architecture behind the unified `RotorEstimator` trait (`barefoc_core::motor::observer`):

## Option B1: `ActiveFluxOrtegaObserver` (`sensorless_ortega`)

- **Active Flux Formulation:** Uses $\psi_{a\alpha,\beta} = \psi_{\alpha,\beta} - L_q i_{\alpha,\beta}$ so heavy $q$-axis torque current does not bias the estimated electrical angle $\hat{\theta}_e$.
- **Silicon & Dead-Time Compensation:** Models $R_{eff} = R_s + R_{DS(on)}$ and static dead-time drop $V_{dead}$, with active DC-offset rejection and a DQ Phase-Locked Loop (PLL) for $\hat{\omega}_e$.
- **Startup:** Pairs with `SensorlessController` (`CurrentIf` slow-start) and transitions into closed-loop Ortega tracking above ~5–8% base speed.

## Option B2: `HybridHfiObserver` (`sensorless_hfi`)

Designed for low-side current-sensed inverters (`DRV8311H`, `DRV8316`) where phase currents are observable only at the PWM valley (`V0`):

- **Standstill N/S Polarity Lock:** Applies 5–10 ms bipolar $d$-axis saturation pulses using 2nd-harmonic asymmetry to resolve $0^\circ$ vs. $180^\circ$ polarity without rotor kick.
- **Single-Rate `V0`-Only Demodulation:** Alternates $\pm V_{hf}$ at $f_{inj} = f_{pwm}/2$ (32–40 kHz PWM with a 90–92% modulation cap to preserve the `V0` CSA settling window) and demodulates $\Delta \mathbf{i}[k] = \mathbf{i}[k] - \mathbf{i}[k-1]$.
- **Flux-Intensifying (`FI`) Bias & `HFI_45`:** Supports $45^\circ$ coupled injection (`HFI_45`), speed-scaled $I_d > 0$ saturation bias, and $I_q \to \Delta\theta_{sat}$ decoupling, with pre-synchronized hysteresis handover to `ActiveFluxOrtegaObserver`.

## Dual-Trigger `ADC1` Acquisition (`TIM1_TRGO` + `TIM1_TRGO2`)

On `STM32H503` the two sampled domains never contend for the same trigger instant: the `V0` valley is reserved for the low-side current-sense amplifiers while the `V7`/`CC4` peak carries the terminal-voltage dividers.

```mermaid
flowchart LR
    TIM1["TIM1 center-aligned PWM"] --> TRGO["TRGO = Update (V0 valley)"]
    TIM1 --> TRGO2["TRGO2 = OC4REF (V7 / CC4 peak)"]
    TRGO --> JSQR["ADC1 injected JSQR (4 slots)"]
    TRGO2 --> SQR["ADC1 regular SQR (rotating slot)"]
    JSQR --> CSA["CS_A, CS_B, CS_C"]
    JSQR --> PHX["rotating PH_x: V_low,x = -i_x R_DS(on),LS"]
    SQR --> COMMON["COMMON"]
    SQR --> PHA["PH_A, PH_B, PH_C"]
    PHA --> VBUS["V_bus = max(PH_A, PH_B, PH_C)"]
```

| Group | Trigger | Slots | Purpose |
|---|---|---|---|
| Injected (`JSQR`) | `TIM1_TRGO` (`V0` valley) | `CS_A`, `CS_B`, `CS_C`, rotating `PH_x` | Phase current + low-side $R_{DS(on),LS}$ |
| Regular (`SQR`) | `TIM1_TRGO2` (`V7` / `CC4`) | `COMMON`, `PH_A`, `PH_B`, `PH_C` | Live $V_{bus}$ from $PH_{max}$, filtered $u_{\alpha\beta}$ |

The `stm32-metapac` revision used by the workspace does not expose the STM32H5 `DMAMUX` request router, and HAL code may not hard-code peripheral addresses, so the regular frame rotates one slot per `TRGO2` edge and is reassembled in software over four PWM periods:

```rust
pub const fn new(config: LowSideFocConfig, profile: SampleProfile) -> Self;

/// Bounded spin until the next injected `JEOS` frame is serviced.
pub fn wait_sample(&self, max_spins: u32) -> Option<LowSideFocSample>;
```

## Live Bus Voltage, $R_{DS(on),LS}$ and Brownout Foldback

- **Live $V_{bus}$:** `PH_max` at `V7` is the active high-side terminal voltage; when no high side is conducting the `COMMON` divider reading is the fallback. `Stm32LowSideFocAdc::infer_vbus_from_phx` performs the equivalent $V_{bus} \approx v_{ph} / d$ inference for boards without a dedicated bus divider.
- **Live $R_{DS(on),LS}$:** `live_r_ds_on_ls_ohm()` applies a linear silicon temperature model $R(T) = R_{25}\,[1 + \alpha (T - 25^\circ\text{C})]$ with $\alpha = 0.0039\ \text{K}^{-1}$, clamped to $0 \ldots 2\ \Omega$ so a disconnected temperature sensor cannot make the current-loop feedforward diverge; `set_junction_temp_c` refreshes $T_j$.
- **Rail brownout foldback:** `SensorlessController` derates $I_{q,limit}(V_{bus})$ between $V_{knee} = 4.7\ \text{V}$ and $V_{cutoff} = 4.35\ \text{V}$. A `5 V` bench rail sag during locked-rotor `CurrentIf` startup therefore folds the current reference back before the MCU trips its brown-out detector and drops the SWD link.
- **20 kHz cadence:** Miniata `mode == 9` runs the `ActiveFluxOrtegaObserver` and the $(i_d, i_q)$ PI loops inside the injected `JEOS` cadence (one tick per PWM period) instead of the 1–2 kHz outer loop, which is 15–30x slower than the `1104` electrical time constant.

## Mechanical-to-Electrical Direction Sign

The $I/f$ ramp and Ortega observer operate in the drive's electrical-angle convention. A swapped phase pair, or an encoder whose mechanical angle increases opposite to the drive's $\alpha \rightarrow \beta$ rotation, maps a positive mechanical setpoint to a negative electrical ramp. `UniversalSensorless` carries an explicit sign:

```rust,ignore
pub direction_sign: f32;                 // +1.0 or -1.0
pub fn set_direction_sign(&mut self, sign: f32);
```

The electrical setpoint becomes $\omega_e^{*} = \sigma \, \omega_m^{*} \, N_{pp}$, where $\sigma$ is the measured sign, and telemetry converting $\omega_e$ back to mechanical rpm applies the same $\sigma$:

$$n_{m}(\mathrm{rpm}) = \sigma \, \frac{\omega_e}{N_{pp}} \, \frac{30}{\pi}$$

The sign is measured once at arming by applying an $\alpha$ voltage vector, reading the absolute encoder angle $a_0$, applying a $\beta$ vector, reading $a_1$, and taking $\sigma = \operatorname{sign}(\operatorname{wrap}(a_1 - a_0))$. The Miniata runner prints the result as `[CMD] dir_sign=... da=...deg`. With $\sigma = -1$ the $I/f$ current regulator drives the rotor in the commanded direction while `iq` remains negative in the electrical frame.

## Encoder Fault Recovery

`Sensor::update` discards samples while `Sensor::status()` is not `Ok`. An MT6701 frame whose CRC fails on all retries raises `fault_flag`; a permanently sticky flag would freeze the angle at its last accepted value even after the SPI link recovered. `Mt6701` now clears the flag on the next CRC-verified frame:

```rust,ignore
// mt6xxx-rs/src/mt6701/blocking.rs
telem.crc_ok = telem.crc_ok.saturating_add(1);
telem.fault_flag = false;      // link recovered; cumulative crc_exhausted retained
```

`Mt6701Telemetry::clear_fault()` remains available for manual clearing. This is required for absolute encoders shared with a PWM switching node, where a transient CRC exhaustion otherwise permanently disables position feedback.

## Lock Diagnostics

`ActiveFluxOrtegaObserver::diagnostics()` returns `OrtegaDiagnostics` with the active-flux vector and magnitude, the full flux estimate, the two confidence factors, and the voltage-model residual:

```rust,ignore
let d = sensorless.ortega.diagnostics();
// lock_confidence == d.mag_confidence * d.vel_confidence
```

The Miniata RTT telemetry prints `act=<µWb> mag=<per-mille> vel=<per-mille> res=<mV>`. A high `act` magnitude with `mag_confidence == 0` indicates a voltage-model parameter error (typically $R_{eff}$ or $\lambda_m$), not a velocity-loop problem. High total confidence alone does not guarantee angle correctness: the observer can lock onto a self-confirming voltage model while the rotor stalls, so handoff must additionally require sensorless angle/residual consistency. The `MT6701` is a validation instrument only; it must not be used in the commutation or handoff path.

## BEMF Zero-Crossing Cross-Check

The `LowSideFoc` ADC profile already samples `COMMON` and `PH_A/B/C` on `TIM1_TRGO2` (`V7`) alongside the `V0` currents. `LowSideFocSample` exposes these as `common_v`, `ph_v`, and `ph_float_v`, so BEMF is available without a second sampler.

`ActiveFluxOrtegaObserver::step_bemf(now_us, phase_v, common_v, i_float_a)` feeds the floating-phase BEMF into an internal `BemfZeroCrossDetector` (AM32-style blanking, CSA zero-current arming, hysteresis, EMA interval). Diagnostics expose `bemf_sector_angle_rad`, `bemf_zc_count`, `bemf_angle_error_rad`, and `bemf_gate_ok`:

```rust,ignore
sensorless.ortega.step_bemf(now_us, s.ph_float_v, s.common_v, s.i_float_a);
let d = sensorless.ortega.diagnostics();
// d.bemf_angle_error_rad == wrap(theta_hat - bemf_sector_angle)
```

When `bemf_crosscheck_enabled` is `true`, `UniversalSensorless::step_ortega_if` requires `bemf_gate_ok()` in addition to the flux confidence and velocity thresholds:

$$\text{handoff} \iff |\omega_e^{ol}| \ge \omega_{\min} \;\wedge\; \text{conf} > 0.55 \;\wedge\; \text{zc\_count} \ge N_{\min} \;\wedge\; |\operatorname{wrap}(\hat\theta_e - \theta_{bemf})| \le \varepsilon_{\max}$$

This is an independent, sensorless position reference: a self-confirming voltage model cannot pass the gate while the BEMF zero-crossings disagree with $\hat\theta_e$. The `MT6701` remains validation-only. The gate is a Layer-2 safety measure; the durable fix for angle accuracy is a confidence-weighted BEMF correction of the DQ PLL (Layer 3), behind the same `bemf_crosscheck_enabled` flag.

### Layer 3: BEMF PLL Correction

When `bemf_pll_gain > 0`, `update` applies a bounded correction after the flux DQ PLL:

$$\theta_e \mathrel{+}= \operatorname{clamp}\!\big(w\,\operatorname{wrap}(\theta_{bemf}-\hat\theta_e),\,-\Delta_{\max},\,\Delta_{\max}\big),\qquad w = g\,\text{vel}_w\,\text{zc}_w$$

$\text{vel}_w$ ramps 0→1 between `bemf_pll_min_vel` and `bemf_pll_full_vel`; $\text{zc}_w$ ramps 0→1 over `bemf_pll_min_zc_count`. This makes the correction vanish at standstill (BEMF unobservable) and grow with speed, exactly where the flux model is weakest. Because the BEMF sector angle is 60°-quantized, production tuning should either fuse the offset-free zero-crossing *timing* (velocity) or calibrate the sector-center-to-$d$-axis offset; the per-tick clamp keeps a sector flip from jerking the angle.

## Oversampled $di/dt$ Commissioning Sweep

`run_didt_sweep` excites one stationary axis at a time, reconstructs the current slope from a short oversampled window, and fits

$$u_{phase} = R_{eff} \cdot i_{phase} + L \cdot \frac{di_{phase}}{dt} + V_{dead} \cdot \text{sign}\!\left(\frac{di_{phase}}{dt}\right)$$

with ordinary least squares (`fit_didt` returns $R_{eff}$, $L$ and the coefficient of determination $r^2$). The sample period must stay far below $L/R$; the estimator uses the instantaneous start-of-window secant rather than a long least-squares window so the exponential curvature does not bias $L$.

```rust
use barefoc_core::motor::{run_didt_sweep, CommissioningMotor, SweepConfig};

let cfg = SweepConfig::default();
let result = run_didt_sweep(
    CommissioningMotor::Outrunner5010,
    &cfg,
    |u_alpha, u_beta| drive_alpha_beta_voltage(&mut driver, u_alpha, u_beta),
    || low_side_adc.poll_sample().map(|s| (s.i_abc.0, s.i_abc.1, s.i_abc.2)),
);
```

Fitted parameters outside a factor of 5 of the motor prior are rejected, which catches a disconnected phase, a stuck ADC channel, or a locked rotor. Command `L` in the RTT console runs the sweep on the Miniata bench and prints `[CMD] di/dt sweep R=...mOhm Ld=...uH Lq=...uH r2=...%`.

| Bench outrunner | Pole pairs | $R_{eff}$ | $L_d$ | $L_q$ | $\lambda_m$ |
|---|---|---|---|---|---|
| `1104` 4300 KV | 7 | $0.76\ \Omega$ | $18\ \mu\text{H}$ | $19\ \mu\text{H}$ | $0.22\ \text{mWb}$ |
| `2804` 1400 KV | 7 | $0.42\ \Omega$ | $42\ \mu\text{H}$ | $46\ \mu\text{H}$ | $1.1\ \text{mWb}$ |
| `5010` 750 KV | 7 | $0.25\ \Omega$ | $118\ \mu\text{H}$ | $122\ \mu\text{H}$ | $12\ \text{mWb}$ |

## Commissioning Saliency & SNR Gate

`evaluate_saliency_gate` (`barefoc_core::motor::calibration`) characterizes $R_{eff}$, $V_{dead}$, $L_d$, $L_q$, and $L_{d,FI}$ to gate whether a motor qualifies for `sensorless_hfi` ($\Delta L / L_\Sigma \ge 6\%$ and $\Delta I_{hf}$ within 25% of driver peak current) or should use `sensorless_ortega` (such as high-KV `1104` / `2207` micro FPV motors).

## `barefoc.cfg` Configuration

```ini
[sensor motor]
type: sensorless_hfi            # sensorless_ortega | sensorless_hfi
r_eff: 0.25
v_dead: 0.10
l_d: 0.000118
l_q: 0.000122
lambda_m: 0.012
hfi_v: 1.5
hfi_angle_deg: 45.0
fi_id_bias: 0.5
pwm_freq_hz: 32000
max_mod_index: 0.90
```

## Reusable Bench Diagnostic Suite (`barefoc_core::motor::{sensorless_diag, sensorless_bench}`)

Interactive bring-up and commissioning routines live in `barefoc-core` rather than inside the thin `bareFOC` firmware runner:

- **`barefoc_core::motor::sensorless_diag`**: `wrap_angle_pi`, `wrap_deg_180`, `rad_s_to_rpm`, `electrical_error_deg`, and `CoastdownEstimator` (peak/half-period BEMF flux-linkage estimator for command `H`).
- **`barefoc_core::motor::sensorless_bench`**: `#![no_std]` implementations of commands `J` (`run_cmd_j`), `Z` (`run_cmd_z`), `H` (`run_cmd_h`), `F` (`run_cmd_f`), `T` (`run_cmd_t`), `p` (`run_cmd_p`), `A` (`run_cmd_a`), `E` (`arm_cmd_e` + `step_armed_ortega`), and `measure_dir_sign_with_retry`, abstracted behind `SensorlessBenchIo`.
- **`barefoc_commander::sensorless`**: `parse_sensorless_cmd`, `SensorlessRunnerParams`, `SensorlessCmdAction`, and `apply_sensorless_cmd` (clamping and setter dispatch).
