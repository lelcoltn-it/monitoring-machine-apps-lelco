<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Pembagian shift PIC mesin (hanya label, tidak mengubah siapa yang boleh mengerjakan task).
     * shift    : 1 / 2, null = PIC alternatif (semua shift).
     * position : keterangan jabatan, mis. Supervisor / Leader / SPV.
     */
    public function up(): void
    {
        Schema::table('machine_pics', function (Blueprint $table) {
            $table->unsignedTinyInteger('shift')->nullable()->after('user_id');
            $table->string('position', 50)->nullable()->after('shift');
        });
    }

    public function down(): void
    {
        Schema::table('machine_pics', function (Blueprint $table) {
            $table->dropColumn(['shift', 'position']);
        });
    }
};
