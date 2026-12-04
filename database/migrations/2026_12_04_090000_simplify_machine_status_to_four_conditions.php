<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Status mesin disederhanakan jadi 4: RUNNING, OVERHAUL, STANDBY, RUSAK.
 * Tahap breakdown (under repair, tunggu sparepart/vendor, verifikasi) tetap ada di status tiket.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('machines')
            ->whereIn('machine_status', ['DOWN', 'UNDER_REPAIR', 'WAITING_SPAREPART', 'WAITING_VENDOR', 'WAITING_VERIFICATION'])
            ->update(['machine_status' => 'RUSAK']);

        DB::table('machines')
            ->where('machine_status', 'INACTIVE')
            ->update(['machine_status' => 'STANDBY']);

        // Nilai lain yang tidak dikenal (atau kosong) dianggap RUNNING.
        DB::table('machines')
            ->where(function ($q) {
                $q->whereNull('machine_status')
                    ->orWhereNotIn('machine_status', ['RUNNING', 'OVERHAUL', 'STANDBY', 'RUSAK']);
            })
            ->update(['machine_status' => 'RUNNING']);

        Schema::table('machines', function (Blueprint $table) {
            $table->string('machine_status', 50)->default('RUNNING')->change();
        });
    }

    public function down(): void
    {
        DB::table('machines')->where('machine_status', 'RUSAK')->update(['machine_status' => 'DOWN']);
        DB::table('machines')->where('machine_status', 'OVERHAUL')->update(['machine_status' => 'UNDER_REPAIR']);
        DB::table('machines')->where('machine_status', 'STANDBY')->update(['machine_status' => 'INACTIVE']);

        Schema::table('machines', function (Blueprint $table) {
            $table->string('machine_status', 50)->default('INACTIVE')->change();
        });
    }
};
