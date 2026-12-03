<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Christmas 2026 cozonac lineup: nucă, mac, ciocolată cu merișoare and
     * Kinder Bueno cu cereale, plus a pack of all four. The raspberry cozonac
     * and the 3-pack are retired.
     *
     * The /editie-speciala checkout prices its cart by these slugs, so the new
     * rows have to exist wherever the seasonal products already do. A database
     * without them (a fresh install, the test database) gets the lineup from
     * ProductSeeder instead.
     */
    private const RETIRED = ['cozonac-zmeura-alba-2025', 'cozonac-bundle-3x-2025'];

    public function up(): void
    {
        if (! DB::table('products')->where('slug', 'cozonac-nuca-ciocolata-2025')->exists()) {
            return;
        }

        $now = now();

        foreach (self::lineup() as $row) {
            $exists = DB::table('products')->where('slug', $row['slug'])->exists();

            DB::table('products')->updateOrInsert(
                ['slug' => $row['slug']],
                [
                    ...$row,
                    'category' => 'Ediție limitată',
                    'is_active' => true,
                    'is_limited_edition' => true,
                    'updated_at' => $now,
                    ...($exists ? [] : ['created_at' => $now]),
                ],
            );
        }

        DB::table('products')
            ->whereIn('slug', self::RETIRED)
            ->update(['is_active' => false, 'updated_at' => $now]);
    }

    public function down(): void
    {
        DB::table('products')
            ->whereIn('slug', ['cozonac-mac-2026', 'cozonac-kinder-bueno-2026', 'cozonac-bundle-4x-2026'])
            ->update(['is_active' => false, 'updated_at' => now()]);

        DB::table('products')
            ->whereIn('slug', self::RETIRED)
            ->update(['is_active' => true, 'updated_at' => now()]);
    }

    private static function lineup(): array
    {
        return [
            [
                'slug' => 'cozonac-nuca-ciocolata-2025',
                'name' => 'Cozonac Artizanal Nucă Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — nucă, învelit în ciocolată.',
                'gramaj' => '750 g',
                'image' => '/img/cozonac-nuca.webp',
                'price' => 3990,
                'sort_order' => 1,
            ],
            [
                'slug' => 'cozonac-mac-2026',
                'name' => 'Cozonac Artizanal cu Mac Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — mac, învelit în ciocolată.',
                'gramaj' => '750 g',
                'image' => '/img/cozonac-mac.webp',
                'price' => 3990,
                'sort_order' => 2,
            ],
            [
                'slug' => 'cozonac-ciocolata-merisoare-2025',
                'name' => 'Cozonac Artizanal Ciocolată cu Merișoare Învelit în Ciocolată Duo',
                'description' => 'Cozonac artizanal 750 g — ciocolată cu merișoare, învelit în ciocolată duo.',
                'gramaj' => '750 g',
                'image' => '/img/cozonac-merisoare.webp',
                'price' => 3990,
                'sort_order' => 3,
            ],
            [
                'slug' => 'cozonac-kinder-bueno-2026',
                'name' => 'Cozonac Artizanal Kinder Bueno cu Cereale Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — cremă Kinder Bueno cu cereale, învelit în ciocolată.',
                'gramaj' => '750 g',
                'image' => '/img/cozonac-bueno.webp',
                'price' => 3990,
                'sort_order' => 4,
            ],
            [
                'slug' => 'cozonac-bundle-4x-2026',
                'name' => 'Pachet Cozonaci: 4 Bucăți (unul din fiecare)',
                'description' => 'Pachet cu 4 cozonaci artizanali (750 g fiecare): nucă, mac, ciocolată cu merișoare și Kinder Bueno cu cereale.',
                'gramaj' => '4 × 750 g',
                'image' => '/img/cozonaci-craciun.webp',
                'price' => 13990,
                'sort_order' => 0,
            ],
        ];
    }
};
