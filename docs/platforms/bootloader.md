---
layout: default
title: "Bootloader"
nav_order: 1
parent: "Platform & Boot"
permalink: /platforms/bootloader/
---

# Bootloader

Compact robotics actuators often lack physical reset buttons, tactile switches, or exposed SWD programming headers once mechanically enclosed.

The `barefoc::traits::bootloader` module and `barefoc-stm32` HAL drivers coordinate hands-free over-the-air (OTA) bootloader hand-offs between running application firmware and **BareBoot** (the standard 16 KiB recovery bootloader at `0x0800_0000`, `app_origin = 0x0800_6000`) using persistent SRAM mailbox tokens. The mailbox is **bidirectional**: the application requests bootloader entry, and BareBoot hands its active static address back to the application before `JumpToApp`.

---

## 1. Hand-Off Sequence & Safety Guarantee

When a host initiates a firmware update over I2C, UART, CAN, or USB, the actuator must transition cleanly from closed-loop commutation to the bootloader without mechanical jerking, dead-time shoot-through, or runaway motion:

```mermaid
sequenceDiagram
    autonumber
    actor Host as Host Programmer (AgentLA / Katapult)
    participant App as Application Firmware
    participant Inverter as Gate Driver / PWM
    participant SRAM as SRAM Mailbox (_stack_end)
    participant Boot as Katapult Bootloader (0x0800_0000)

    Host->>App: Hand-off trigger (!BOOT, 0x122, RPC, CAN 0x7F)
    App->>Inverter: Disarm PWM into high-Z Coast mode
    App->>App: Disable global interrupts (cortex_m::interrupt::disable)
    App->>SRAM: Write SoftResetMailbox (magic, dynamic_node_id, bus_type, crc32) to 0x2000_7FE0
    App->>App: Execute SCB::sys_reset()
    Note over App, Boot: System Reset Occurs
    Boot->>SRAM: Inspect SoftResetMailbox at 0x2000_7FE0 & verify CRC32
    SRAM-->>Boot: Valid mailbox found: preserve active dynamic node ID
    Boot->>Boot: Invalidate token (set to 0)
    Boot->>Host: Enter permanent USB / I2C / I3C / CAN flashing mode at dynamic node ID
```

---

## 2. Dynamic Mailbox Architecture (`SoftResetMailbox`)

In multidrop networks (I3C, I2C, CAN), nodes dynamically assigned an address (e.g. `0x42`) must retain that address when rebooting into the bootloader to prevent bus collisions or requiring NOR flash erases.

The system uses `SoftResetMailbox` placed at uninitialized SRAM (`0x2000_7FE0..0x2000_8000` on STM32H503):

```rust
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SoftResetMailbox {
    pub magic: u64,           // REQUEST_BOOTLOADER, REQUEST_APP, or REQUEST_START_APP
    pub dynamic_node_id: u8,   // Active dynamic (I3C) or static (I2C) bus address
    pub bus_type: u8,          // Comms bus: BUS_TYPE_I2C=1, 2=I3C, 3=CAN, 4=UART
    pub flags: u16,            // Reserved
    pub can_assigned_id: u32,  // CAN dynamic arbitration ID
    pub reserved: [u32; 3],    // Alignment padding
    pub crc32: u32,            // IEEE 802.3 CRC32 over bytes 0..28
}
```

The canonical definition of `SoftResetMailbox`, the `REQUEST_*` magics and
`BUS_TYPE_*` encodings, and the CRC32-IEEE implementation lives in the
zero-dependency `bare-commons` crate (`bare_commons::boot::SoftResetMailbox`,
`bare_commons::crc::crc32_ieee`). It is re-exported through
`bareboot_protocol`, `bareboot_helper`, and
`barefoc_stm32::bootloader`, so existing paths keep working and BareBoot /
BareFOC share one byte-identical wire layout.

### Supported Magic Tokens

The mailbox supports bidirectional handoff between bootloader and application:

| Token Constant | Value (Hex) | ASCII / Label | Purpose |
|---|---|---|---|
| `REQUEST_BOOTLOADER` | `0x5984_E3FA_6CA1_589B` | Magic Seed | Application requests entry into recovery bootloader |
| `REQUEST_APP` | `0x4649_5348_4150_5031` | `"FISHAPP1"` | Bootloader requests execution of application firmware |
| `REQUEST_START_APP` | `0x5354_4152_5441_5050` | `"STARTAPP"` | Alternate start-app request token |

`SoftResetMailbox::is_valid()` validates that `magic` matches one of these accepted tokens and that `crc32` correctly matches the IEEE 802.3 CRC over the first 28 bytes.

### Mailbox Inspection Helper

```rust
// Read mailbox from SRAM location (e.g. 0x2000_7FE0)
if let Some(mb) = barefoc_stm32::bootloader::read_soft_reset_mailbox(0x2000_7FE0 as *const _) {
    if mb.is_valid() {
        let node_id = mb.dynamic_node_id;
        // Apply dynamic node address
    }
}
```

### Warm Reboot Validation Flow
1. **Application**: Prior to reset, writes `SoftResetMailbox` with `dynamic_node_id` and CRC32 to `0x2000_7FE0`.
2. **Bootloader**: Checks `0x2000_7FE0`. If `magic` matches and CRC32 is valid, BareBoot binds immediately to `dynamic_node_id` with zero flash wear.
3. **Fallback**: If uninitialized or corrupted, the bootloader falls back to persistent flash storage (Sector 14/15) or deterministic UID hash addressing.

### Static Address Handoff: BareBoot -> BareFOC

In a native `I2C` BareBoot build (`#[cfg(host_i2c)]`, `I2C2` on `PB3`/`PB4` AF8 or `I2C1` on `PB6`/`PB7` AF4), the bootloader owns the node's static 7-bit address (`0x08..=0x77`, patched per board via the `BBADDR01` flash slot and `flash_bareboot_swd.py --addr`). Immediately before `RunnerAction::JumpToApp` to `APP_BASE = 0x0800_6000`, `prepare_for_jump()` writes `SoftResetMailbox::new(0, node_addr, BUS_TYPE_I2C)` with a **non-bootloader** magic (`REQUEST_APP` / `REQUEST_START_APP`) so the next reset is not mistaken for a recovery request.

```mermaid
sequenceDiagram
    autonumber
    participant Host as Host / SWD Provisioner
    participant BL as BareBoot (I2C target)
    participant MB as SoftResetMailbox 0x2000_7FE0
    participant APP as BareFOC (unified supervisor)
    participant NVM as H5FlashStorage Sectors 14-15

    Host->>BL: flash_bareboot_swd.py --addr 0x20 (BBADDR01 patch)
    BL->>BL: Bind I2C2_OAR1 to static 0x20 on boot
    BL->>MB: node_id=0x20, bus_type=BUS_TYPE_I2C, REQUEST_APP, CRC32
    BL->>APP: JumpToApp (0x0800_6000)
    APP->>MB: read_soft_reset_mailbox() -> is_valid()
    APP->>NVM: Tier 1 -> Tier 2: persist 0x20
    APP->>APP: #[cfg(bus_i2c)] Stm32I2cTarget bound to 0x20
    Note over APP: Cold boot / brownout: load active_node_id from NVM (Tier 2)<br/>or UID fallback (Tier 3), ACK immediately (no ENTDAA)
```

**Tier order on the BareFOC side**: Tier 1 = `SoftResetMailbox` (valid magic + CRC32), Tier 2 = `NVM FlashStorage` (`H5FlashStorage` ping-pong Sectors 14–15), Tier 3 = deterministic UID-derived fallback. `#[cfg(bus_i2c)]` `target_node_id = active_node_id` binds directly on cold boot and brownout; there is no `DAVAL = 0` placeholder and no wait for I3C `ENTDAA`. The application services `I2C2_EV` / `I2C2_ER` with `Stm32I2cTarget` and re-enters BareBoot on a matched single-byte `0xF0` strobe. See [I2C Target](/bareboot/protocols/i2c/) and [FishyServo](/examples/fishyservo/).

### Boot Window Immunity & Clean Exit (`CMD_COMPLETE`)

- **App-Polling Immunity**: During the 1500 ms boot window (`boot_window_ms: 1500` in `configs/bareboot-i2c2.cfg`), raw I2C address matches (`I2C_ISR_ADDR`), `RXNE`/`TXIS` polling, and non-Katapult register writes from continuous host polling do not cancel `boot_window_active` or reset `idle_ms`. Only valid framed Katapult commands (`CMD_CONNECT`, etc.) or an explicit single-byte `0xF0` strobe keep the bootloader active.
- **Zero-Block `CMD_COMPLETE` Exit & Bounded TX Drain**: A host that entered BareBoot (e.g. via `RebootCommand` or `0xF0`) can exit cleanly back to an intact application by sending `CMD_COMPLETE` with 0 blocks written; BareBoot ACKs and jumps to `APP_BASE` without touching flash or the commit journal (and rejects `CMD_COMPLETE` with `COMMAND_ERROR` if flash is blank or an update already started). Once `CMD_COMPLETE` completes, BareBoot jumps as soon as `tx_idle()` is true or after a 100 ms `tx_drain_timeout_ms` bound so a short/skipped ACK read never stalls launch.
- **Clean I2C Read Framing & Fm+ Timing**: `I2cTargetTransport` flushes `I2C_TXDR` via `I2C_ISR_TXE` in `send_tx()` and unconditionally on `STOPF` (resetting `tx_pos = tx_len; tx_idle = true`) so partial master reads never leave a stale byte in `I2C_TXDR`. `I2C_TIMINGR_400K` uses `SCLDEL=3, SDADEL=1` at 32 MHz HSI to support both 400 kHz Fm and 1 MHz Fm+.
- **Watchdog-Only `BootLoopGuard` & `bus_i2c` Recovery**: `BootLoopGuard` counts only `ResetReason::Watchdog` (`IWDGRSTF`/`WWDGRSTF`) strikes, not `ResetReason::Software` (`SFTRSTF`), and `BareFOC` clears `BootLoopGuard` immediately upon app readiness. In `#[cfg(bus_i2c)]`, the `dc` runner binds `I2C2_EV`/`I2C2_ER` ISRs (`Priority::P1`) for immediate register servicing and error recovery plus 50 ms `RCC_APB1LRSTR` stuck-SDA recovery.

---

## 3. Dynamic Vector Table Derivation (Katapult Compatibility)

Rather than hard-coding static SRAM addresses (which change across chip variants and memory configurations), `Stm32H5Bootloader` calculates the SRAM mailbox address dynamically from the initial stack pointer defined in the hardware vector table:

```rust
// Vector table entry 0 at FLASH_BASE (0x0800_0000) points to the top of SRAM (_stack_end)
let stack_end = core::ptr::read_volatile(0x0800_0000 as *const u32);
let mailbox = (stack_end - 8) as *mut u64;
```

This guarantees 100% binary compatibility between bootloader builds and application images regardless of linker script adjustments.

---

## 3. The `BootloaderHandoff` Trait

Core abstraction in `barefoc::traits::bootloader`:

```rust
pub trait BootloaderHandoff {
    /// Disarm PWM outputs, configure gate drivers into safe coast/high-Z,
    /// write the bootloader request token to the SRAM mailbox, and trigger system reset.
    fn enter_bootloader(&mut self) -> !;

    /// Record the active communication bus metadata before resetting.
    /// bus_type: 0 = unspecified, 1 = I2C, 2 = I3C, 3 = CAN, 4 = UART.
    /// Default is a no-op so existing implementations stay source-compatible.
    fn set_active_bus(&mut self, _bus_type: u8, _node_id: u8) {}
}
```

### Bus Metadata Hand-off (`set_active_bus`)

Both `BootloaderHandoff` and `BootTargetProvider` now expose a `set_active_bus(&mut self, bus_type: u8, node_id: u8)` method with a **default no-op**. It records the active bus type and dynamic/static node ID so the bootloader can immediately answer host queries on the same bus after the reset, removing direct `barefoc_stm32::set_active_dynamic_node_id()` / `set_active_bus_type()` calls from the runners.

| `bus_type` | Bus |
|:---:|---|
| `0` | Unspecified |
| `1` | I2C |
| `2` | I3C |
| `3` | CAN |
| `4` | UART |

`Stm32H5Bootloader` overrides the method and delegates to `set_active_bus_type()` / `set_active_dynamic_node_id()`. The values use the same encoding as the `SoftResetMailbox` described in [Section 2](#2-dynamic-mailbox-architecture-softresetmailbox). Platforms without a dynamic-address bus need not override it. See [HAL Portability Traits](/platforms/hal_portability_traits/#4-bootloader-bus-metadata-handoff) for the full portability boundary.

---

## 4. Hardware Implementation on STM32H5

**barefoc.cfg:**

```ini
[bootloader]
enabled: true
boot_window_ms: 250

[communication host_bus]
protocol: uart
bootloader: true
tx_pin: PB6
rx_pin: PB7
bitrate: 250000
# peripheral omitted: resolved from (mcu, protocol, tx_pin, rx_pin)
```

**Rust (`barefoc-core`):**

```rust,no_run
use barefoc_core::traits::bootloader::BootloaderHandoff;
use barefoc_stm32::stm32h5::bootloader::Stm32H5Bootloader;

// Create bootloader handler for STM32H5 (optionally passing gate driver enable/fault pins)
let mut bootloader = Stm32H5Bootloader::new(None);

// When triggered by bus command:
bootloader.enter_bootloader();
```

### Safety Steps Executed by `enter_bootloader`:

1. **Gate Driver Disarm**:
   Pulls gate driver enable pins low (`nSLEEP` or `ENABLE = LOW`) and floats half-bridge outputs, placing the rotor in passive Coast mode.
2. **Critical Section**:
   Masks all system interrupts using `cortex_m::interrupt::disable()`.
3. **Mailbox Inscription**:
   Writes `0x5984_E3FA_6CA1_589B` (`REQUEST_BOOTLOADER`) to the top 64-bit word of SRAM.
4. **Data Synchronization Barrier**:
   Executes `cortex_m::asm::dsb()` to flush bus write pipelines.
5. **System Soft-Reset**:
   Calls `cortex_m::peripheral::SCB::sys_reset()`.

---

## 5. Bus Invocation Triggers

The bootloader hand-off can be initiated through any supported communication protocol:

| Bus Interface | Invocation Syntax / Payload | Handling Module | Context |
|---|---|---|---|
| **MultiBus / I2C Target** | Raw byte `0xF0` or write `0xF0` to `0x63` / `0x122`, addressed to the node's static 7-bit address (`0x08..=0x77`) | `barefoc-multibus::strobe`, `barefoc-stm32::bus_target_i2c` (`I2C2_EV` / `I2C2_ER` ISR under `#[cfg(bus_i2c)]`) | Hardware Peripheral ISR / Interrupt Executor |
| **I3C Target** | CCC `RSTACT` (defining byte `0x02`) or raw byte `0xF0` | `barefoc-multibus::strobe`, `barefoc-stm32::bus_target_i2c` | Hardware Peripheral ISR / Interrupt Executor |
| **Commander ASCII** | Command `!BOOT\n` or `B\n` | `barefoc-commander::SmartServoCommander` | Task Stream / Line Processor |
| **Fibre RPC** | Call method `reboot_bootloader()` | `barefoc-fibre::servo` | RPC Endpoint Dispatcher |
| **CAN Bus** | Admin frame `0x3F0` or frame `0x07F` with token `0x5984_E3FA_6CA1_589B` | `barefoc::communication::can` | CAN Frame Filter |

---

## 6. Interrupt-Level In-Band Strobe Preemption

To prevent application lockout when motor control loops, busy telemetry streaming, or blocked cooperative tasks monopolize the CPU, in-band bootloader strobes are processed in hardware interrupt service routine (ISR) context rather than in cooperative tasks:

- **I2C / I3C Peripheral ISR Hook**: The `i2c_isr_strobe_hook` evaluates incoming write frames directly inside the event interrupt handler or on a dedicated Embassy `InterruptExecutor` (such as TIM6 on STM32H5).
- **Deterministic Latency**: Host strobe `0xF0` is decoded within microseconds, immediately disarming the motor driver and triggering system reset into BareBoot even if background application tasks are starved or non-yielding.
- **Wire Safety**: Single-byte `0xF0` frames bypass application register map latching and immediately trigger warm reset, avoiding corruption of live actuator registers.

---

## 7. Failsafe HardFault and Panic Recovery Trampoline

When an unhandled CPU exception (HardFault, divide-by-zero, memory fault) or software panic occurs during high-speed motor execution, the default `#![no_std]` behavior of spinning in an infinite loop (`loop {}`) can leave active H-bridge power FETs conducting, risking thermal runaway and motor winding damage while locking out host communication.

BareFOC provides `barefoc_failsafe_recovery()` in `barefoc-stm32` as the central exception and panic recovery handler:

```rust
#[inline(never)]
#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    barefoc_stm32::bootloader::barefoc_failsafe_recovery();
}

#[cortex_m_rt::exception]
unsafe fn HardFault(_ef: &cortex_m_rt::ExceptionFrame) -> ! {
    barefoc_stm32::bootloader::barefoc_failsafe_recovery();
}
```

### Trampoline Execution Steps:
1. **Interrupt Masking**: Masks all interrupts (`cpsid i`) to prevent recursive faults.
2. **PWM Timer Shutdown**: Immediately writes zero to Capture/Compare Enable Registers (TIM1 CCER, TIM3 CCER, TIM2, TIM4, TIM8, TIM20) and disables Main Output Enable (BDTR MOE = 0), forcing all half-bridge FETs off into safe high-impedance mode.
3. **Gate Driver Low-Power Sleep**: Asserts gate driver `DRV_SLEEP` low (e.g. PB15 on STM32H503) to disable gate driver charge pumps.
4. **Driver Disarm Hook**: Invokes any application-registered `before_reset_hook` callback.
5. **Mailbox Preservation**: Writes the active dynamic node ID, bus type, and CRC32 into `SoftResetMailbox` at `0x2000_7FE0` and writes `REQUEST_BOOTLOADER` (`0x5984E3FA6CA1589B`) to the bootloader SRAM mailbox.
6. **D-Cache Clean & Barriers**: Cleans D-Cache lines covering the mailboxes on Cortex-M7/M33 and executes Data Synchronization Barrier (`dsb()`) and Instruction Synchronization Barrier (`isb()`).
7. **System Reset**: Writes `SYSRESETREQ` (`(0x05FA << 16) | (1 << 2)`) to `SCB_AIRCR`, resetting directly into BareBoot recovery mode for host inspection and reflashing.

---

## 8. 3-Strike `BootLoopGuard` & Watchdog Supervision

All BareBoot + BareFOC targets combine `SoftResetMailbox` with a retained-SRAM `BootLoopGuard` strike counter and hardware `IWDG` supervision:

- **Strike Counting**: BareBoot increments `BootLoopGuard` prior to jumping to the application. If an image faults or triggers an `IWDG` timeout three consecutive times before proving healthy execution, BareBoot stays in recovery mode on the next boot.
- **Health-Gated Clearance**: Application firmware feeds `IWDG` only while the primary control bus is healthy and clears `BootLoopGuard` after 50 ms of stable control-loop + bus operation.
- **Universal Entry Paths**: Single-byte `0xF0` strobe, I3C `EVR_RSTF` / `CCC RSTACT` (`0x02`), `REG_REBOOT_CMD` (`0xDE` = `0x02`), and `barefoc_failsafe_recovery()` all clear `BootLoopGuard` and populate `SoftResetMailbox` before resetting.

[Hands-Free BareBoot Guide](/bareboot/handsfree/){: .btn .btn-docs }

---

## 9. I2C Production Hardening (No-SWD Field Updates)

In production the actuator is mechanically enclosed with no SWD header; the **only** recovery path is the I2C bus. The Rust `I2cTargetTransport` (in the modular `bareboot-stm32h503` library crate) is hardened so a single-node field update can never hang, corrupt, or lock out the bootloader. The hardening is verified by a host-driven fault-injection matrix (H1–H14) over the AgentLA I2C bridge.

| Defect | Symptom | Fix |
|---|---|---|
| **D1** SCL-stuck-low | A wedged master/peer holds SCL low; the whole bus bricks | `scl_low_ms` tracker; ≥50 ms with no bus progress → RCC I2C reset + re-init |
| **D2** Writer session desync | Spurious BERR mid-`RX_BLOCK` leaves `PagedWriter` mid-page | `PollEvent::BusError` resets the writer session; commit journal stays `UPDATE_IN_PROGRESS` (a torn image never boots) |
| **D3** Boot window canceled by noise | EMI `BusReset` ends the field-update window early | Spurious bus error resets `idle_ms` only; only an addressed valid frame / `0xF0` ends the window |
| **H13** Repeated-START leak | Reg-read then bootloader read leaks a stale TX pointer | `tx_pos` reset on every address match (ADDR) |

The modular `bareboot-stm32h503` crate exposes the platform via `pub fn run()`; the binary is a thin `#[entry]` wrapper. Adding a new MCU family is a new `BootPlatform` impl with zero `bareboot-core` changes.

```mermaid
stateDiagram-v2
    [*] --> BootWindow: reset
    BootWindow --> Parked: addressed frame / 0xF0
    BootWindow --> Flashing: RX_BLOCK
    Parked --> Flashing: CONNECT
    Flashing --> Parked: BusError (D2/D3: window survives)
    Flashing --> [*]: COMPLETE + CRC32 -> JumpToApp
    Parked --> [*]: idle_timeout -> JumpToApp
```


## 10. Native I2C Static Addressing — Single-Board Verification (`0x20`)

The `I2C2` BareBoot target binds a per-board static address from the
magic-tagged `BBADDR01` flash slot (`0x08..=0x77`, patched at SWD provision
time with `--addr`). On `JumpToApp` the bootloader writes the active address
into the `SoftResetMailbox` (`0x2000_7FE0`, `BUS_TYPE_I2C`); BareFOC Tier 1
adopts it and persists it to NVM (Tier 2), so cold boots and brownouts ACK
at the same address with no dynamic enumeration.

Verified on a single FishyServo bench board provisioned at **`0x20`**
(bootloader flashed first via SWD, then Katapult app update over I2C):
register reads, `0xF0` app→bootloader re-entry, `COMPLETE` return with
valid mailbox/`VTOR`, and cold-boot Tier-2 ACK all pass. Full evidence and
the defects this surfaced (I2C2 error-flag storm, silent-init lockout,
init-path stack overflow into `.bss`) are recorded in
`reports/bareboot_i2c_static_0x20_verification.md`. Multi-board shared-bus
verification (`0x20` + `0x21`) is deferred to a follow-up change.

> **Stack budget note (32 KiB SRAM parts):** building the multi-KiB
> `RegMap` by value through nested constructor frames can overflow the
> thread stack into `.bss`. The dc runner therefore builds maps/motors/
> sensors in place in statics (`multi_motor_profile_into`,
> `build_multibus_map_into`, `MOTORS_STORE`/`SENSOR_STORE`) — keep new
> init-path temporaries map-sized or smaller, and never nest two.

## 11. App-Side Helper Crate (`bareboot-helper`)

See the dedicated [Integration](/bareboot/integration/) page for the full facade API, trigger table, entry policies, and integration checklist.

Applications don't hand-roll the entry sequence. The `bareboot-helper`
crate (standalone repo at `bareboot-helper/`, depended on via a path/git
dependency) is the transport-agnostic client: pure trigger decoders for
every bus (I2C `0xF0`, I3C CCC, CAN, UART, SPI, USB, BLE), a generic
`(bus_type, node_id)` recording feeding the `SoftResetMailbox` (defined
once in `bareboot-protocol`), and `enter` / `enter_checked` policies
through the platform `BootloaderHandoff`. The crate depends only on
`bareboot-protocol`; reset/disarm/watchdog implementations stay in the
HAL crates (`barefoc-stm32`, `barefoc-esp32`, `barefoc-rp`, …).

App checklist: add the dependency (feature `bareboot` on the HAL enables
it transitively in BareFOC-based firmware), wire panic/HardFault to the
HAL failsafe recovery, call `set_active_bus` once the address is
resolved, decode inbound triggers with the helper, and clear the
boot-loop guard via `healthy_start_completed()` after init.

## 12. STM32H503 I2C2 No-Stretch (`NOSTRETCH = 1`) Pump & Recovery

Both `bareBoot` (`stm32h503`) and `barefoc-stm32` (`Stm32I2cTarget`) run I2C2 with `CR1.NOSTRETCH = 1` so a busy, erasing, or sensor-scanning node NAKs promptly instead of holding SCL low and blocking peer nodes on a shared bus:

- **Application P0/P1 split (`bareFOC` + `barefoc-stm32`):** `I2C2_EV`/`I2C2_ER` run at priority 0 (`pump_isr`, `speculative_prefill_from_rx2`, and `stage_write_frame` to drain `>2`-byte write frames and clear `STOPF` immediately in P0), deferring `RegMap`/`SHARED_DC` hook execution (`apply_staged_write_frame`) to `TIM7` at priority 1 with `SHARED_DC` locking outside `PRIMASK=1`.
- **BareBoot `BUSY` auto-recovery (`bareBoot/platforms/stm32h503`):** `H5I2cHal::read_isr` tracks `I2C_ISR.BUSY=1` while both `SCL` and `SDA` are idle-high via a static `BUSY_IDLE_POLLS` (`AtomicU32`, zero stack overhead) and triggers `recover_i2c_target()` (`PE = 0 -> 1`) after 5,000 idle polls.
- **Host settle & reply drain:** `bareboot-client::PassthroughBus` waits 50 ms after `OP_ENTER` and 250 ms after the `0xF0` bootloader strobe before issuing `CONNECT`, and `hil-runner` drains `CONNECT`/`COMPLETE` replies before `wait_for_app` so `BareBoot` completes `tx_buf` drain and jumps immediately to the application.
