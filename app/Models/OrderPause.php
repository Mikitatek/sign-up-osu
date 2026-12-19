<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * A time when the shop takes no online orders, from created_at until staff
 * start them again. Cozonaci are not covered: they have their own season, see
 * CozonacSchedule.
 */
class OrderPause extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'ended_at' => 'datetime',
        ];
    }

    /** The pause in force now, or null while orders are taken. */
    public static function current(): ?self
    {
        return self::whereNull('ended_at')->latest('id')->first();
    }

    /** What a customer who still tries to order is told. */
    public function customerMessage(): string
    {
        return trim('Momentan nu preluăm comenzi online. '.$this->reason);
    }
}
