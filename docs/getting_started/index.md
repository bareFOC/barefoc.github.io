---
layout: default
title: "Getting Started"
nav_order: 2
has_children: true
permalink: /getting_started/
---

# Getting Started

Choose between two workflows depending on whether you want zero-code declarative board bring-up or custom `#![no_std]` Rust firmware.

| Workflow | Best For | Entry Point |
|---|---|---|
| <i class="fa fa-sliders bfoc-ico-blue" aria-hidden="true"></i> **Quick Config** | Bringing up supported/custom PCBs with `barefoc.cfg` and tuning live in **bareConfig** | [Quick Config](/getting_started/simple_cfg/) |
| <i class="fa fa-code bfoc-ico-amber" aria-hidden="true"></i> **Rust Core** | Writing custom `#![no_std]` Rust firmware with `barefoc-core`, `barefoc-drivers`, and `barefoc-hal` | [Rust Core](/getting_started/rust_core/) |
| <i class="fa fa-bolt bfoc-ico-green" aria-hidden="true"></i> **BareBoot** | Handsfree firmware updates over I3C, I2C, CAN, UART, or USB | [BareBoot](/getting_started/bareboot/) |
| <i class="fa fa-microchip bfoc-ico-purple" aria-hidden="true"></i> **Examples** | Complete board reference projects (`FishyServo`, `Miniata`, `MicroSpora`) | [Examples](/examples/) |

[Step 1: Quick Config](/getting_started/simple_cfg/){: .btn .btn-step }
[Step 1: Rust Core](/getting_started/rust_core/){: .btn .btn-step }
[BareBoot](/getting_started/bareboot/){: .btn .btn-docs }
[Examples](/examples/){: .btn .btn-docs }
