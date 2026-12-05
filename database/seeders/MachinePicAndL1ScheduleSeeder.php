<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\Form;
use App\Models\Machine;
use App\Models\Schedule;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * PIC mesin injection + jadwal L1 Injection Molding,
 * sumber: "Daftar Mesin, Nomor Aset, dan PIC.xlsx".
 *
 * Aman dijalankan ulang (idempotent) dan tidak menghapus PIC/mesin jadwal lain.
 * Kalau ada user/mesin/form yang tidak ketemu, seeder berhenti tanpa mengubah apa pun.
 *
 *   php artisan db:seed --class=MachinePicAndL1ScheduleSeeder --force
 */
class MachinePicAndL1ScheduleSeeder extends Seeder
{
    private const L1_FORM_CODE = 'FRM6B05612882C7A';
    private const L1_FORM_TITLE = 'L1 Injection Molding';

    /** PIC alternatif, dipasang di semua mesin. */
    private const ALTERNATES = ['Siti Nuryati', 'Roni'];

    /** [lokasi, nomor aset, PIC TPM] */
    private const ROWS = [
        ['MC-01', 'FMCINJ00051', 'Aceng'],
        ['MC-02', 'FMCINJ00052', 'Aceng'],
        ['MC-03', 'FMCINJ00059', 'Aceng'],
        ['MC-04', 'FMCINJ00053', 'Aceng'],
        ['MC-05', 'FMCINJ00054', 'Aceng'],
        ['MC-06', 'FMCINJ00055', 'Rahmatia'],
        ['MC-07', 'FMCINJ00024', 'Rahmatia'],
        ['MC-08', 'FMCINJ00023', 'Rahmatia'],
        ['MC-09', 'FMCINJ00025', 'Rahmatia'],
        ['MC-10', 'FMCINJ00026', 'Rahmatia'],
        ['MC-11', 'FMCINJ00027', 'Kadafi'],
        ['MC-12', 'FMCINJ00002', 'Kadafi'],
        ['MC-13', 'FMCINJ00004', 'Kadafi'],
        ['MC-14', 'FMCINJ00008', 'Kadafi'],
        ['MC-15', 'FMCINJ00009', 'Kadafi'],
        ['MC-16', 'FMCINJ00010', 'Karyoto'],
        ['MC-17', 'FMCINJ00028', 'Karyoto'],
        ['MC-18', 'FMCINJ00029', 'Karyoto'],
        ['MC-19', 'FMCINJ00045', 'Karyoto'],
        ['MC-20', 'FMCINJ00046', 'Karyoto'],
        ['MC-21', 'FMCINJ00005', 'Juat Rifa'],
        ['MC-22', 'FMCINJ00018', 'Juat Rifa'],
        ['MC-23', 'FMCINJ00060', 'Juat Rifa'],
        ['MC-24', 'FMCINJ00011', 'Juat Rifa'],
        ['MC-25', 'FMCINJ00012', 'Juat Rifa'],
        ['MC-26', 'FMCINJ00013', 'Sahid'],
        ['MC-27', 'FMCINJ00050', 'Sahid'],
        ['MC-28', 'FMCINJ00061', 'Sahid'],
        ['MC-29', 'FMCINJ00019', 'Sahid'],
        ['MC-30', 'FMCINJ00047', 'Sahid'],
        ['MC-31', 'FMCINJ00048', 'Aris Munandar'],
        ['MC-32', 'FMCINJ00001', 'Aris Munandar'],
        ['MC-33', 'FMCINJ00014', 'Aris Munandar'],
        ['MC-34', 'FMCINJ00015', 'Aris Munandar'],
        ['MC-35', 'FMCINJ00056', 'Aris Munandar'],
    ];

    public function run(): void
    {
        // 1. Validasi semua referensi dulu, sebelum menulis apa pun.
        $names = array_unique(array_merge(array_column(self::ROWS, 2), self::ALTERNATES));
        $userIds = [];
        $missing = [];
        foreach ($names as $name) {
            $ids = User::whereRaw('LOWER(TRIM(full_name)) = ?', [strtolower(trim($name))])->pluck('id');
            if ($ids->count() !== 1) {
                $missing[] = $name . ($ids->isEmpty() ? ' (tidak ada)' : ' (lebih dari satu user)');
                continue;
            }
            $userIds[$name] = (int) $ids->first();
        }

        $codes = array_column(self::ROWS, 1);
        $machineIds = Machine::whereIn('machine_code', $codes)->pluck('id', 'machine_code');
        foreach (array_diff($codes, $machineIds->keys()->all()) as $code) {
            $missing[] = "mesin {$code}";
        }

        $form = Form::where('form_code', self::L1_FORM_CODE)->first()
            ?? Form::where('form_title', self::L1_FORM_TITLE)->first();
        if (! $form) {
            $missing[] = 'form "' . self::L1_FORM_TITLE . '"';
        }

        if ($missing) {
            throw new RuntimeException("Seeder dibatalkan, tidak ada data diubah. Tidak ketemu:\n- " . implode("\n- ", $missing));
        }

        // 2. Tulis PIC + jadwal dalam satu transaksi.
        DB::transaction(function () use ($userIds, $machineIds, $form) {
            $schedule = Schedule::firstOrNew(['form_id' => $form->id]);
            if (! $schedule->exists) {
                $schedule->schedule_code = 'SCH-' . strtoupper(uniqid());
                $schedule->is_active = true;
            }
            $schedule->fill([
                'frequency_type'  => 'DAILY',
                'selected_days'   => [],
                'selected_dates'  => [],
                'working_days'    => [1, 2, 3, 4, 5], // Senin–Jumat
                'skip_holidays'   => true,
                'due_window_days' => 1,
            ])->save();

            foreach (self::ROWS as [$location, $code, $pic]) {
                $machineId = (int) $machineIds[$code];
                $picIds = array_values(array_unique(array_merge(
                    [$userIds[$pic]],
                    array_map(fn ($n) => $userIds[$n], self::ALTERNATES),
                )));

                Machine::whereKey($machineId)->update([
                    'location'       => $location,
                    'pic_department' => implode(', ', array_merge([$pic], self::ALTERNATES)),
                ]);

                foreach ($picIds as $userId) {
                    DB::table('machine_pics')->insertOrIgnore([
                        'machine_id' => $machineId,
                        'user_id'    => $userId,
                        'created_at' => now(),
                    ]);
                }

                $schedule->scheduleMachines()->updateOrCreate(
                    ['machine_id' => $machineId],
                    ['assigned_user_ids' => $picIds],
                );
            }
        });

        Artisan::call('tasks:generate');

        $this->command?->info('PIC dipasang untuk ' . count(self::ROWS) . ' mesin dan jadwal L1 Injection Molding (Senin–Jumat) disimpan.');
    }
}
