---
layout: default
title: "Automated HIL Test Harness"
nav_order: 4
parent: "Simulation"
permalink: /simulation/hil_test_harness/
---

# Automated HIL Test Harness

The headless `hil-runner` crate (`hil-runner/`) provides repeatable Hardware-in-the-Loop verification in three tiers.

```mermaid
flowchart TD
    T1["Tier 1: host tests + barefoc-sim SIL (0 hardware)"] --> T2["Tier 2: hil-runner bench stages"]
    T2 -->|"Flash"| SWD["WCH-LinkE SWD script"]
    T2 -->|"Registers"| ROCKY["Rocky I2C passthrough (native USB CDC-ACM)"]
    T2 --> T3["Tier 3: JSON TestReport"]
    T1 -.->|"virtual node dry-run"| T2
```

## Tiers

| Tier | Command | Hardware | Asserts |
|:---:|---|:---:|---|
| 1 | `cargo test -p hil-runner -p barefoc-sim -p barefoc-core` | none | Stage assertions against mock/virtual buses; SIL closed-loop angle step publishes raw telemetry monotonically with `loop_time_us = dt_foc` |
| 2 (dry-run) | `hil-runner --dry-run` | none | Full stage pipeline against the in-process ControlTable-backed virtual node (flash stage skipped) |
| 2 (bench) | `hil-runner --config hil.toml` | yes | Flash, identity, sensor scan, raw telemetry sanity, bounded motion (when a motor is fitted), emergency disarm, SaveConfig reboot persistence |
| 3 | JSON report file/stdout | — | Machine-readable per-stage PASS/FAIL/SKIPPED records for agent verification loops; non-zero exit on any FAIL |

## Raw Diagnostic Telemetry

The runner stamps one sample per control tick into the extended
telemetry block (`0x2A8..0x2C0`, see
[Memory Map §7](/communication/control_table/memory_map/)):
`SampleTimestampUs` (µs), `SampleLoopTimeUs` (µs, mirrored from the
in-table `REG_LOOP_TIME_US` at `0x1D0`), `RawSensorAngle` (rad,
pre-offset/pre-direction sensor read-path latch, `0.0` with no sensor
fitted), and `PhaseCurrentA/B/C` (A, `NaN` when unequipped;
single-phase IPROPI mirrors report the sensed phase in `A` and `0.0`
in `B`/`C`). Publication never alters `PresentPosition`.

## Bench Profile (TOML)

```toml
board = "fishyservo"
port = "/dev/serial/by-id/usb-Rocky_Robotics_Rocky_MCU_Link__USB_CDC-ACM__ROCKY-RP2350-001-if02"
node = 0x20
firmware = "hil-runner/benches/fishyservo-full.bin"
flash_script = "python3 bareBoot/scripts/flash_stm32h503_pyocd.py {firmware} 0x08000000; ..."
reset_command = "python3 bareBoot/scripts/reset_stm32h503_pyocd.py"
max_current_a = 0.8
max_loop_us = 10000
sensors_fitted = false
motor_fitted = false
```

`sensors_fitted = false` makes a zero-device scan a PASS (bench
boards without fitted TMAGs); `motor_fitted = false` reports the
motion stages as `SKIPPED-NO-MOTOR` instead of running them. The
emergency-disarm stage always runs (torque-enable asserted to 0 and
read back).

## Transport Confinement (FishyServo Bench)

The FishyServo board is I2C-only: SWD flashing uses the WCH-LinkE
halted-core script (`bareBoot/scripts/flash_stm32h503_pyocd.py`,
full-image programming with the commit journal rewritten by
`fix_journal_crc_stm32h503.py` — the script's verify step has one
deterministic quad-word mismatch at `0x0801B110`), and register
access uses the Rocky I2C passthrough over native USB CDC-ACM
(`barefoc-master` passthrough framing; ENTER re-sent before every
transaction because the Rocky watchdog is 500 ms). The `HilBus`
trait keeps stage logic transport-agnostic: the virtual node serves
dry-runs, and native-USB/CMSIS-DAP transports can slot in later.

Measured on the FishyServo bench (no motor, no sensors): steady
loop time ≈ 8.1 ms (repeated failed I2C sensor probes dominate the
tick), raw angle `0.0`, phase currents `0.0` (IPROPI mirror,
disarmed), timestamps monotonic at the loop cadence.
