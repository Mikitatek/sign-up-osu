<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\Product;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class CozonacLineupTest extends TestCase
{
    use RefreshDatabase;

    private function runLineupMigration(): void
    {
        $migration = require database_path('migrations/2026_12_03_120000_update_cozonac_lineup_for_christmas_2026.php');
        $migration->up();
    }

    private function seasonalProduct(string $slug, bool $active = false): Product
    {
        return Product::create([
            'name' => $slug,
            'slug' => $slug,
            'category' => 'Ediție limitată',
            'price' => 3990,
            'is_active' => $active,
        ]);
    }

    public function test_the_christmas_lineup_replaces_the_raspberry_cozonac_and_the_3_pack(): void
    {
        foreach (['cozonac-nuca-ciocolata-2025', 'cozonac-ciocolata-merisoare-2025'] as $slug) {
            $this->seasonalProduct($slug);
        }
        $this->seasonalProduct('cozonac-zmeura-alba-2025', active: true);
        $this->seasonalProduct('cozonac-bundle-3x-2025', active: true);

        $this->runLineupMigration();
        $this->runLineupMigration(); // safe to run again

        $active = Product::where('is_active', true)->orderBy('sort_order')->pluck('price', 'slug')->all();
        $this->assertSame([
            'cozonac-bundle-4x-2026' => 11990,
            'cozonac-nuca-ciocolata-2025' => 3990,
            'cozonac-mac-2026' => 3990,
            'cozonac-ciocolata-merisoare-2025' => 3990,
            'cozonac-kinder-bueno-2026' => 3990,
        ], $active);
        $this->assertSame(7, Product::count());
        $this->assertTrue(Product::where('slug', 'cozonac-mac-2026')->value('is_limited_edition'));
    }

    public function test_a_database_without_the_seasonal_products_is_left_alone(): void
    {
        $this->runLineupMigration();

        $this->assertSame(0, Product::count());
    }

    public function test_the_4_pack_is_ordered_by_slug_at_its_own_price(): void
    {
        Mail::fake();
        config(['ordering.cozonaci_closed_year' => null]);
        Carbon::setTestNow(Carbon::create(2026, 12, 3, 12, 0, 0, 'Europe/Bucharest'));
        $this->seasonalProduct('cozonac-nuca-ciocolata-2025');
        $this->runLineupMigration();

        $this->postJson('/place-cash-order', [
            'items' => [
                ['product_id' => 'cozonac-bundle-4x-2026', 'option' => '-', 'quantity' => 1],
                ['product_id' => 'cozonac-kinder-bueno-2026', 'option' => '-', 'quantity' => 1],
            ],
            'context' => 'editie-limitata',
            'orderData' => [
                'name' => 'Ion Popescu',
                'phone' => '0712345678',
                'email' => 'ion@example.test',
                'deliveryType' => 'livrare',
                'street' => 'Str. Lungă 1',
                'city' => 'Brașov',
                'scheduledDate' => '2026-12-22',
                'scheduledTime' => 'La orice oră',
            ],
        ])->assertOk();

        $order = Order::sole();
        $this->assertSame(0, $order->transport_fee);
        $this->assertSame(11990 + 3990, $order->total);
    }
}
