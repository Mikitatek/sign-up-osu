<?php

namespace App\Console\Commands;

use App\Models\Product;
use App\Support\ProductImage;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class NormalizeProductImages extends Command
{
    protected $signature = 'products:normalize-images
        {--dry-run : List what would change without writing anything}';

    protected $description = 'Reframe every product photo to the shop\'s square format, so all products show at the same size';

    /** reframed files start with this, so a second run leaves them alone */
    public const PREFIX = 'uploads/products/n-';

    public function handle(): int
    {
        $dry = (bool) $this->option('dry-run');
        $done = 0;

        foreach (Product::whereNotNull('image')->where('image', '!=', '')->orderBy('id')->get() as $product) {
            if (Str::startsWith($product->image, '/'.self::PREFIX)) {
                continue;
            }

            $bytes = $this->read($product->image);
            $normalized = $bytes === null ? null : ProductImage::normalize($bytes);
            if ($normalized === null) {
                $this->warn("  sărit {$product->name}: imaginea nu a putut fi citită ({$product->image})");

                continue;
            }

            $path = '/'.self::PREFIX.$product->slug.'-'.substr(sha1($normalized), 0, 8).'.webp';
            $this->line("  {$product->name}: {$product->image} → {$path}");
            $done++;

            if (! $dry) {
                $abs = public_path(ltrim($path, '/'));
                if (! is_dir(dirname($abs))) {
                    mkdir(dirname($abs), 0755, true);
                }
                file_put_contents($abs, $normalized);
                $product->update(['image' => $path]);
            }
        }

        $this->info(($dry ? 'Ar fi reîncadrate: ' : 'Reîncadrate: ').$done.' imagini.');

        return self::SUCCESS;
    }

    private function read(string $image): ?string
    {
        if (Str::startsWith($image, ['http://', 'https://'])) {
            try {
                $res = Http::timeout(20)->get($image);

                return $res->successful() ? $res->body() : null;
            } catch (\Throwable) {
                return null;
            }
        }

        $abs = public_path(ltrim($image, '/'));

        return is_file($abs) ? file_get_contents($abs) : null;
    }
}
