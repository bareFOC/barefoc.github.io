---
layout: default
title: "Math Optimization & Acceleration"
nav_order: 5
parent: "Theory"
permalink: /theory/math_optimization/
---

# FOC Math Optimization, Hardware CORDIC, and Fixed-Point Inner Loop

This page documents the `optimize-foc-math-and-cordic` performance work in
`barefoc-core::math` (analysis: `reports/math_and_fpu_optimization_report.md`).
All reusable logic lives in the `#![no_std]` library crates; runners only
wire peripherals into it.

Status markers on this page are deliberate: **measured** numbers come from
host tests or release builds on this tree; **analytic** numbers are
derived from reference-manual cycle counts and are *not* on-silicon
measurements. The STM32G4 CORDIC path is **code-only** — no G4 board
(Microspora/STM32G431) is connected to the development bench yet, so
nothing on this page claims hardware-validated timing or accuracy for
CORDIC.

---

## 1. Uniform `sincos()` Dispatch (`fast-trig-lut` never bypassed)

`barefoc-core::math::sin`/`cos`/`sincos` honour the `fast-trig-lut`
feature (65-entry quarter-wave LUT, RMS error < 1e-3) used on no-FPU
targets (RP2040, PY32F072). Before this change, two inner-loop sites
called `libm::sinf`/`cosf` directly and silently bypassed the LUT:

| Site | Before | After |
|---|---|---|
| `math::park` (Clarke/Park transform) | `libm::sinf/cosf` | `sincos()` |
| `CurrentSense::get_dc_current` sign projection | `libm::sinf/cosf` | `math::sincos()` |

The inverse-Park step of `BLDCMotor::set_phase_voltage` (and the
Stepper/Hybrid equivalents) already used `math::sincos`; it is now also
factored into a named [`math::inv_park`] helper in `barefoc-core` that
all three motors call. `sin_lut` itself now wraps angles via
`normalize_angle` instead of the software `f32 %` operator.

With `fast-trig-lut` off, behaviour is bit-identical to the previous
`libm` path. Host parity tests run in both configurations
(`cargo test --features fast-trig-lut`), with tolerances widened to the
LUT bound (2e-3) only where the LUT is the active backend.

## 2. Fast `normalize_angle` (no `fmodf`)

Neither Cortex-M4F nor Cortex-M33 has a hardware `fmodf`, so the previous
`libm::fmodf(angle, _2PI)` ran a software division loop every tick.
`normalize_angle` now:

1. **Fast path** `[-2π, 4π)` — the range true for >99% of FOC ticks —
   one comparison plus an add/subtract;
2. **Fallback** — reciprocal-multiply range reduction
   `angle - _2PI * floorf(angle * INV_2PI)`, with a guard mapping a
   residue that rounds up to exactly `2π` back to `0.0`, keeping
   the result strictly in `[0, 2π)`.

Exhaustive host tests sweep `[-1000, 1000]` rad plus the `0`, `-0`,
`±_2PI`, `±2·_2PI` seams, asserting the `[0, 2π)` invariant and ≤1e-3
angular agreement with an `fmodf` reference.

Measured size effect (release builds, this tree): FishyServo flash
84,008 B → **83,472 B** (−536 B; an `fmodf` call site is gone from the
hot path — `fmodf` remains linked only via kinematics calibration).

## 3. Hardware CORDIC on STM32G4

`barefoc-core::math::cordic::CordicTrig` is the backend contract
(spec name `CordicMath`, kept as a trait-object alias). Core wiring
points for a runner holding a hardware backend:

- `sincos_with_cordic(angle, &mut trig)`
- `park_with_cordic(ab, angle, &mut trig)` / `trig.park(..)`
- `inv_park_with_cordic(dq, angle, &mut trig)` / `trig.inv_park(..)`

With `SoftwareCordic` these are numerically identical to `math::park` /
`math::inv_park` (host-tested to 1e-5, or 1e-3 under `fast-trig-lut`).

The HAL implementation is `Stm32Cordic` (= `Stm32G4Cordic`) in
`barefoc-stm32`, gated on the `_stm32g4` feature, using embassy-stm32's
safe `Cordic` API over the peripheral (no raw register access in the
crate):

- `CSR.FUNC = COS`, scale `Arg1Res1` (Q1.31 in/out), `NARGS=1` after
  the driver seeds `ARG2 = +1.0`, `NRES=2` → `RES1 = cos·ARG2`,
  `RES2 = sin·ARG2` in one blocking calculation;
- angle argument Q1.31 scaled by π (`angle_to_q1_31`, now via the fast
  `normalize_angle` instead of a subtract loop);
- on error, falls back to `math::sincos`.

**Precision fix:** the driver previously requested `Precision::Iters4`
(≈2⁻⁴ residual — far outside the 1e-5 contract). It now uses
`Precision::Iters24`, the RM0440-recommended default.

**Enabling in firmware:** the `stm32g4` cargo feature already pulls the
`_stm32g4` HAL module in; the Microspora runner additionally constructs
`Stm32Cordic` at startup and probes `sincos(0)` (logged via the RTT log
facade when RTT is compiled in).

**Code-only status (honest marker):** the only bench board is FishyServo
(STM32H503 — **no CORDIC peripheral**; the H5 line has an FMAC instead).
Microspora (STM32G431, has CORDIC) is not connected. Verification so far
is host tests plus `thumbv7em-none-eabihf` compile/link (Microspora
release: 29,496 B flash). On-silicon CORDIC timing/accuracy is pending a
G4 bench session; cycle figures sometimes quoted for the peripheral
(~6–12 cycles) are analytic RM0440-style estimates, not measurements.
**Analytic note:** at 24 iterations the peripheral performs a 24-step
rotation sequence on its own clock domain; wall-clock cost therefore
scales with the CORDIC peripheral clock, unlike the fixed-cycle FPU
commands — another reason bench numbers are required before quoting
speedups.

## 4. Optional fixed-point inner loop (`fixed-point-foc`)

For no-FPU MCUs (PY32F072, RP2040, CH32V203) where every `f32` op is a
software call, `barefoc-core` offers an opt-in integer pipeline behind
the `fixed-point-foc` feature (off by default — when disabled the module
and its table do not exist in the build, so default images pay nothing):

- currents/voltages/gains: **Q16.16** in `i32`;
- electrical angle: Q16.16 radians; `sin`/`cos`: **Q15** from a
  257-entry quarter-wave LUT with linear interpolation (integer ops
  only — no float anywhere in the inner step);
- `clarke` / `park` / `inv_park` / centred `svpwm` helpers mirroring the
  `f32` transforms, a Tustin `FixedPointPi` for the `I_d`/`I_q` loops,
  and `FixedPointFoc::foc_step` composing the whole ISR step;
- `f32` `ControlTable` and outer loops are unchanged; gains convert
  once at config-application time (`new_from_f32` boundary helpers).

Parity (host tests, vs the `f32` reference pipeline): Q15 trig worst
error < 1e-3 over a full turn; phase duties within **0.5% of
`voltage_limit`** across a `[0, 2π)` sweep at several operating points;
PI output within 1% of limit on a step sequence.

## 5. Verification summary

| Check | Result |
|---|---|
| `cargo test` barefoc-core (default) | 529 pass |
| same, `--features fast-trig-lut` | 529 pass |
| same, `--features fixed-point-foc` | 536 pass |
| same, both features | 536 pass |
| `cargo xtask check-boards` | fishyservo/miniata/nrf52840 + bareboot presets PASS; hybrid/rp2350_pico2 FAIL (known-blocked `bus_uart` hunk from the uart-multibus lane, not this change); microspora PASS after the probe reborrow fix |
| `cargo xtask test-host` | drivers/comms PASS; root/bareBoot FAIL (other lanes' dirty-tree items, unchanged); barefoc-hal FAIL (pre-existing missing `ref/esp-hal` manifest) |
| FishyServo release (STM32H503) | 83,472 B flash, 12,136 B bss (slot 90,112 B, slack 6,640 B) |
| Microspora release (STM32G431) | 29,496 B flash, 816 B bss, CORDIC probe linked (code-only) |
| `barefoc-core` thumbv6m/thumbv7em/thumbv8m.main check with `fast-trig-lut,fixed-point-foc` | PASS (covers RP2040/PY32F072-class no-FPU compile; no rp2040/py32f072 example cfg exists for a full firmware link) |

No `bareConfig` change was required: this change adds no registers,
schema fields, or BSP surface — the features are library-internal.
