---
layout: default
title: "Current Mirror Sensing"
nav_order: 4
parent: "Current Sensing"
permalink: /current_sensing/current_mirror/
---

# Current Mirror Sensing

Smart gate drivers and modern monolithic H-bridge ICs often include integrated current mirrors directly on the silicon die (such as Texas Instruments SENSEFET technology).

<svg viewBox="0 0 600 205" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Integrated SENSEFET current mirror IPROPI schematic feeding R_IPROPI and MCU ADC" style="max-width: 100%; height: auto; display: block; margin: 1rem 0;">
  <defs>
    <marker id="cm-arrow-b" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#3b82f6"/>
    </marker>
    <marker id="cm-arrow-a" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"/>
    </marker>
    <marker id="cm-arrow-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#10b981"/>
    </marker>
  </defs>
  <!-- Smart Driver IC Boundary -->
  <rect x="16" y="18" width="235" height="168" rx="8" fill="none" stroke="#64748b" stroke-width="1.6" stroke-dasharray="5 4"/>
  <text x="28" y="36" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" fill="#64748b">Smart Gate Driver / H-Bridge Die</text>
  <!-- Power FET -->
  <rect x="30" y="52" width="118" height="44" rx="6" fill="none" stroke="#3b82f6" stroke-width="2"/>
  <text x="89" y="71" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Power FET</text>
  <text x="89" y="87" font-family="ui-monospace, monospace" font-size="10" fill="#3b82f6" text-anchor="middle">I_phase (N cells)</text>
  <!-- Mirror FET -->
  <rect x="30" y="122" width="118" height="44" rx="6" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="89" y="141" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">SENSEFET Mirror</text>
  <text x="89" y="157" font-family="ui-monospace, monospace" font-size="10" fill="#f59e0b" text-anchor="middle">1 : K ratio (1 cell)</text>
  <!-- Shared Gate Link -->
  <line x1="89" y1="96" x2="89" y2="122" stroke="#64748b" stroke-width="1.6" stroke-dasharray="3 2"/>
  <!-- Power FET to Motor Phase -->
  <line x1="148" y1="74" x2="295" y2="74" stroke="#3b82f6" stroke-width="2" marker-end="url(#cm-arrow-b)"/>
  <rect x="302" y="52" width="132" height="44" rx="6" fill="none" stroke="#10b981" stroke-width="2"/>
  <text x="368" y="71" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">Motor Phase</text>
  <text x="368" y="87" font-family="ui-monospace, monospace" font-size="10" fill="#10b981" text-anchor="middle">Zero Shunt Loss</text>
  <!-- Mirror FET to IPROPI Pin -->
  <line x1="148" y1="144" x2="295" y2="144" stroke="#f59e0b" stroke-width="2" marker-end="url(#cm-arrow-a)"/>
  <text x="220" y="136" font-family="ui-monospace, monospace" font-size="10" font-weight="600" fill="#f59e0b" text-anchor="middle">IPROPI</text>
  <!-- R_IPROPI Node -->
  <rect x="302" y="122" width="132" height="44" rx="6" fill="none" stroke="#f59e0b" stroke-width="2"/>
  <text x="368" y="141" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">R_IPROPI to GND</text>
  <text x="368" y="157" font-family="ui-monospace, monospace" font-size="10" fill="#f59e0b" text-anchor="middle">V = (I / K) * R</text>
  <!-- V_IPROPI to ADC & CurrentMirrorSense -->
  <line x1="434" y1="144" x2="478" y2="144" stroke="#10b981" stroke-width="2" marker-end="url(#cm-arrow-g)"/>
  <rect x="484" y="114" width="102" height="60" rx="6" fill="none" stroke="#10b981" stroke-width="2"/>
  <text x="535" y="136" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600" fill="currentColor" text-anchor="middle">MCU ADC</text>
  <text x="535" y="153" font-family="ui-monospace, monospace" font-size="9.5" fill="#10b981" text-anchor="middle">CurrentMirror</text>
  <text x="535" y="165" font-family="ui-monospace, monospace" font-size="9.5" fill="#10b981" text-anchor="middle">Sense</text>
</svg>

---

## Operating Characteristics

- **Zero Resistor Heat Dissipation**: Replaces bulky, heat-dissipating milliohm shunt resistors with a scaled ratio transistor (e.g. 1:10,000 ratio).
- **Proportional Voltage Output**: Generates an analog voltage directly proportional to instantaneous phase current.
- **`CurrentMirrorSense`**: BareFOC provides the `CurrentMirrorSense` struct in `barefoc-drivers` to normalize current mirror voltage curves directly into the standard `CurrentSense` trait.

## Configuration & Usage

For drivers with integrated `IPROPI` current mirrors (such as `drv8411a`), configure `current_sense: lowside`, ADC pins, and `ripropi_ohms` directly in `[gate_driver]`, or instantiate `CurrentMirrorSense` in Rust.

**barefoc.cfg:**

```ini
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
use barefoc_drivers::dc::current_mirror::CurrentMirrorSense;

// Scale: 1200 mV per Ampere, zero-current quiescent at 1.65 V
let mut mirror_sense = CurrentMirrorSense::new(adc_channel, 1.2, 1.65);
mirror_sense.init();
```
