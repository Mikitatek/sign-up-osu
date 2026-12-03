<?php

namespace App\Support;

/**
 * Product photos come from Stripe, Wolt and dashboard uploads in every shape:
 * square studio shots, wide 16:9 frames with a small product in the middle,
 * transparent cut-outs. The shop shows them all in the same square tile, so
 * each one is reframed the same way: the white (or transparent) margin is
 * trimmed, and the product is centred on a white square with its longer side
 * filling a fixed share of it. Every product then looks the same size.
 */
final class ProductImage
{
    public const SIZE = 800;

    /** share of the square the product's longer side fills */
    public const FILL = 0.8;

    /** a channel above this counts as background white */
    private const WHITE = 236;

    /**
     * @return string|null the reframed image as WebP bytes, or null when the
     *                     bytes are not an image GD can read
     */
    public static function normalize(string $bytes): ?string
    {
        $src = @imagecreatefromstring($bytes);
        if ($src === false) {
            return null;
        }
        if (! imageistruecolor($src)) {
            imagepalettetotruecolor($src);
        }

        $w = imagesx($src);
        $h = imagesy($src);

        // transparency becomes white, like the rest of the catalogue
        $flat = imagecreatetruecolor($w, $h);
        imagefill($flat, 0, 0, imagecolorallocate($flat, 255, 255, 255));
        imagealphablending($flat, true);
        imagecopy($flat, $src, 0, 0, 0, 0, $w, $h);
        imagedestroy($src);

        [$x0, $y0, $x1, $y1] = self::subjectBox($flat, $w, $h) ?? [0, 0, $w - 1, $h - 1];
        $sw = $x1 - $x0 + 1;
        $sh = $y1 - $y0 + 1;

        $scale = (self::SIZE * self::FILL) / max($sw, $sh);
        $dw = max(1, (int) round($sw * $scale));
        $dh = max(1, (int) round($sh * $scale));

        $out = imagecreatetruecolor(self::SIZE, self::SIZE);
        imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
        imagecopyresampled(
            $out, $flat,
            intdiv(self::SIZE - $dw, 2), intdiv(self::SIZE - $dh, 2),
            $x0, $y0, $dw, $dh, $sw, $sh,
        );
        imagedestroy($flat);

        ob_start();
        imagewebp($out, null, 85);
        imagedestroy($out);

        return ob_get_clean() ?: null;
    }

    /**
     * Bounding box of everything that is not background white. A row or
     * column needs a few such pixels, so stray JPEG noise doesn't count.
     *
     * @return array{0:int,1:int,2:int,3:int}|null
     */
    private static function subjectBox(\GdImage $img, int $w, int $h): ?array
    {
        $rowHits = array_fill(0, $h, 0);
        $colHits = array_fill(0, $w, 0);

        for ($y = 0; $y < $h; $y++) {
            for ($x = 0; $x < $w; $x++) {
                $rgb = imagecolorat($img, $x, $y);
                if ((($rgb >> 16) & 0xFF) < self::WHITE
                    || (($rgb >> 8) & 0xFF) < self::WHITE
                    || ($rgb & 0xFF) < self::WHITE) {
                    $rowHits[$y]++;
                    $colHits[$x]++;
                }
            }
        }

        $first = fn (array $hits) => array_key_first(array_filter($hits, fn ($n) => $n >= 3));
        $last = fn (array $hits) => array_key_last(array_filter($hits, fn ($n) => $n >= 3));

        $y0 = $first($rowHits);
        $x0 = $first($colHits);
        if ($y0 === null || $x0 === null) {
            return null;
        }

        return [$x0, $y0, $last($colHits), $last($rowHits)];
    }
}
