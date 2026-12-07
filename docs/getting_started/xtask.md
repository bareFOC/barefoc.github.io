---
layout: default
title: "Workspace xtask (Developer Guide)"
nav_order: 6
parent: "Getting Started"
permalink: /getting_started/xtask/
---

# Workspace `xtask`

The umbrella repository provides one developer entry point for host
tests and per-board compile checks:

```bash
cargo xtask test-host     # host unit/integration tests in every workspace
cargo xtask check-boards  # cargo check for every discovered board preset
cargo xtask ci            # both, in order
```

`cargo xtask` is an alias (`.cargo/config.toml`) for
`cargo run -p xtask --target x86_64-unknown-linux-gnu --`; the
`xtask/` crate is a root-workspace member and depends only on
`bare-bsp` (for authoritative `.cfg` parsing).

## `check-boards` discovery

No board list is hard-coded. At runtime xtask discovers:

- `bareFOC/examples/*/barefoc.cfg` — each board's `[board] mcu:` is
  mapped to a cargo target triple + feature set, then checked with
  `BAREFOC_BOARD=<cfg> cargo check --manifest-path bareFOC/Cargo.toml`.
  A `bootloader: true` line in the cfg adds the `bootloader` feature,
  mirroring the documented build commands.
- `bareBoot/configs/*.cfg` — each config is first validated with
  `bare_bsp::parse_bareboot_cfg`. Configs whose MCU has a target crate
  under `bareBoot/targets/` are then `cargo check`ed there (the
  STM32H503 I3C target also receives `BAREBOOT_CONFIG=<cfg>`).

MCU mapping (prefix match, so new board revisions just work):

| MCU prefix | barefoc.cfg target / features | bareboot.cfg targets |
|---|---|---|
| `stm32h503*` | `thumbv8m.main-none-eabihf`, `stm32h5` | `stm32h503-i3c` |
| `stm32g4*` | `thumbv7em-none-eabihf`, `stm32g4` | — |
| `nrf52840` | `thumbv7em-none-eabihf`, `nrf52840` | `nrf52840-usb`, `nrf52840-uart` |
| `rp2350` | `thumbv8m.main-none-eabihf`, `rp2350` | `rp2350-usb` |
| `rp2040` | `thumbv6m-none-eabi`, `rp2040` | `rp2040-usb` |
| `py32f072*` | `thumbv6m-none-eabi`, `py32f072` | `py32f072` |
| `py32f403*` | `thumbv7em-none-eabihf`, `py32f403` | — |
| `ch32v203*` | — | `ch32v203-usb` (`riscv32imc-unknown-none-elf`) |

## Reporting semantics

Every step ends as **PASS**, **FAIL**, or **SKIP** (with a reason) in
the final summary, and `xtask ci` exits non-zero if anything failed:

- **`bareFOC` in `test-host` is SKIP**: the firmware crate has no
  host-testable targets; it is verified per-board by `check-boards`.
- **BareBoot configs with no target crate** (e.g. the generic
  STM32F1 preset) are **SKIP / validate-only**: the cfg must still
  parse, and the summary says so explicitly rather than implying a
  compile check happened.
- **A failing board is FAIL with the compiler output printed**,
  including a board that is blocked by another lane's uncommitted
  work. xtask never absorbs or hides such failures — fix the blocker
  and re-run; the board turns green on its own. (At the time of
  writing, the `hybrid` and `rp2350_pico2` boards are reported exactly
  this way: their `bus_uart` path hits the STM32H503-gated
  `comms`/`hal` symbols in `foc.rs` and fails with E0425/E0433.)
- An `mcu:` with **no mapping** is FAIL naming the MCU, so new boards
  force a conscious xtask mapping update instead of being skipped.

## Adding a board

1. Drop `bareFOC/examples/<board>/barefoc.cfg` (or a
   `bareBoot/configs/<board>.cfg`) in place.
2. Run `cargo xtask check-boards` — discovery is automatic.
3. If the MCU prefix is new, add one row to the mapping tables in
   `xtask/src/main.rs` (`barefoc_target` / `bareboot_targets`) and to
   the table above.

## Related

- [Runner Architecture](/getting_started/runner_architecture/) — how each cfg becomes a firmware image
- [Quick Config](/getting_started/simple_cfg/) — writing `barefoc.cfg` files
