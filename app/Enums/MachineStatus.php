<?php

namespace App\Enums;

/**
 * Kondisi operasional mesin. Dipilih manual oleh user (setelah scan QR, saat kirim form
 * inspeksi, dan di setiap perpindahan tahap breakdown). Tahap perbaikan seperti
 * "tunggu sparepart" adalah status tiket breakdown, bukan status mesin.
 */
enum MachineStatus: string
{
    case RUNNING = 'RUNNING';
    case OVERHAUL = 'OVERHAUL';
    case STANDBY = 'STANDBY';
    case RUSAK = 'RUSAK';

    public function label(): string
    {
        return match ($this) {
            self::RUNNING => 'Running',
            self::OVERHAUL => 'Overhaul',
            self::STANDBY => 'Standby',
            self::RUSAK => 'Rusak',
        };
    }

    /** Mesin dengan status ini tidak dibuatkan task inspeksi terjadwal. */
    public function skipsSchedule(): bool
    {
        return $this === self::OVERHAUL || $this === self::RUSAK;
    }

    /** @return array<int, string> */
    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
