---
layout: default
title: "Inline Current Sensing"
nav_order: 2
parent: "Current Sensing"
permalink: /current_sensing/inline/
---

# Inline Current Sensing

Inline current sensing places precision low-resistance shunt resistors (e.g. $10\text{ m}\Omega$ to $50\text{ m}\Omega$) directly in series with the motor phase leads.

<svg viewBox="0 0 580 185" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Inline current sensing schematic with phase shunt resistor, high common-mode CSA, and ADC" style="max-width: 100%; height: auto; display: block; margin: 1rem 0;">
  <defs>
    <marker id="inl-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/>
    </marker>
    <marker id="inl-sig" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"/>
    </marker>
  </defs>
  <!-- Inverter Phase A -->
  <rect x="20" y="30" width="140" height="40" rx="6" fill="none" stroke="#3b82f6" stroke-width="2"/>
  <text x="90" y="55" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">Inverter Phase A</text>
  <!-- Connection to Shunt -->
  <line x1="160" y1="50" x2="215" y2="50" stroke="#3b82f6" stroke-width="2"/>
  <!-- Shunt Resistor -->
  <rect x="215" y="32" width="120" height="36" rx="4" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="275" y="54" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">Shunt Resistor</text>
  <!-- Connection to Motor Winding A -->
  <line x1="335" y1="50" x2="405" y2="50" stroke="#3b82f6" stroke-width="2" marker-end="url(#inl-arrow)"/>
  <rect x="410" y="30" width="145" height="40" rx="6" fill="none" stroke="#10b981" stroke-width="2"/>
  <text x="482" y="55" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">Motor Winding A</text>
  <!-- Sense taps to High Common-Mode CSA -->
  <circle cx="195" cy="50" r="3.5" fill="#f59e0b"/>
  <circle cx="355" cy="50" r="3.5" fill="#f59e0b"/>
  <polyline fill="none" stroke="#f59e0b" stroke-width="1.8" points="195,50 195,125 215,125"/>
  <polyline fill="none" stroke="#f59e0b" stroke-width="1.8" points="355,50 355,125 335,125"/>
  <!-- High Common-Mode CSA -->
  <rect x="215" y="102" width="120" height="46" rx="6" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="275" y="122" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">High Common-</text>
  <text x="275" y="138" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Mode CSA</text>
  <!-- CSA to ADC -->
  <line x1="335" y1="125" x2="405" y2="125" stroke="#f59e0b" stroke-width="2" marker-end="url(#inl-sig)"/>
  <rect x="410" y="107" width="85" height="36" rx="6" fill="none" stroke="#64748b" stroke-width="2"/>
  <text x="452" y="130" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" font-weight="600" fill="currentColor" text-anchor="middle">ADC</text>
</svg>

---

## Operating Characteristics

- **High Common-Mode Rejection Ratio (CMRR) Required**: Because the shunt switches between $0\text{ V}$ and $V_{\text{bus}}$ at high PWM frequencies (up to 40 kHz with $\frac{dV}{dt} \ge 5\text{ V/ns}$), the current sense amplifier (e.g. INA240, AD8418) must possess extremely high AC CMRR ($>90\text{ dB}$).
- **Continuous Sampling**: Unlike low-side sensing, the phase current flows through the shunt throughout the entire electrical cycle. The ADC can sample at any arbitrary moment without needing synchronization to timer reload events.

---

## Configuration & Usage

**barefoc.cfg:**

```ini
[gate_driver]
type: generic_3pwm
pwm_pin: PA8, PA9, PA10
current_sense: inline
current_adc_pin: PA0, PA1
shunt_ohms: 0.010
csa_gain: 50.0
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::current_sense::inline::InlineCurrentSense;

// Shunt: 10 mOhm, CSA Gain: 50 V/V -> Total gain = 50 / 0.010 = 5000 V/A
let mut cs = InlineCurrentSense::new(0.010, 50.0, adc_pin_a, adc_pin_b, None);
cs.init();
```
