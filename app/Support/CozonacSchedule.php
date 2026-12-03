<?php

namespace App\Support;

use Carbon\CarbonImmutable;

/**
 * When the Christmas cozonaci can be had. They are baked to order, so an
 * order is for at least two days ahead. Delivery is free and only on a few
 * days before Christmas and New Year; pickup at the shop is any day up to
 * the last one. Keep the days in step with resources/js/Components/Shop/cozonaci.js.
 */
final class CozonacSchedule
{
    public const TIMEZONE = 'Europe/Bucharest';

    /** day of December */
    public const DELIVERY_DAYS = [22, 23, 24, 29, 30];

    public const LAST_DAY = 30;

    public const LEAD_DAYS = 2;

    public const DELIVERY_DAYS_TEXT = '22, 23, 24 și 29, 30 decembrie';

    /**
     * Why the cozonaci can't be had on $date, or null when they can.
     */
    public static function problem(string $deliveryType, ?string $date): ?string
    {
        $today = CarbonImmutable::now(self::TIMEZONE)->startOfDay();
        $earliest = $today->addDays(self::LEAD_DAYS);
        $last = $today->setDate($today->year, 12, self::LAST_DAY);

        if ($earliest->greaterThan($last)) {
            return 'Comenzile de cozonaci s-au încheiat pentru anul acesta.';
        }

        $day = $date && preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)
            ? CarbonImmutable::createFromFormat('!Y-m-d', $date, self::TIMEZONE)
            : null;
        if (! $day || $day->lessThan($earliest) || $day->greaterThan($last)) {
            return $deliveryType === 'livrare'
                ? 'Alege o zi de livrare: '.self::DELIVERY_DAYS_TEXT.', cu cel puțin 2 zile înainte.'
                : 'Alege o zi de ridicare între '.$earliest->format('d.m').' și '.$last->format('d.m').'.';
        }

        if ($deliveryType === 'livrare'
            && ! ($day->month === 12 && in_array($day->day, self::DELIVERY_DAYS, true))) {
            return 'Livrăm cozonacii doar pe '.self::DELIVERY_DAYS_TEXT.'.';
        }

        return null;
    }
}
