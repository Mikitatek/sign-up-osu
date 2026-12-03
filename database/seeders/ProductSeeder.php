<?php

namespace Database\Seeders;

use App\Models\Product;
use Illuminate\Database\Seeder;

class ProductSeeder extends Seeder
{
    /**
     * Prod-safe: upserts by slug, never deletes. The cozonac seasonal products
     * use the slugs the EditieLimitata page orders by; they stay inactive
     * until the campaign returns.
     */
    public function run(): void
    {
        $rows = [
            [
                'slug' => 'cozonac-nuca-ciocolata-2025',
                'name' => 'Cozonac Artizanal Nucă Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — nucă, învelit în ciocolată.',
                'image' => '/img/cozonac-nuca.webp',
                'price' => 3990,
            ],
            [
                'slug' => 'cozonac-mac-2026',
                'name' => 'Cozonac Artizanal cu Mac Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — mac, învelit în ciocolată.',
                'image' => '/img/cozonac-mac.webp',
                'price' => 3990,
            ],
            [
                'slug' => 'cozonac-ciocolata-merisoare-2025',
                'name' => 'Cozonac Artizanal Ciocolată cu Merișoare Învelit în Ciocolată Duo',
                'description' => 'Cozonac artizanal 750 g — ciocolată cu merișoare, învelit în ciocolată duo.',
                'image' => '/img/cozonac-merisoare.webp',
                'price' => 3990,
            ],
            [
                'slug' => 'cozonac-kinder-bueno-2026',
                'name' => 'Cozonac Artizanal Kinder Bueno cu Cereale Învelit în Ciocolată',
                'description' => 'Cozonac artizanal 750 g — cremă Kinder Bueno cu cereale, învelit în ciocolată.',
                'image' => '/img/cozonac-bueno.webp',
                'price' => 3990,
            ],
            [
                'slug' => 'cozonac-bundle-4x-2026',
                'name' => 'Pachet Cozonaci: 4 Bucăți (unul din fiecare)',
                'description' => 'Pachet cu 4 cozonaci artizanali (750 g fiecare): nucă, mac, ciocolată cu merișoare și Kinder Bueno cu cereale.',
                'image' => '/img/cozonaci-craciun.webp',
                'price' => 13990,
            ],
        ];

        foreach ($rows as $row) {
            Product::updateOrCreate(['slug' => $row['slug']], [
                ...$row,
                'gramaj' => str_starts_with($row['slug'], 'cozonac-bundle') ? '4 × 750 g' : '750 g',
                'category' => 'Ediție limitată',
                'is_limited_edition' => true,
                'is_active' => false,
            ]);
        }
    }
}
