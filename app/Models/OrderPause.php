<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A time when the shop takes no online orders, or only pickup ones, from
 * created_at until staff start them again. Cozonaci are not covered: they have their own season, see
 * CozonacSchedule.
 */
class OrderPause extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'allows_pickup' => 'boolean',
            'ended_at' => 'datetime',
        ];
    }

    /** The pause in force now, or null while every order is taken. */
    public static function current(): ?self
    {
        return self::whereNull('ended_at')->latest('id')->first();
    }

    public function stops(string $deliveryType): bool
    {
        return ! ($this->allows_pickup && $deliveryType === 'ridicare');
    }

    /** What a customer who still tries to order is told. */
    public function customerMessage(): string
    {
        $stopped = $this->allows_pickup
            ? 'Momentan nu facem livrări, dar poți comanda cu ridicare.'
            : 'Momentan nu preluăm comenzi online.';

        return trim("{$stopped} {$this->reason}");
    }
}
