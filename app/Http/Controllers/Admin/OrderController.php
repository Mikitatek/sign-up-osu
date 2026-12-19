<?php

namespace App\Http\Controllers\Admin;

use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\OrderPause;
use App\Support\CozonacOrdersExport;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Stripe\Exception\ApiErrorException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class OrderController extends Controller
{
    private const COMPLETED_SHOWN = 40;

    private const CANCELLED_SHOWN = 20;

    /** Two boards: the cozonaci are baked for a day, everything else is cooked now. */
    private const TABS = ['site', 'cozonaci'];

    /** Not baked yet: what the production list adds up. */
    private const TO_BAKE = [OrderStatus::Placed, OrderStatus::Accepted, OrderStatus::Preparing];

    private const OPEN = [
        OrderStatus::Placed,
        OrderStatus::Accepted,
        OrderStatus::Preparing,
        OrderStatus::Ready,
        OrderStatus::OutForDelivery,
    ];

    public function index(Request $request)
    {
        $tab = in_array($request->query('tab'), self::TABS, true) ? $request->query('tab') : 'site';
        $cozonac = $tab === 'cozonaci';

        $board = fn () => Order::where('is_cozonac', $cozonac);

        $open = $board()->whereIn('status', self::OPEN)
            ->when($cozonac, fn ($query) => $query->orderBy('scheduled_date'))
            ->orderBy('placed_at')
            ->get();
        $completed = $board()->where('status', OrderStatus::Completed)
            ->latest('completed_at')->limit(self::COMPLETED_SHOWN)->get();
        $cancelled = $board()->where('status', OrderStatus::Cancelled)
            ->latest('cancelled_at')->limit(self::CANCELLED_SHOWN)->get();

        return Inertia::render('Dashboard/Orders', [
            'tab' => $tab,
            'orders' => $open->concat($completed)->concat($cancelled)
                ->map(fn (Order $order) => $this->present($order))
                ->values(),
            'counts' => $this->counts(),
            'production' => $cozonac ? $this->production($open) : [],
            'pause' => OrderPause::current()?->only('reason', 'allows_pickup', 'created_at'),
        ]);
    }

    /**
     * Stop the online orders, all or only the deliveries, or change what is
     * stopped and why.
     */
    public function pause(Request $request)
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
            'allows_pickup' => ['required', 'boolean'],
        ]);

        $pause = OrderPause::current() ?? new OrderPause(['paused_by' => $request->user()->id]);
        $pause->fill(['reason' => $data['reason'] ?? null, 'allows_pickup' => $data['allows_pickup']])->save();

        return back();
    }

    public function resume()
    {
        OrderPause::whereNull('ended_at')->update(['ended_at' => now()]);

        return back();
    }

    /** Per board: orders still waiting to be accepted, and orders open in all. */
    private function counts(): array
    {
        $rows = Order::whereIn('status', self::OPEN)
            ->selectRaw('is_cozonac, status, count(*) as total')
            ->groupBy('is_cozonac', 'status')
            ->toBase()
            ->get();

        $count = fn (bool $cozonac, bool $waitingOnly) => (int) $rows
            ->filter(fn ($row) => (bool) $row->is_cozonac === $cozonac)
            ->filter(fn ($row) => ! $waitingOnly || $row->status === OrderStatus::Placed->value)
            ->sum('total');

        return [
            'site' => ['waiting' => $count(false, true), 'open' => $count(false, false)],
            'cozonaci' => ['waiting' => $count(true, true), 'open' => $count(true, false)],
        ];
    }

    /**
     * How many of each cozonac are still to be baked, by the day they are
     * picked up or delivered: the list the bakers work from.
     */
    private function production($open): array
    {
        return $open
            ->filter(fn (Order $order) => in_array($order->status, self::TO_BAKE, true))
            ->groupBy(fn (Order $order) => $order->scheduled_date ?: '')
            ->sortKeys()
            ->map(function ($orders, $date) {
                $items = [];
                foreach ($orders as $order) {
                    foreach ($order->items as $item) {
                        $option = trim((string) ($item['option'] ?? ''));
                        $name = $option !== '' && $option !== '-' ? "{$item['name']} ({$option})" : $item['name'];
                        $items[$name] = ($items[$name] ?? 0) + (int) $item['quantity'];
                    }
                }
                ksort($items);

                return [
                    'date' => $date ?: null,
                    'orders' => $orders->count(),
                    'items' => collect($items)->map(fn ($quantity, $name) => compact('name', 'quantity'))->values(),
                ];
            })
            ->values()
            ->all();
    }

    /**
     * One step forward. The button sends the status it was showing, so a
     * double click, or two people pressing at once, moves the order one step.
     */
    public function advance(Request $request, Order $order)
    {
        $from = OrderStatus::tryFrom((string) $request->input('from'));
        $to = $order->nextStatus();

        if ($from !== null && $from === $order->status && $to !== null) {
            $changes = ['status' => $to, $to->timestampColumn() => now()];
            if ($to === OrderStatus::Accepted) {
                $changes['accepted_by'] = $request->user()->id;
            }

            Order::whereKey($order->id)->where('status', $from)->update($changes);
        }

        return back();
    }

    /**
     * Any column of the board, forward or back, by drag and drop or the
     * card's menu. Like advance, it moves only from the status the person saw.
     */
    public function move(Request $request, Order $order)
    {
        $data = $request->validate([
            'from' => ['required', 'string'],
            'to' => ['required', 'string'],
        ]);

        $from = OrderStatus::tryFrom($data['from']);
        $to = OrderStatus::tryFrom($data['to']);

        if ($from && $to && ! $order->moveTo($from, $to, $request->user())) {
            return back()->with('error', "Comanda {$order->number} nu a fost mutată: între timp i s-a schimbat statusul.");
        }

        return back();
    }

    /** Declining (while Placed) and cancelling later are the same action. */
    public function cancel(Request $request, Order $order)
    {
        $reason = $request->validate([
            'reason' => ['required', 'string', 'max:500'],
        ])['reason'];

        try {
            $order->cancel($reason, $request->user());
        } catch (ApiErrorException $e) {
            Log::error("Refund failed for order {$order->number}: ".$e->getMessage());

            return back()->with('error', "Comanda {$order->number} nu a fost anulată: Stripe n-a putut returna plata. Încearcă din nou sau verifică în Stripe.");
        }

        return back();
    }

    /** Every cozonac order, as an Excel file: unlike the board, nothing is cut off. */
    public function exportCozonaci(): StreamedResponse
    {
        $orders = Order::where('is_cozonac', true)
            ->where('status', '!=', OrderStatus::PendingPayment)
            ->orderBy('scheduled_date')
            ->orderBy('placed_at')
            ->get();
        $spreadsheet = CozonacOrdersExport::build($orders);

        return response()->streamDownload(
            fn () => (new Xlsx($spreadsheet))->save('php://output'),
            'comenzi-cozonaci-'.now('Europe/Bucharest')->format('Y-m-d').'.xlsx',
            ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        );
    }

    private function present(Order $order): array
    {
        return [
            'id' => $order->id,
            'number' => $order->number,
            'status' => $order->status->value,
            'status_label' => $order->statusLabel(),
            'is_cozonac' => $order->is_cozonac,
            'next_action' => $order->nextActionLabel(),
            'allowed_moves' => $order->allowedMoves(),
            'can_cancel' => $order->isCancellable(),
            'payment_method' => $order->payment_method,
            'payment_label' => $order->paymentLabel(),
            'contact_name' => $order->contact_name,
            'contact_phone' => $order->contact_phone,
            'delivery_type' => $order->delivery_type,
            'address' => $order->addressLine(),
            'notes' => $order->notes,
            'schedule' => $order->scheduleLabel(),
            'scheduled_date' => $order->scheduled_date,
            'items' => $order->items,
            'discount_percent' => $order->discount_percent,
            'transport_fee' => $order->transport_fee,
            'tip' => $order->tip,
            'total' => $order->total,
            'placed_at' => $order->placed_at?->toIso8601String(),
            'finished_at' => ($order->completed_at ?? $order->cancelled_at)?->toIso8601String(),
            'cancellation_reason' => $order->cancellation_reason,
            'refunded' => $order->refunded_at !== null,
        ];
    }
}
