---
layout: default
title: "Current Mirror Sensing"
nav_order: 4
parent: "Current Sensing"
permalink: /current_sensing/current_mirror/
---

# Current Mirror Sensing

Smart gate drivers and modern monolithic H-bridge ICs often include integrated current mirrors directly on the silicon die (such as Texas Instruments SENSEFET technology).

---

## Operating Characteristics

- **Zero Resistor Heat Dissipation**: Replaces bulky, heat-dissipating milliohm shunt resistors with a scaled ratio transistor (e.g. 1:10,000 ratio).
- **Proportional Voltage Output**: Generates an analog voltage directly proportional to instantaneous phase current.
- **`CurrentMirrorSense`**: BareFOC provides the `CurrentMirrorSense` struct in `barefoc-drivers` to normalize current mirror voltage curves directly into the standard `CurrentSense` trait.

## Simple (`barefoc.cfg`) vs Expert (`barefoc-core` Rust)

### Simple: `barefoc.cfg`

For drivers with integrated `IPROPI` current mirrors (such as `drv8411a`), configure `current_sense: lowside`, ADC pins, and `ripropi_ohms` directly in `[gate_driver]`:

```ini
[gate_driver]
type: drv8411a
high_pwm_pin: PA9, PA8, PA6, PA15
low_pwm_pin: PB0, PB15, PA7, PB5
current_sense: lowside
current_adc_pin: PA5, PA3, PA4, PA2
ripropi_ohms: 1000.0
```

### Expert: `barefoc-core` Rust

```rust,no_run
use barefoc_drivers::dc::current_mirror::CurrentMirrorSense;

// Scale: 1200 mV per Ampere, zero-current quiescent at 1.65 V
let mut mirror_sense = CurrentMirrorSense::new(adc_channel, 1.2, 1.65);
mirror_sense.init();
```
