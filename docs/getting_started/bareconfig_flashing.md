---
layout: default
title: "bareConfig Flashing (Shared Transport Handoff)"
nav_order: 5
parent: "Getting Started"
permalink: /getting_started/bareconfig_flashing/
---

# bareConfig Flashing: Shared Transport Handoff

`bareConfig` can update a connected board's application firmware
**without closing and re-opening the bus**: the already-open host
transport handle used for `barefoc-master` ControlTable polling is
handed, in-process, to `bareboot-client` for the flash, and the same
handle answers the reconnect poll afterwards. There is no device
re-enumeration and no `/dev` re-probe between app → bootloader → app.

```mermaid
sequenceDiagram
    participant W as bareConfig Worker
    participant T as SharedHostTransport<br/>(one open OS handle)
    participant A as bareFOC app
    participant B as bareBoot<br/>(bareboot-client)
    W->>T: enter_bareboot (REG_CMD_REBOOT_BOOTLOADER)
    T->>A: write 0x0B = 0x01 (fallback: 0x122 = 0xF0)
    A->>B: warm reset into bootloader
    W->>T: flash_via_bareboot(firmware)
    T->>B: CONNECT / RX_BLOCK / EOF / COMPLETE<br/>over BarebootBusRef (borrowed handle)
    B->>A: reset-to-app
    W->>T: reconnect poll REG_MODEL_NUMBER
    T->>A: app answers on same handle
```

## How it works in code

- `SharedHostTransport` (`bareConfig/src/engine/transports.rs`) wraps
  the live `HardwareTransport` taken out of the worker's
  `ControlTableClient`. Nothing is re-opened.
- `enter_bareboot_via(node)` writes the canonical reboot registers:
  **`REG_CMD_REBOOT_BOOTLOADER` (0x0B) = `CMD_BOOTLOADER_REBOOT`
  (0x01)** first — the spelling `barefoc-core`'s
  `ControlTable::request_bootloader_reboot` uses — and falls back to
  **`REG_REBOOT_CMD` (0x122) = `CMD_REBOOT_BOOTLOADER` (0xF0)** if the
  primary write is rejected.
- `BarebootBusRef` is a borrowed `bareboot_client::HostBus` adapter
  over the same handle. `run_flash` consumes the *adapter*, so when
  flashing returns the borrow ends and the handle is immediately
  usable for ControlTable polling again.
- The worker command is
  `WorkerCommand::FlashFirmwareViaBareboot { node_id, firmware_path }`
  (`bareConfig/src/engine/worker.rs`). On completion (success or
  failure) the client is rebuilt on the same handle; on success a
  `REG_MODEL_NUMBER` read proves the app is back, then the normal
  node scan resumes.
- Ordering is covered by mock-transport unit tests
  (`handoff_enters_bareboot_flashes_and_reconnects_on_same_transport`,
  `enter_bareboot_falls_back_to_reboot_cmd_register`,
  `handoff_failure_still_leaves_transport_usable`) using an in-memory
  register transport plus `bareboot_client::InMemoryBus`.

## Transport support matrix

| Transport | Shared-handle handoff |
|---|---|
| UART (serial) | ✓ same `File`, byte-paced exchange like `SerialBus` |
| UART Multibus | ✓ delegates to the existing `SerialMultibusBus` on the same segment |
| I2C | ✓ same `File` (`I2C_SLAVE` re-selected per node) |
| I3C | ✓ same `File` |
| SocketCAN | ✗ explicit error — BareBoot CAN uses a configured bareboot node id (engine default `0x100`), not the app-protocol `0x200 + node` id; guessing would flash the wrong node. Use probe-rs or the `bareboot-client` CLI |
| Browser simulation (wasm) | ✗ explicit `FlashComplete { success: false }` — there is no open OS handle to hand off |

## Related

- [BareBoot](/getting_started/bareboot/) — bootloader concepts and `bareboot.cfg`
- [Runner Architecture](/getting_started/runner_architecture/) — firmware-side supervisor and ControlTable persistence
- [Workspace xtask](/getting_started/xtask/) — verifying every board preset in CI
