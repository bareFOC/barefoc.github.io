---
layout: default
title: "HAL Portability Traits"
nav_order: 6
parent: "Platform & Boot"
permalink: /platforms/hal_portability_traits/
---

# HAL Portability Traits

The **HAL portability traits** are a set of hardware-agnostic `#![no_std]` interfaces that let `bareFOC` runners operate over chip-independent board services. They were introduced to remove direct `barefoc_stm32::*` imports from `bareFOC/src/hal.rs` and the unified `runners/foc.rs` supervisor, so the exact same runner logic can be reused across `barefoc-stm32`, `barefoc-rp`, `barefoc-py32`, `barefoc-esp32`, and `barefoc-ch32`.

The design follows the porting guide's *Pattern 1* (C++ virtual dispatch → Rust generics): monomorphized generics, no `dyn`, no heap allocation, no `unsafe` in the core crates. HAL implementations supply concrete peripherals; runners stay generic.

> **Motivation:** the audit in `reports/archives/hal_portability_audit.md` identified four chip-coupled subsystems (MultiBus target transports, hardware watchdog, kinematics flash storage, and bootloader bus metadata) plus two smaller ones (CSA gain control and board-level service bundling). Each is now a trait boundary.

---

## 1. Trait Map

The six traits cover distinct layers:

| Trait | Crate / Module | Purpose | HAL Implementations |
|---|---|---|---|
| [`Watchdog`](#2-watchdog) | `barefoc_core::traits::watchdog` | Feed an independent watchdog; clear the BareBoot boot-loop guard | `Stm32Watchdog` (STM32), `NoopWatchdog` (host/tests) |
| [`BlobStorage`](#3-blobstorage) | `barefoc_core::traits::storage` | Keyed, variable-length binary records in non-volatile memory | `H5FlashStorage` (STM32H5), `RpConfigStorage` (RP2040/RP2350) |
| [`BootloaderHandoff::set_active_bus`](#4-bootloader-bus-metadata-handoff) | `barefoc_core::traits::bootloader` | Hand active bus type + node ID to the bootloader before reset | `Stm32H5Bootloader`; default no-op elsewhere |
| [`CsaGainControl`](#5-csagaincontrol) | `barefoc_core::traits::adc` | Program a current-sense amplifier's V/A gain | `Stm32G4OpAmp` (internal PGA); SPI gate drivers (e.g. DRV8316) |
| [`MultiBusTarget`](#6-multibustarget) | `barefoc_multibus::multibus_target` | Poll an I2C/I3C/SPI target transport against a `ControlTable` | `Stm32I2cTarget`, `Stm32I3cTarget`, `Stm32SpiTarget` |
| [`FocPlatform`](#7-focplatform) | `barefoc_core::traits::platform` | Bundle all board-level services behind one associated-type set | Per-board platform structs in `bareFOC` |

```mermaid
flowchart TD
    subgraph Core["barefoc-core (transport-free)"]
        CLK["Clock"]
        WD["Watchdog"]
        CFG["ConfigStorage"]
        BLOB["BlobStorage"]
        BOOT["BootloaderHandoff / BootTargetProvider"]
        ADC["CsaGainControl"]
        UID["HardwareUid"]
        TRIG["CordicTrig"]
        PLAT["FocPlatform<br/>(bundles all above)"]
        WD --> PLAT
        CFG --> PLAT
        BLOB --> PLAT
        BOOT --> PLAT
        UID --> PLAT
        TRIG --> PLAT
        CLK --> PLAT
    end

    subgraph Comms["barefoc-multibus (control-table feature)"]
        MBT["MultiBusTarget"]
        OUT["BusServiceOutcome"]
        MBT --> OUT
    end

    subgraph HAL["barefoc-hal implementations"]
        SWD["Stm32Watchdog"]
        H5F["H5FlashStorage"]
        RPF["RpConfigStorage"]
        H5B["Stm32H5Bootloader"]
        G4O["Stm32G4OpAmp"]
        TGT["Stm32I2c / I3c / Spi Target"]
    end

    WD -.implemented by.-> SWD
    BLOB -.implemented by.-> H5F
    BLOB -.implemented by.-> RPF
    BOOT -.implemented by.-> H5B
    ADC -.implemented by.-> G4O
    MBT -.implemented by.-> TGT

    subgraph Runner["bareFOC runners (generic)"]
        R["Generic Runner (P: FocPlatform, T: MultiBusTarget)"]
    end

    PLAT -->|"P: FocPlatform"| R
    MBT -->|"T: MultiBusTarget"| R
```

---

## 2. `Watchdog`

Defined in `barefoc-core/src/traits/watchdog.rs`, re-exported as `barefoc_core::{Watchdog, NoopWatchdog}` and `barefoc_core::traits::{Watchdog, NoopWatchdog}`.

The trait abstracts the MCU-independent contract for keeping an independent watchdog serviced and for disarming the BareBoot boot-loop guard after a healthy startup:

```rust
pub trait Watchdog {
    /// Initialise the watchdog with a timeout in milliseconds (idempotent).
    fn init(&mut self, timeout_ms: u32);

    /// Reload / "kick" the watchdog. Safe to call at any frequency.
    fn feed(&mut self);

    /// Clear the BareBoot boot-loop attempt counter after a healthy startup.
    fn clear_boot_guard(&mut self);
}
```

### `NoopWatchdog`

`NoopWatchdog` is a zero-sized, `Copy` implementation whose three methods do nothing. It is intended for host tests and platforms without an independent watchdog. A blanket implementation `impl<T: Watchdog + ?Sized> Watchdog for &mut T` forwards calls through mutable references, matching `HardwareUid`'s pattern.

```rust,no_run
use barefoc_core::{Watchdog, NoopWatchdog};

fn service_loop<W: Watchdog>(wdg: &mut W) {
    wdg.init(100);      // 100 ms timeout
    loop {
        // ... FOC step ...
        wdg.feed();     // keep the independent watchdog from resetting the MCU
    }
}

let mut stub = NoopWatchdog;   // usable on the host / platforms without IWDG
service_loop(&mut stub);
```

### STM32 implementation

`Stm32Watchdog` (in `barefoc-stm32::bootloader`) is a zero-sized handle:

| Method | Delegates to | Effect |
|---|---|---|
| `init(timeout_ms)` | *(no-op)* | H5 IWDG is configured by the BSP/bootloader at startup; reprogramming it risks a window violation |
| `feed()` | `feed_iwdg()` | Reloads the IWDG counter |
| `clear_boot_guard()` | `clear_boot_loop_guard()` | Clears the retained-SRAM `BootLoopGuard` strike counter |

The runner feeds the watchdog in its control loop and clears the boot guard after sustained healthy bus + control-loop operation (50 ms on current BareBoot targets). See [Bootloader](/platforms/bootloader/#8-3-strike-bootloopguard--watchdog-supervision).

---

## 3. `BlobStorage`

Defined alongside `ConfigStorage` in `barefoc-core/src/traits/storage.rs`, re-exported as `barefoc_core::{BlobStorage, ConfigStorage}`.

`ConfigStorage` handles the fixed-size `ControlTable` EEPROM area. `BlobStorage` complements it with **keyed, variable-length binary records** such as kinematics LUTs (`KinematicsFlashConfig`) and multi-motor calibration payloads. No fixed sector offsets leak into the runner: each implementation maps a logical `key` onto its own Flash layout. Callers provide the source/destination buffer, so no heap is required.

```rust
pub trait BlobStorage {
    type Error;

    /// Load blob `key` into `buf`; returns the number of bytes written.
    /// A too-small buffer or missing blob is an error (never silent truncation).
    fn load_blob(&mut self, key: u8, buf: &mut [u8]) -> Result<usize, Self::Error>;

    /// Persist `data` as blob `key` (atomic replacement semantics).
    fn save_blob(&mut self, key: u8, data: &[u8]) -> Result<(), Self::Error>;

    /// Erase blob `key`. Erasing a missing key is success (idempotent).
    fn erase_blob(&mut self, key: u8) -> Result<(), Self::Error>;
}
```

```rust,no_run
use barefoc_core::BlobStorage;

fn restore_lut<S: BlobStorage>(storage: &mut S) -> Result<usize, S::Error> {
    let mut buf = [0u8; 128];
    storage.load_blob(3, &mut buf)
}
```

| Implementation | Crate | Medium | Key mapping |
|---|---|---|---|
| `H5FlashStorage<B>` | `barefoc-stm32` (`stm32h5/flash_storage.rs`) | STM32H5 Bank 2 ping-pong sectors | Kinematics / calibration records alongside `ConfigStorage` slots |
| `RpConfigStorage<B>` | `barefoc-rp` (`flash.rs`) | RP2040/RP2350 on-chip flash | Board-specific records via a `RpFlashBackend` |

See [Flash Storage](/platforms/flash_storage/#blobstorage-variable-length-records) for the sector layout and CRC32 header format used by `H5FlashStorage`.

---

## 4. Bootloader Bus Metadata Handoff

`BootloaderHandoff` and `BootTargetProvider` in `barefoc-core/src/traits/bootloader.rs` gained a **default no-op** method:

```rust
fn set_active_bus(&mut self, _bus_type: u8, _node_id: u8) {}
```

This removes direct `barefoc_stm32::set_active_dynamic_node_id()` / `set_active_bus_type()` calls from runners while keeping existing implementations source-compatible. Platforms without a dynamic-address bus need not override it.

### `bus_type` encoding

| Value | Bus |
|:---:|---|
| `0` | Unspecified |
| `1` | I2C |
| `2` | I3C |
| `3` | CAN |
| `4` | UART |

`node_id` is the dynamic (I3C) or static (I2C) address assigned by the host. The values follow the `SoftResetMailbox` encoding documented in [Bootloader](/platforms/bootloader/#2-dynamic-mailbox-architecture-softresetmailbox).

`Stm32H5Bootloader` overrides the method to delegate to the underlying free functions:

```rust,no_run
use barefoc_core::BootloaderHandoff;
use barefoc_stm32::stm32h5::bootloader::Stm32H5Bootloader;

fn prepare<H: BootloaderHandoff>(handoff: &mut H) {
    handoff.set_active_bus(1, 0x42); // I2C, node 0x42
    // ... later: handoff.enter_bootloader();
}
```

The metadata is written into the mailbox before `enter_bootloader()` disarms PWM and resets, so BareBoot can immediately answer host queries on the same bus. See [Bootloader](/platforms/bootloader/) for the full hand-off sequence.

---

## 5. `CsaGainControl`

Defined in `barefoc-core/src/traits/adc.rs`, re-exported as `barefoc_core::{CsaGainControl, CsaGainError}`.

Current-sense amplifiers with programmable gain (internal PGAs and SPI-configurable gate-driver CSAs) expose a single method that programs the gain in volts per ampere and returns the **realised** gain, which may be quantised to discrete hardware steps:

```rust
pub enum CsaGainError {
    OutOfRange,   // requested V/A outside the amplifier's range
    WriteFailed,  // bus / peripheral write failed
    Unsupported,  // amplifier has no programmable gain
}

pub trait CsaGainControl {
    fn set_gain(&mut self, gain_v_per_a: f32) -> Result<f32, CsaGainError>;
}
```

### `CsaGainError` variants

| Variant | Meaning |
|---|---|
| `OutOfRange` | Requested V/A gain is outside the amplifier's supported range (including non-finite values) |
| `WriteFailed` | The underlying bus or peripheral write failed |
| `Unsupported` | The amplifier does not support programmable gain |

```rust,no_run
use barefoc_core::{CsaGainControl, CsaGainError};

fn auto_range<P: CsaGainControl>(pga: &mut P) -> Result<f32, CsaGainError> {
    let realised = pga.set_gain(5.0)?;  // hardware may round to nearest step
    Ok(realised)
}
```

`Stm32G4OpAmp` (`barefoc-stm32/src/opamp.rs`) implements this trait for internal PGA mode; SPI gate drivers such as DRV8316 can implement it over their CSA gain register. Auto-ranging commissioning and HFI tuning use the trait to select a gain and read back the realised V/A value before closing the current loop. See [CurrentSense Trait](/current_sensing/current_sense_trait/#csagaincontrol-programmable-current-sense-gain).

---

## 6. `MultiBusTarget`

Defined in `barefoc-comms/barefoc-multibus/src/multibus_target.rs`, feature-gated by `control-table`, and re-exported as `barefoc_multibus::{MultiBusTarget, BusServiceOutcome}`.

This trait unifies the STM32 I2C, I3C, and SPI target transports behind one polling surface, so a runner can service any host bus through the same code. The trait lives in `barefoc-multibus` (not `barefoc-core`) because `ControlTable` and `RegServer` live there, avoiding a circular dependency while keeping `barefoc-core` transport-free.

```rust
pub trait MultiBusTarget {
    /// Poll the bus target once; non-blocking (returns Idle when nothing pending).
    fn poll_service(&mut self, table: &mut ControlTable) -> BusServiceOutcome;

    /// Arm the bootloader strobe hook for `target` (default no-op).
    fn enable_bootloader(&mut self, _target: BootTarget) {}

    /// Disable the bootloader strobe hook (default no-op).
    fn disable_bootloader(&mut self) {}
}
```

### `BusServiceOutcome` variants

| Variant | Fields | Meaning |
|---|---|---|
| `Idle` | — | No bus event was pending |
| `WritePhase` | `bytes: usize` | Write phase received; `bytes` payload bytes applied to the table after the pointer latch |
| `ReadPhase` | `requested: usize`, `delivered: usize` | Read phase served; requested vs actually delivered byte counts |
| `WriteRejected` | `bytes: usize` | Write frame rejected (unmapped register, read-only, width mismatch) |
| `Error` | — | Bus driver reported an error |

```rust,no_run
use barefoc_multibus::{MultiBusTarget, BusServiceOutcome, ControlTable};

fn comms_tick<T: MultiBusTarget>(target: &mut T, table: &mut ControlTable) {
    match target.poll_service(table) {
        BusServiceOutcome::Idle => {}
        BusServiceOutcome::WritePhase { bytes } => { /* apply setpoint */ }
        BusServiceOutcome::ReadPhase { requested, delivered } => { /* telemetry served */ }
        BusServiceOutcome::WriteRejected { bytes } => { /* reject / log */ }
        BusServiceOutcome::Error => { /* bus error recovery */ }
    }
}
```

### HAL implementations

Implemented in `barefoc-stm32/src/portability.rs`:

| Target type | Native outcome mapped to `BusServiceOutcome` |
|---|---|
| `Stm32I2cTarget` | `I2cOutcome::{Idle, WritePhase, ReadPhase, WriteRejected, Error}` |
| `Stm32I3cTarget` | `I3cOutcome::{Idle, WritePhase, ReadPhase, WriteRejected, Error}` |
| `Stm32SpiTarget` | `SpiOutcome::{Idle, WritePhase, ReadFrame → ReadPhase, Error}` |

The runner adds a `T: MultiBusTarget` bound instead of naming chip-specific target types. See [Multibus](/communication/multibus/#multibustarget--busserviceoutcome) for the register-table side of this boundary.

---

## 7. `FocPlatform`

Defined in `barefoc-core/src/traits/platform.rs`, re-exported as `barefoc_core::FocPlatform`.

`FocPlatform` mirrors `bareBoot::BootPlatform`: it groups the board-level associated types a runner needs so it can be written generically over `P: FocPlatform` without importing `barefoc_stm32`, `barefoc_rp`, or any other chip crate.

```mermaid
flowchart LR
    P["Runner: P: FocPlatform"] --> C["P::Clock"]
    P --> W["P::Watchdog"]
    P --> CS["P::ConfigStorage"]
    P --> BS["P::BlobStorage"]
    P --> B["P::Bootloader"]
    P --> U["P::Uid"]
    P --> T["P::Trig"]
    P --> BUS["P::Bus (bound to MultiBusTarget by runner)"]
    P --> VBUS["P::VbusAdc (optional)"]
    P --> TEMP["P::TempSensor (optional)"]
    P -.->|"accessors + into_parts()"| RUN["Monomorphized runner"]
```

### Associated types

| Associated type | Bound | Purpose |
|---|---|---|
| `Clock` | `Clock` | Monotonic microsecond clock for the FOC loop |
| `Watchdog` | `Watchdog` | Independent watchdog / boot-loop guard |
| `ConfigStorage` | `ConfigStorage` | `ControlTable` EEPROM persistence |
| `BlobStorage` | `BlobStorage` | Kinematics / calibration blob persistence |
| `Bootloader` | `BootloaderHandoff` | BareBoot handoff (may be a no-op) |
| `Uid` | `HardwareUid` | Factory-programmed hardware unique ID |
| `Trig` | `CordicTrig` | Software `libm` or hardware CORDIC backend |
| `Bus` | *(unconstrained)* | Host bus target; runners add `P::Bus: MultiBusTarget` |
| `VbusAdc` | *(unconstrained)* | Optional bus-voltage ADC channel |
| `TempSensor` | *(unconstrained)* | Optional board temperature sensor |

Accessors: `clock`, `clock_mut`, `watchdog`, `watchdog_mut`, `config_storage`, `config_storage_mut`, `blob_storage`, `blob_storage_mut`, `bootloader`, `bootloader_mut`, `uid`, `trig_mut`, `bus_mut`, plus `vbus_adc()` / `temp_sensor()` (default `None`) and `into_parts()` which decomposes the platform into its eight core parts for move-based runner construction, mirroring `BootPlatform::into_parts`.

> **Topology note:** BLDC/DC drivers, sensors, BEMF samplers, and low-side FOC samplers are deliberately **not** bundled — they vary per runner and remain generic parameters on each runner.

```rust,no_run
use barefoc_core::FocPlatform;

fn start<P: FocPlatform>(mut platform: P) {
    platform.watchdog_mut().init(100);
    platform.watchdog_mut().feed();
    let (clock, wdg, config, blobs, boot, uid, trig, bus) = platform.into_parts();
    // Pass the parts into a monomorphized runner; no dyn, no heap.
}
```

---

## 8. Runner Consumption Flow

The traits come together in a single communications/control tick:

```mermaid
sequenceDiagram
    autonumber
    participant H as Host (I2C/I3C/SPI)
    participant T as T: MultiBusTarget
    participant CT as ControlTable
    participant BL as BlobStorage / ConfigStorage
    participant R as Runner (P: FocPlatform)
    participant W as Watchdog

    H->>T: Register write / read frame
    T->>CT: poll_service() applies write phase
    T-->>R: BusServiceOutcome (WritePhase / ReadPhase)
    CT-->>R: Setpoint / telemetry snapshot
    R->>BL: save_blob() / save_config() on save command
    R->>W: feed() each control tick
    R->>W: clear_boot_guard() after healthy startup
    Note over R: set_active_bus() before bootloader hand-off
```

### Design references

- `openspec/changes/hal-portability-traits/design.md` — decisions and rationale
- `openspec/changes/hal-portability-traits/proposal.md` — change scope and capabilities
- `reports/archives/hal_portability_audit.md` — the peripheral portability audit that motivated these traits

[Bootloader](/platforms/bootloader/){: .btn .btn-docs }
[Flash Storage](/platforms/flash_storage/){: .btn .btn-docs }
[Multibus](/communication/multibus/){: .btn .btn-docs }
