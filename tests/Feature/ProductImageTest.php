<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use App\Support\ProductImage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ProductImageTest extends TestCase
{
    use RefreshDatabase;

    /** a white canvas with one red block, like a product shot with lots of margin */
    private function photo(int $w, int $h, array $block, bool $transparent = false, int $backdrop = 255): string
    {
        $img = imagecreatetruecolor($w, $h);
        if ($transparent) {
            imagesavealpha($img, true);
            imagefill($img, 0, 0, imagecolorallocatealpha($img, 0, 0, 0, 127));
        } else {
            imagefill($img, 0, 0, imagecolorallocate($img, $backdrop, $backdrop, $backdrop));
        }
        [$x, $y, $bw, $bh] = $block;
        imagefilledrectangle($img, $x, $y, $x + $bw - 1, $y + $bh - 1, imagecolorallocate($img, 200, 30, 30));

        ob_start();
        imagepng($img);

        return ob_get_clean();
    }

    /** @return array{0:int,1:int,2:int,3:int} bounding box of the red block */
    private function redBox(string $webp): array
    {
        $img = imagecreatefromstring($webp);
        $this->assertSame([ProductImage::SIZE, ProductImage::SIZE], [imagesx($img), imagesy($img)]);

        $xs = $ys = [];
        for ($y = 0; $y < ProductImage::SIZE; $y += 2) {
            for ($x = 0; $x < ProductImage::SIZE; $x += 2) {
                $rgb = imagecolorat($img, $x, $y);
                if ((($rgb >> 16) & 0xFF) > 150 && (($rgb >> 8) & 0xFF) < 90) {
                    $xs[] = $x;
                    $ys[] = $y;
                }
            }
        }

        return [min($xs), min($ys), max($xs), max($ys)];
    }

    public function test_a_product_on_a_light_grey_backdrop_is_framed_like_one_on_white(): void
    {
        $grey = ProductImage::normalize($this->photo(1200, 675, [100, 80, 150, 300], backdrop: 232));
        $white = ProductImage::normalize($this->photo(1200, 675, [100, 80, 150, 300]));

        $this->assertEqualsWithDelta($this->redBox($white), $this->redBox($grey), 4);
        $corner = imagecolorat(imagecreatefromstring($grey), 5, 5);
        $this->assertGreaterThanOrEqual(250, $corner & 0xFF);
    }

    public function test_a_small_product_in_a_wide_frame_is_centred_at_the_shared_size(): void
    {
        $out = ProductImage::normalize($this->photo(1200, 675, [100, 80, 150, 300]));

        [$x0, $y0, $x1, $y1] = $this->redBox($out);
        $target = ProductImage::SIZE * ProductImage::FILL;

        $this->assertEqualsWithDelta($target, $y1 - $y0, 6, 'the longer side fills the shared share');
        $this->assertEqualsWithDelta($target / 2, $x1 - $x0, 6, 'proportions are kept');
        $this->assertEqualsWithDelta(ProductImage::SIZE / 2, ($x0 + $x1) / 2, 6);
        $this->assertEqualsWithDelta(ProductImage::SIZE / 2, ($y0 + $y1) / 2, 6);
    }

    public function test_square_shots_and_cut_outs_end_up_the_same_size(): void
    {
        $square = $this->redBox(ProductImage::normalize($this->photo(400, 400, [20, 20, 360, 360])));
        $cutOut = $this->redBox(ProductImage::normalize($this->photo(900, 700, [300, 200, 200, 200], transparent: true)));

        $this->assertEqualsWithDelta($square[2] - $square[0], $cutOut[2] - $cutOut[0], 6);
    }

    public function test_bytes_that_are_not_an_image_are_refused(): void
    {
        $this->assertNull(ProductImage::normalize('not an image'));
    }

    public function test_the_command_reframes_local_images_once(): void
    {
        File::ensureDirectoryExists(public_path('uploads/products'));
        $src = 'uploads/products/test-src-'.uniqid().'.png';
        file_put_contents(public_path($src), $this->photo(1200, 675, [500, 200, 100, 100]));

        $product = Product::create([
            'name' => 'Kurtos Test', 'slug' => 'kurtos-test', 'price' => 2000, 'image' => '/'.$src,
        ]);

        $this->artisan('products:normalize-images')->assertSuccessful();

        $image = $product->refresh()->image;
        $this->assertStringStartsWith('/uploads/products/n-kurtos-test-', $image);
        $this->redBox(file_get_contents(public_path(ltrim($image, '/'))));

        $this->artisan('products:normalize-images')->assertSuccessful();
        $this->assertSame($image, $product->refresh()->image, 'a second run leaves it alone');

        File::delete([public_path($src), public_path(ltrim($image, '/'))]);
    }

    public function test_a_dashboard_upload_is_reframed(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $upload = UploadedFile::fake()->createWithContent('langos.png', $this->photo(1200, 675, [500, 200, 300, 150]));

        $this->actingAs($admin)->post(route('dashboard.products.store'), [
            'name' => 'Langos Test',
            'category' => 'Langos',
            'price_lei' => 14.5,
            'is_active' => true,
            'image' => $upload,
        ])->assertRedirect();

        $image = Product::sole()->image;
        $this->assertMatchesRegularExpression('#^/uploads/products/n-\w{32}\.webp$#', $image);
        $this->redBox(file_get_contents(public_path(ltrim($image, '/'))));
        File::delete(public_path(ltrim($image, '/')));
    }
}
