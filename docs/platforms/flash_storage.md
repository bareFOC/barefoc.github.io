---
layout: default
title: "Flash Storage"
nav_order: 2
parent: "Platform & Boot"
permalink: /platforms/flash_storage/
---

# Flash Storage

The `barefoc::traits::storage` module and `barefoc-stm32` platform drivers provide power-loss-resilient, ping-pong Flash storage for actuator configuration, PID gains, soft limits, and calibration offsets.

---

## 1. Dual-Slot Ping-Pong Architecture

Writing directly to active flash pages risks parameter corruption if an unexpected power disruption occurs mid-erase or mid-write. `H5FlashStorage` uses a dual-sector ping-pong strategy with rolling sequence numbers and IEEE 802.3 CRC32 verification:

```mermaid
flowchart TD
    subgraph Storage ["STM32H5 Bank 2 (16 KiB Dedicated Config Flash)"]
        direction LR
        S14["Slot 0: Sector 14 (8 KiB)<br/>0x0801_C000<br/>Sequence = 4<br/>CRC32 Valid (ACTIVE)"]
        S15["Slot 1: Sector 15 (8 KiB)<br/>0x0801_E000<br/>Sequence = 3<br/>CRC32 Valid (PREVIOUS)"]
    end

    App["Application / ControlTable"]
    App -->|"load_config()<br/>Scan headers; choose valid slot with highest sequence"| Storage
    App -->|"save_config()<br/>Erase older slot; write header + payload; compute CRC32"| S15
```

### Flash Partitioning Reference (STM32H503KB 128 KiB Flash):

```mermaid
flowchart TD
    subgraph Flash128K ["STM32H503KB 128 KiB Flash (0x0800_0000 - 0x0802_0000)"]
        direction TB
        S0["0x0800_0000 - 0x0800_2000 | Sector 0 (8 KiB)<br/><b>Katapult Recovery Bootloader</b>"]
        S1["0x0800_2000 - 0x0801_C000 | Sectors 1..13 (104 KiB)<br/><b>Application Firmware Slot</b>"]
        S14["0x0801_C000 - 0x0801_E000 | Sector 14 (8 KiB)<br/><b>Config Flash Slot 0 (Slot A)</b>"]
        S15["0x0801_E000 - 0x0802_0000 | Sector 15 (8 KiB)<br/><b>Config Flash Slot 1 (Slot B)</b>"]
        S0 --- S1 --- S14 --- S15
    end
```

### Tier 1 -> Tier 2: Bootloader Address Persistence

For native I2C targets, the static node address originates in BareBoot's `BBADDR01` flash slot. On `JumpToApp`, BareBoot writes `node_id` and `BUS_TYPE_I2C` into `SoftResetMailbox` (Tier 1, `0x2000_7FE0`). BareFOC reads the valid mailbox on first boot and commits the address into `H5FlashStorage` (Tier 2) via `save_config()`. On later cold boots or brownouts (`!mailbox_valid`), `load_config()` returns the persisted address and `#[cfg(bus_i2c)]` binds `Stm32I2cTarget` directly — Tier 3 is the deterministic UID fallback for unprovisioned boards. The address is therefore stable across power cycles without re-running `ENTDAA`. See [Bootloader](/platforms/bootloader/).

---

## 2. 32-Byte Header Format

Each 8 KiB storage slot begins with a quadword-aligned 32-byte header:

| Byte Offset | Field Name | Data Type | Encoding | Description |
|:---:|---|---|:---:|---|
| `0x00` – `0x03` | `magic` | `u32` | `0x464F435F` | ASCII `"FOC_"` signature identifier |
| `0x04` – `0x05` | `version` | `u16` | Little-Endian | Storage schema layout version (`0x0001`) |
| `0x06` – `0x07` | `sequence` | `u16` | Little-Endian | Monotonically incrementing write sequence counter |
| `0x08` – `0x0B` | `payload_len` | `u32` | Little-Endian | Length of following data payload (96 bytes for EEPROM) |
| `0x0C` – `0x0F` | `crc32` | `u32` | Little-Endian | IEEE 802.3 CRC32 checksum computed over the payload |
| `0x10` – `0x1F` | `reserved` | `[u8; 16]` | Zeroes | Alignment padding for 32-byte quadword flash writes |

---

## 3. The `ConfigStorage` Trait

Core abstraction in `barefoc::traits::storage`:

```rust
pub trait ConfigStorage {
    type Error: core::fmt::Debug;

    /// Load persisted configuration into the provided Control Table.
    /// If flash is empty or corrupt, returns an error.
    fn load_config(&mut self, table: &mut ControlTable) -> Result<(), Self::Error>;

    /// Commit the active Control Table EEPROM section into flash.
    fn save_config(&mut self, table: &ControlTable) -> Result<(), Self::Error>;

    /// Reset configuration parameters to factory defaults and commit to flash.
    fn factory_reset(&mut self, table: &mut ControlTable) -> Result<(), Self::Error>;
}
```

---

## 4. Hardware Implementation (`H5FlashStorage`)

```rust,no_run
use barefoc_core::traits::storage::ConfigStorage;
use barefoc_stm32::stm32h5::H5FlashStorage;
use embassy_stm32::flash::Flash;
use embassy_stm32::mode::Blocking;

// 1. Initialize Flash peripheral driver
let flash = Flash::new_blocking(p.FLASH);

// 2. Initialize H5FlashStorage targeting Bank 2 Sectors 14 & 15 (0x0801_C000)
let mut storage = H5FlashStorage::new(flash, 0x0801_C000);

// 3. Load configuration on startup with automatic fallback to factory defaults
if let Err(e) = storage.load_config(&mut table) {
    table.load_factory_defaults();
    let _ = storage.save_config(&table);
}
```

### Power-Loss Resilience Workflow:

1. **Write Phase**:
   When `save_config()` is called, the driver identifies the inactive slot (the one with the lower sequence number), erases its sector, writes the data payload, and then writes the 32-byte header with the incremented sequence counter and calculated CRC32.
2. **Boot Recovery**:
   On reset, `load_config()` inspects both sectors. If power was cut while erasing or writing Sector 15, its CRC32 or magic header will fail validation. The driver automatically discards Sector 15 and loads valid parameters from Sector 14 without data loss.

---

## `BlobStorage`: Variable-Length Records

`ConfigStorage` is tailored to the fixed-size `ControlTable` EEPROM area (`0x00..0x60`). For opaque, variable-length board-specific records such as kinematics LUTs (`KinematicsFlashConfig`) and multi-motor calibration payloads, `barefoc_core::traits::storage` also defines the complementary [`BlobStorage`](/platforms/hal_portability_traits/#3-blobstorage) trait:

```rust
pub trait BlobStorage {
    type Error;
    fn load_blob(&mut self, key: u8, buf: &mut [u8]) -> Result<usize, Self::Error>;
    fn save_blob(&mut self, key: u8, data: &[u8]) -> Result<(), Self::Error>;
    fn erase_blob(&mut self, key: u8) -> Result<(), Self::Error>;
}
```

Callers provide the buffer, so no heap is required; a too-small buffer or a missing blob is an error rather than a silent truncation. Erasing a missing key is idempotent. `H5FlashStorage` implements `BlobStorage` over the same CRC32-protected ping-pong sectors described above, mapping each logical `key` onto its own flash layout without exposing sector offsets to runners. `RpConfigStorage` in `barefoc-rp` provides the equivalent on RP2040/RP2350. See [HAL Portability Traits](/platforms/hal_portability_traits/#3-blobstorage) for the full trait map and HAL implementation table.

---

## Portable Kinematics Model vs. STM32 Persistence

Kinematics configuration is split into a chip-independent model and a chip-specific byte layout:

| Layer | Type | Responsibility |
|---|---|---|
| `barefoc-core::kinematics` | `KinematicsConfig<const LUT_N: usize>` | Portable owner of every persisted field; `Copy`, no heap, used directly by `DcRunnerState`. |
| `barefoc-stm32::stm32h5::flash_storage` | `KinematicsFlashConfig` | Wraps `KinematicsConfig<MAX_FLASH_LUT_POINTS>` (`Deref`/`DerefMut`), provides `from_config`/`to_config`, and encodes the fixed 288-byte record (`to_bytes`/`from_bytes`). |

The core model holds `coupling_mask`, `sensor_map`, `transmission_type`, `outer_downsample`, `gear_ratio`, `backlash_delta`, `omega_thresh`, `torsional_stiffness`, `joint_offset_alpha`/`beta`, `diff_matrix`, `linkage_lengths`, `lut_mot_min`/`max`, `lut_points`, `lut_table`, `outer_pid_alpha`/`beta`, and the 2-DOF boundary record (`boundary_enabled`, `homing_mode`, `boundary_center`, `boundary_margin`, `boundary_r_max`, `m_zero`, `corner_phi`, `corner_stop`). The STM32 wrapper adds nothing but serialization: field names are identical because the wrapper derefs to the core type, and the byte offsets, `FLASH_SCHEMA_VERSION = 4`, and CRC framing are unchanged by the ownership split, so records written by earlier firmware still decode.

---

## `barefoc.cfg` Persistence Defaults

Initial factory values stored on first blank-flash boot are configured under `[defaults]` in `barefoc.cfg`:

```ini
[defaults]
node_id: 1
pole_pairs: 7
voltage_limit: 12.0
current_limit: 2.0
velocity_limit: 50.0
pid_velocity_p: 0.5
pid_velocity_i: 1.0
```
