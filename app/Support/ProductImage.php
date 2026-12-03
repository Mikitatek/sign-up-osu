<?php

namespace App\Support;

/**
 * Product photos come from Stripe, Wolt and dashboard uploads in every shape:
 * square studio shots, wide 16:9 frames with a small product in the middle,
 * transparent cut-outs, studio shots on light grey. The shop shows them all
 * in the same square tile, so each one is reframed the same way: a light grey
 * backdrop is brought up to white, the white (or transparent) margin is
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

        self::whitenBackdrop($flat, $w, $h);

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
     * A studio shot on a plain light grey backdrop gets its levels stretched
     * so the backdrop turns white: each channel is scaled by 255 / backdrop.
     * (The white point sits a little under the backdrop, for its vignette.)
     * The product brightens by the same few percent and keeps its shadow.
     * Photos already on white, or on a busy or dark background, are left as
     * they are.
     */
    private static function whitenBackdrop(\GdImage $img, int $w, int $h): void
    {
        $border = [];
        $step = max(1, intdiv($w + $h, 400));
        for ($x = 0; $x < $w; $x += $step) {
            $border[] = imagecolorat($img, $x, 0);
            $border[] = imagecolorat($img, $x, $h - 1);
        }
        for ($y = 0; $y < $h; $y += $step) {
            $border[] = imagecolorat($img, 0, $y);
            $border[] = imagecolorat($img, $w - 1, $y);
        }

        $bg = [];
        foreach ([16, 8, 0] as $i => $shift) {
            $values = array_map(fn ($c) => ($c >> $shift) & 0xFF, $border);
            sort($values);
            $bg[$i] = $values[intdiv(count($values), 2)];
        }

        if (min($bg) < 200 || min($bg) >= 250) {
            return;
        }

        $close = 0;
        foreach ($border as $c) {
            if (abs((($c >> 16) & 0xFF) - $bg[0]) <= 12
                && abs((($c >> 8) & 0xFF) - $bg[1]) <= 12
                && abs(($c & 0xFF) - $bg[2]) <= 12) {
                $close++;
            }
        }
        if ($close < 0.8 * count($border)) {
            return;
        }

        $lut = [];
        foreach ($bg as $i => $level) {
            for ($v = 0; $v < 256; $v++) {
                // a little under the backdrop, so its darker corners go white too
                $lut[$i][$v] = min(255, (int) round($v * 255 / ($level - 8)));
            }
        }

        for ($y = 0; $y < $h; $y++) {
            for ($x = 0; $x < $w; $x++) {
                $c = imagecolorat($img, $x, $y);
                imagesetpixel($img, $x, $y,
                    ($lut[0][($c >> 16) & 0xFF] << 16)
                    | ($lut[1][($c >> 8) & 0xFF] << 8)
                    | $lut[2][$c & 0xFF]);
            }
        }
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
