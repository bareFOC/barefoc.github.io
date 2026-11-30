---
layout: default
title: "Low-Side Current Sensing"
nav_order: 3
parent: "Current Sensing"
permalink: /current_sensing/lowside/
---

# Low-Side Current Sensing

Low-side current sensing places shunt resistors between the source of each low-side MOSFET and power ground.

<svg viewBox="0 0 460 245" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Half-bridge inverter leg with low-side shunt resistor to ground" style="max-width: 100%; height: auto; display: block; margin: 1rem 0;">
  <defs>
    <marker id="ls-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/>
    </marker>
  </defs>
  <!-- Vbus rail -->
  <line x1="90" y1="22" x2="190" y2="22" stroke="#ef4444" stroke-width="2.5"/>
  <text x="140" y="15" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="#ef4444" text-anchor="middle">V_bus</text>
  <line x1="140" y1="22" x2="140" y2="40" stroke="#64748b" stroke-width="2"/>
  <!-- High-Side FET -->
  <rect x="82" y="40" width="116" height="36" rx="6" fill="none" stroke="#3b82f6" stroke-width="2"/>
  <text x="140" y="63" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">High-Side FET</text>
  <!-- Switching node to Motor Phase -->
  <line x1="140" y1="76" x2="140" y2="112" stroke="#64748b" stroke-width="2"/>
  <circle cx="140" cy="94" r="4" fill="#3b82f6"/>
  <line x1="144" y1="94" x2="295" y2="94" stroke="#3b82f6" stroke-width="2" marker-end="url(#ls-arrow)"/>
  <text x="305" y="98" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor">Motor Phase</text>
  <!-- Low-Side FET -->
  <rect x="82" y="112" width="116" height="36" rx="6" fill="none" stroke="#10b981" stroke-width="2"/>
  <text x="140" y="135" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">Low-Side FET</text>
  <!-- Connection to Shunt & ADC tap -->
  <line x1="140" y1="148" x2="140" y2="170" stroke="#64748b" stroke-width="2"/>
  <circle cx="140" cy="159" r="3.5" fill="#f59e0b"/>
  <line x1="143" y1="159" x2="275" y2="159" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 3"/>
  <rect x="275" y="145" width="110" height="28" rx="5" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="330" y="164" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="#f59e0b" text-anchor="middle">CSA / ADC</text>
  <!-- Low-Side Shunt Resistor -->
  <rect x="104" y="170" width="72" height="28" rx="4" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="140" y="189" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Shunt</text>
  <!-- GND -->
  <line x1="140" y1="198" x2="140" y2="216" stroke="#64748b" stroke-width="2"/>
  <line x1="120" y1="216" x2="160" y2="216" stroke="#64748b" stroke-width="2.5"/>
  <line x1="127" y1="222" x2="153" y2="222" stroke="#64748b" stroke-width="2"/>
  <line x1="134" y1="228" x2="146" y2="228" stroke="#64748b" stroke-width="1.5"/>
  <text x="170" y="222" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="600" fill="currentColor">GND</text>
</svg>

---

## Operating Principle & ADC Synchronization

Current flows through a low-side shunt **only when the corresponding low-side MOSFET is actively conducting**:
- When the high-side FET is ON, no current passes through the low-side shunt.
- When the low-side FET is ON, phase current returns to ground through the shunt.

Therefore, the ADC conversion trigger **must be strictly synchronized** to the timer counter midpoint when all low-side FETs are turned on simultaneously (center of the bottom PWM switching period).

<div class="bfoc-viz" data-viz="lowside_adc"></div>

Microcontroller hardware timer triggers (e.g., STM32 `TIM1_TRGO` firing ADC injected conversions) are supported natively in `barefoc-hal`.

---

## Configuration & Usage

**barefoc.cfg:**

```ini
[gate_driver]
type: generic_6pwm
high_pwm_pin: PA10, PA9, PA8
low_pwm_pin: PB15, PB14, PB13
current_sense: lowside
current_adc_pin: PA0, PA1, PA2
shunt_ohms: 0.005
csa_gain: 20.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::current_sense::lowside::LowsideCurrentSense;

// Shunt: 5 mOhm, CSA Gain: 20 V/V, synchronized to TIM1_TRGO
let mut cs = LowsideCurrentSense::new(0.005, 20.0, adc_a, adc_b, Some(adc_c));
cs.init();
```
