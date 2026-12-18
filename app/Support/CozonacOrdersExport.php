<?php

namespace App\Support;

use App\Enums\OrderStatus;
use App\Models\Order;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/** The cozonac orders as an Excel file: one row per order, and pieces per day. */
final class CozonacOrdersExport
{
    /** heading => column width */
    private const COLUMNS = [
        'Comanda' => 17,
        'Plasată la' => 17,
        'Status' => 14,
        'Livrare / ridicare' => 17,
        'Pentru ziua' => 13,
        'Client' => 24,
        'Telefon' => 15,
        'Email' => 28,
        'Adresă' => 38,
        'Produse' => 62,
        'Bucăți' => 9,
        'Plata' => 22,
        'Reducere (%)' => 13,
        'Bacșiș (lei)' => 12,
        'Total (lei)' => 12,
        'Observații' => 36,
        'Motiv anulare' => 30,
    ];

    /** @param Collection<int, Order> $orders */
    public static function build(Collection $orders): Spreadsheet
    {
        $spreadsheet = new Spreadsheet;
        self::orders($spreadsheet->getActiveSheet()->setTitle('Comenzi'), $orders);
        self::piecesByDay(
            $spreadsheet->createSheet()->setTitle('Bucăți pe zile'),
            $orders->where('status', '!=', OrderStatus::Cancelled),
        );
        $spreadsheet->setActiveSheetIndex(0);

        return $spreadsheet;
    }

    private static function orders(Worksheet $sheet, Collection $orders): void
    {
        self::row($sheet, 1, array_keys(self::COLUMNS));

        $row = 2;
        foreach ($orders as $order) {
            self::row($sheet, $row++, [
                $order->number,
                self::moment($order->placed_at),
                $order->statusLabel(),
                $order->delivery_type === 'ridicare' ? 'Ridicare' : 'Livrare',
                self::day($order->scheduled_date),
                $order->contact_name,
                $order->contact_phone,
                $order->contact_email,
                $order->delivery_type === 'ridicare' ? '' : $order->addressLine(),
                collect($order->items)->map(fn ($item) => "{$item['quantity']} × ".self::itemName($item))->implode("\n"),
                (int) collect($order->items)->sum('quantity'),
                $order->paymentLabel(),
                $order->discount_percent ?: null,
                $order->tip ? $order->tip / 100 : null,
                $order->total / 100,
                $order->notes,
                $order->cancellation_reason,
            ]);
        }

        $last = max(2, $row - 1);
        foreach (array_values(self::COLUMNS) as $index => $width) {
            $sheet->getColumnDimensionByColumn($index + 1)->setWidth($width);
        }
        $sheet->getStyle("A2:Q{$last}")->getAlignment()->setVertical(Alignment::VERTICAL_TOP)->setWrapText(true);
        $sheet->getStyle("N2:O{$last}")->getNumberFormat()->setFormatCode('#,##0.00');
        $sheet->getStyle('A1:Q1')->getFont()->setBold(true);
        $sheet->setAutoFilter("A1:Q{$last}");
        $sheet->freezePane('B2');
    }

    private static function piecesByDay(Worksheet $sheet, Collection $orders): void
    {
        $pieces = [];
        foreach ($orders as $order) {
            foreach ($order->items as $item) {
                $name = self::itemName($item);
                $day = (string) $order->scheduled_date;
                $pieces[$name][$day] = ($pieces[$name][$day] ?? 0) + (int) $item['quantity'];
            }
        }
        ksort($pieces);
        $days = $orders->map(fn (Order $order) => (string) $order->scheduled_date)->unique()->sort()->values()->all();

        self::row($sheet, 1, ['Produs', ...array_map(self::day(...), $days), 'Total']);
        $row = 2;
        foreach ($pieces as $name => $byDay) {
            self::row($sheet, $row++, [
                $name,
                ...array_map(fn ($day) => $byDay[$day] ?? 0, $days),
                array_sum($byDay),
            ]);
        }
        $totals = array_map(fn ($day) => array_sum(array_column($pieces, $day)), $days);
        self::row($sheet, $row, ['TOTAL', ...$totals, array_sum($totals)]);

        $sheet->getColumnDimension('A')->setWidth(64);
        for ($column = 2; $column <= count($days) + 2; $column++) {
            $sheet->getColumnDimensionByColumn($column)->setWidth(13);
        }
        $sheet->getStyle('1:1')->getFont()->setBold(true);
        $sheet->getStyle("{$row}:{$row}")->getFont()->setBold(true);
        $sheet->freezePane('B2');
    }

    /** Text goes in as text, so a phone keeps its 0 and a name is never a formula. */
    private static function row(Worksheet $sheet, int $row, array $values): void
    {
        foreach ($values as $index => $value) {
            if ($value === null || $value === '') {
                continue;
            }
            $sheet->getCell([$index + 1, $row])->setValueExplicit(
                $value,
                is_string($value) ? DataType::TYPE_STRING : DataType::TYPE_NUMERIC,
            );
        }
    }

    private static function itemName(array $item): string
    {
        $option = trim((string) ($item['option'] ?? ''));

        return $option !== '' && $option !== '-' ? "{$item['name']} ({$option})" : $item['name'];
    }

    private static function moment(?CarbonInterface $moment): string
    {
        return $moment ? $moment->copy()->setTimezone(CozonacSchedule::TIMEZONE)->format('d.m.Y H:i') : '';
    }

    /** "2026-12-22" → "22.12.2026" */
    private static function day(?string $date): string
    {
        return $date ? implode('.', array_reverse(explode('-', $date))) : 'Fără zi aleasă';
    }
}
