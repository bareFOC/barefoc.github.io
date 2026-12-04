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
