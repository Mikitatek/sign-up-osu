<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Cozonac orders are baked for a given day and go out on their own days,
     * so the staff keep them on a board of their own. The checkout already
     * refuses carts that mix cozonaci with anything else, which makes an
     * order with one cozonac in it a cozonac order.
     *
     * Orders placed before this column existed are marked from their items:
     * by the product they point at, or by name for a product since removed.
     */
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->boolean('is_cozonac')->default(false)->after('status')->index();
        });

        $cozonacProductIds = DB::table('products')
            ->where('category', 'Ediție limitată')
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();

        DB::table('orders')->select(['id', 'items'])->orderBy('id')->chunkById(200, function ($orders) use ($cozonacProductIds) {
            $ids = $orders
                ->filter(function ($order) use ($cozonacProductIds) {
                    foreach (json_decode($order->items, true) ?: [] as $item) {
                        $byProduct = isset($item['product_id']) && in_array((int) $item['product_id'], $cozonacProductIds, true);
                        $byName = str_starts_with(mb_strtolower((string) ($item['name'] ?? '')), 'cozonac');
                        if ($byProduct || $byName) {
                            return true;
                        }
                    }

                    return false;
                })
                ->pluck('id');

            if ($ids->isNotEmpty()) {
                DB::table('orders')->whereIn('id', $ids)->update(['is_cozonac' => true]);
            }
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['is_cozonac']);
            $table->dropColumn('is_cozonac');
        });
    }
};
