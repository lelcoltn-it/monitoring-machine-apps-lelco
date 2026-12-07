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
 * PIC mesin injection per shift + jadwal L1 Injection Molding,
 * sumber: "Daftar Mesin, Nomor Aset, dan PIC (1).xlsx".
 *
 * PIC 35 mesin ini disamakan persis dengan Excel (PIC lain di mesin tsb dihapus).
 * Aman dijalankan ulang. Kalau ada user/mesin/form yang tidak ketemu,
 * seeder berhenti tanpa mengubah apa pun.
 *
 *   php artisan db:seed --class=MachinePicAndL1ScheduleSeeder --force
 */
class MachinePicAndL1ScheduleSeeder extends Seeder
{
    private const L1_FORM_CODE = 'FRM6B05612882C7A';
    private const L1_FORM_TITLE = 'L1 Injection Molding';

    /** Supervisor shift 1, sama untuk semua mesin. */
    private const SUPERVISOR_SHIFT_1 = 'Budi Santoso';

    /** PIC alternatif (semua shift), sama untuk semua mesin: [nama, jabatan]. */
    private const ALTERNATES = [['Siti Nuryati', 'Leader'], ['Roni', 'SPV']];

    /** [lokasi, nomor aset, PIC TPM shift 1, PIC TPM shift 2] */
    private const ROWS = [
        ['MC-01', 'FMCINJ00051', 'Eko Wahyudiono', 'Aceng'],
        ['MC-02', 'FMCINJ00052', 'Eko Wahyudiono', 'Aceng'],
        ['MC-03', 'FMCINJ00059', 'Eko Wahyudiono', 'Aceng'],
        ['MC-04', 'FMCINJ00053', 'Eko Wahyudiono', 'Aceng'],
        ['MC-05', 'FMCINJ00054', 'Eko Wahyudiono', 'Aceng'],
        ['MC-06', 'FMCINJ00055', 'Dwi Hanjani', 'Rahmatia'],
        ['MC-07', 'FMCINJ00024', 'Dwi Hanjani', 'Rahmatia'],
        ['MC-08', 'FMCINJ00023', 'Dwi Hanjani', 'Rahmatia'],
        ['MC-09', 'FMCINJ00025', 'Dwi Hanjani', 'Rahmatia'],
        ['MC-10', 'FMCINJ00026', 'Dwi Hanjani', 'Rahmatia'],
        ['MC-11', 'FMCINJ00027', 'Enjang', 'Kadafi'],
        ['MC-12', 'FMCINJ00002', 'Enjang', 'Kadafi'],
        ['MC-13', 'FMCINJ00004', 'Enjang', 'Kadafi'],
        ['MC-14', 'FMCINJ00008', 'Enjang', 'Kadafi'],
        ['MC-15', 'FMCINJ00009', 'Enjang', 'Kadafi'],
        ['MC-16', 'FMCINJ00010', 'Andi Suhandi', 'Karyoto'],
        ['MC-17', 'FMCINJ00028', 'Andi Suhandi', 'Karyoto'],
        ['MC-18', 'FMCINJ00029', 'Andi Suhandi', 'Karyoto'],
        ['MC-19', 'FMCINJ00045', 'Andi Suhandi', 'Karyoto'],
        ['MC-20', 'FMCINJ00046', 'Andi Suhandi', 'Karyoto'],
        ['MC-21', 'FMCINJ00005', 'Soleh', 'Juat Rifa'],
        ['MC-22', 'FMCINJ00018', 'Soleh', 'Juat Rifa'],
        ['MC-23', 'FMCINJ00060', 'Soleh', 'Juat Rifa'],
        ['MC-24', 'FMCINJ00011', 'Soleh', 'Juat Rifa'],
        ['MC-25', 'FMCINJ00012', 'Soleh', 'Juat Rifa'],
        ['MC-26', 'FMCINJ00013', 'Miftahudin', 'Sahid'],
        ['MC-27', 'FMCINJ00050', 'Miftahudin', 'Sahid'],
        ['MC-28', 'FMCINJ00061', 'Miftahudin', 'Sahid'],
        ['MC-29', 'FMCINJ00019', 'Miftahudin', 'Sahid'],
        ['MC-30', 'FMCINJ00047', 'Miftahudin', 'Sahid'],
        ['MC-31', 'FMCINJ00048', 'Rohadi', 'Aris Munandar'],
        ['MC-32', 'FMCINJ00001', 'Rohadi', 'Aris Munandar'],
        ['MC-33', 'FMCINJ00014', 'Rohadi', 'Aris Munandar'],
        ['MC-34', 'FMCINJ00015', 'Rohadi', 'Aris Munandar'],
        ['MC-35', 'FMCINJ00056', 'Rohadi', 'Aris Munandar'],
    ];

    public function run(): void
    {
        // 1. Validasi semua referensi dulu, sebelum menulis apa pun.
        $names = array_unique(array_merge(
            array_column(self::ROWS, 2),
            array_column(self::ROWS, 3),
            [self::SUPERVISOR_SHIFT_1],
            array_column(self::ALTERNATES, 0),
        ));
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

            foreach (self::ROWS as [$location, $code, $shift1, $shift2]) {
                $machineId = (int) $machineIds[$code];

                // [user_id => [shift, position]]; urutan = prioritas kalau nama dobel.
                $pics = [];
                $pics[$userIds[$shift1]] = [1, null];
                $pics[$userIds[self::SUPERVISOR_SHIFT_1]] ??= [1, 'Supervisor'];
                $pics[$userIds[$shift2]] ??= [2, null];
                foreach (self::ALTERNATES as [$name, $position]) {
                    $pics[$userIds[$name]] ??= [null, $position];
                }

                // Rincian per shift dibaca dari machine_pics; kolom teks ini hanya cadangan.
                Machine::whereKey($machineId)->update([
                    'location'       => $location,
                    'pic_department' => "{$shift1}, {$shift2}",
                ]);

                // Ganti total: PIC yang tidak ada di Excel dihapus dari mesin ini.
                DB::table('machine_pics')
                    ->where('machine_id', $machineId)
                    ->whereNotIn('user_id', array_keys($pics))
                    ->delete();

                foreach ($pics as $userId => [$shift, $position]) {
                    DB::table('machine_pics')->updateOrInsert(
                        ['machine_id' => $machineId, 'user_id' => $userId],
                        ['shift' => $shift, 'position' => $position, 'created_at' => now()],
                    );
                }

                $schedule->scheduleMachines()->updateOrCreate(
                    ['machine_id' => $machineId],
                    ['assigned_user_ids' => array_keys($pics)],
                );
            }
        });

        Artisan::call('tasks:generate');

        $this->command?->info('PIC per shift dipasang untuk ' . count(self::ROWS) . ' mesin dan jadwal L1 Injection Molding (Senin–Jumat) disimpan.');
    }
}
