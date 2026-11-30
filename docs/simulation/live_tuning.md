---
layout: default
title: "Live Tuning Bridge"
nav_order: 3
parent: "Simulation & Testing"
permalink: /simulation/live_tuning/
---

# Live Tuning Bridge

`barefoc-sim` includes a live network bridge that exposes the simulated motor over a local TCP socket implementing the Fibre RPC protocol.

---

## Architecture

```mermaid
flowchart TD
    GUI["Browser: ODrive Web GUI<br/>(https://gui.odriverobotics.com)"]
    GUI -->|"WebRTC / TCP Socket (127.0.0.1:9999)"| SIM["barefoc-sim live server<br/>- Fibre RPC Protocol Handler<br/>- Continuous Physics Loop<br/>- Real-Time Telemetry Stream"]
```

---

## Launching the Tuning Bridge

To launch the simulated motor server locally:

```bash
cargo run --package barefoc-sim --example live_tuning -- --port 9999
```

1. Open Chromium or Chrome and navigate to [https://gui.odriverobotics.com](https://gui.odriverobotics.com).
2. Select **Connect** $\to$ **TCP Socket** $\to$ `127.0.0.1:9999`.
3. The GUI automatically detects the virtual BareFOC motor, loading live oscilloscope traces for shaft velocity, phase voltages, and motor position.
4. Drag PID sliders in the browser to test gains in real time.
