<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Batas akhir task = due_date + (due_window_days - 1). Sebelumnya + due_window_days,
 * sehingga jendela 1 hari berbatas H+1. Perbaiki task jadwal yang belum dikerjakan.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            UPDATE tasks
            SET end_date = tasks.due_date + (GREATEST(1, COALESCE(schedules.due_window_days, 1)) - 1) * INTERVAL '1 day'
            FROM schedules
            WHERE schedules.id = tasks.schedule_id
              AND tasks.status IN ('UPCOMING', 'DUE', 'OVERDUE')
        ");
    }

    public function down(): void
    {
        // Data fix satu arah.
    }
};
