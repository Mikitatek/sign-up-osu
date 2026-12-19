<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** The holiday pause of 2026, in force when this runs, is about deliveries only. */
    public function up(): void
    {
        Schema::table('order_pauses', function (Blueprint $table) {
            $table->boolean('allows_pickup')->default(false)->after('reason');
        });

        DB::table('order_pauses')->whereNull('ended_at')->update(['allows_pickup' => true]);
    }

    public function down(): void
    {
        Schema::table('order_pauses', function (Blueprint $table) {
            $table->dropColumn('allows_pickup');
        });
    }
};
