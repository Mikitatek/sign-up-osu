<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The shop is stopped from the moment this runs, for the holidays of 2026.
     * Only where there already are orders: a fresh install or the test
     * database starts open.
     */
    private const HOLIDAY_REASON = 'De sărbători nu facem livrări, pentru că suntem la preparat de cozonaci. Revenim cu livrările de pe 4 ianuarie.';

    public function up(): void
    {
        Schema::create('order_pauses', function (Blueprint $table) {
            $table->id();
            $table->string('reason', 500)->nullable(); // shown to customers
            $table->foreignId('paused_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('ended_at')->nullable()->index(); // null: orders are stopped now
            $table->timestamps();
        });

        if (DB::table('orders')->exists()) {
            DB::table('order_pauses')->insert([
                'reason' => self::HOLIDAY_REASON,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('order_pauses');
    }
};
