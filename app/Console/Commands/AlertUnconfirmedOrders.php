<?php

namespace App\Console\Commands;

use App\Enums\OrderStatus;
use App\Models\Order;
use Illuminate\Console\Command;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Same alert as the Dante delivery app, on the same ntfy topic: once an order
 * has sat Placed too long, an urgent notification goes out, and again every
 * few minutes until someone accepts it from /dashboard/comenzi.
 *
 * ntfy only notifies; an Android phone subscribed to the topic turns the
 * notification into a call (MacroDroid). The title is the fixed text that
 * automation matches on, and the payload carries order numbers only because
 * it transits a third-party push service.
 */
class AlertUnconfirmedOrders extends Command
{
    /**
     * The two kinds of order are told apart from the first word, and each
     * alert opens its own board. Each kind keeps its own window, so a
     * waiting cozonac order never hides a waiting Osu one, or the other way.
     */
    private const KINDS = [
        'osu' => ['cozonac' => false, 'name' => 'Osu', 'tab' => 'site', 'tag' => 'rotating_light'],
        'cozonaci' => ['cozonac' => true, 'name' => 'Cozonaci', 'tab' => 'cozonaci', 'tag' => 'christmas_tree'],
    ];

    /** What the phone's automation matches on; it must stay identical to Dante's. */
    public const TITLE = 'Comandă neacceptată';

    protected $signature = 'orders:alert-unconfirmed';

    protected $description = 'Send an urgent ntfy alert, which a phone turns into a call, while placed orders stay unaccepted: one for Osu orders, one for cozonaci.';

    public function handle(): int
    {
        if ((string) config('services.ntfy.topic') === '') {
            return self::SUCCESS;
        }

        $placedBefore = Carbon::now()->subMinutes((int) config('ordering.unconfirmed_alert.after_minutes', 5));

        $waiting = Order::query()
            ->where('status', OrderStatus::Placed)
            ->where('placed_at', '<=', $placedBefore)
            ->orderBy('placed_at')
            ->get(['number', 'is_cozonac']);

        $result = self::SUCCESS;
        foreach (self::KINDS as $key => $kind) {
            $numbers = $waiting->where('is_cozonac', $kind['cozonac'])->pluck('number')->all();
            if ($numbers !== [] && $this->notifyKind($key, $kind, $numbers) === self::FAILURE) {
                $result = self::FAILURE;
            }
        }

        return $result;
    }

    /** @param  list<string>  $numbers */
    private function notifyKind(string $key, array $kind, array $numbers): int
    {
        // One alert per window however many orders wait: each one is a call.
        $cacheKey = self::lastAlertKey($key);
        $repeatSeconds = 60 * (int) config('ordering.unconfirmed_alert.repeat_minutes', 5);
        if (! Cache::add($cacheKey, Carbon::now()->toIso8601String(), $repeatSeconds)) {
            return self::SUCCESS;
        }

        $token = (string) config('services.ntfy.token');
        try {
            // JSON publishing keeps the Romanian title intact; ntfy headers
            // would need it RFC 2047-encoded.
            $response = Http::when($token !== '', fn ($request) => $request->withToken($token))
                ->timeout(15)
                ->post(rtrim((string) config('services.ntfy.url'), '/'), [
                    'topic' => (string) config('services.ntfy.topic'),
                    'title' => self::TITLE,
                    'message' => $this->message($kind['name'], $numbers),
                    'priority' => 5,
                    'tags' => [$kind['tag']],
                    'click' => route('dashboard.orders', ['tab' => $kind['tab']]),
                ]);
        } catch (ConnectionException $e) {
            return $this->failed($cacheKey, 'ntfy could not be reached', ['error' => $e->getMessage()]);
        }

        if (! $response->successful()) {
            return $this->failed($cacheKey, "ntfy refused the alert (HTTP {$response->status()})", ['body' => $response->body()]);
        }

        $this->info("Alerted ntfy about {$kind['name']}: ".implode(', ', $numbers).'.');

        return self::SUCCESS;
    }

    public static function lastAlertKey(string $kind): string
    {
        return "orders:unconfirmed-alert:last-call:{$kind}";
    }

    /** @param  list<string>  $numbers */
    private function message(string $kind, array $numbers): string
    {
        $count = count($numbers);
        $lead = $count === 1
            ? 'o comandă așteaptă să fie acceptată'
            : "{$count} comenzi așteaptă să fie acceptate";

        return "{$kind}: {$lead}: ".implode(', ', $numbers);
    }

    /** @param  array<string, mixed>  $context */
    private function failed(string $cacheKey, string $reason, array $context): int
    {
        // Let the next sweep try again rather than wait out the window.
        Cache::forget($cacheKey);
        Log::error('Unconfirmed-order alert failed: '.$reason, $context);
        $this->error($reason.'.');

        return self::FAILURE;
    }
}
