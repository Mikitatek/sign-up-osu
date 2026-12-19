<?php

namespace Tests\Feature;

use App\Enums\OrderStatus;
use App\Http\Controllers\CheckoutController;
use App\Mail\CustomerOrderCancelledMail;
use App\Mail\CustomerOrderConfirmationMail;
use App\Mail\RestaurantOrderPlacedMail;
use App\Models\Order;
use App\Models\OrderPause;
use App\Models\Product;
use App\Models\User;
use App\Services\RecaptchaVerifier;
use App\Support\CozonacSchedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Tests\TestCase;

class OnlineOrderTest extends TestCase
{
    use RefreshDatabase;

    /** @var list<array{method: string, url: string, params: array, headers: array}> */
    private array $stripeRequests = [];

    /** A fixed body, or a closure from the request URL to one. */
    private array|\Closure $stripeResponse = [];

    public int $stripeStatus = 200;

    protected function setUp(): void
    {
        parent::setUp();

        // tests must never reach the real Stripe account from a developer's .env
        config([
            'services.stripe.secret' => 'sk_test_fake',
            'ordering.notification_email' => 'comenzi@osu.test',
            'ordering.cozonaci_closed_year' => null,
        ]);
        Mail::fake();

        $test = $this;
        ApiRequestor::setHttpClient(new class($test) implements ClientInterface
        {
            public function __construct(private OnlineOrderTest $test) {}

            public function request($method, $absUrl, $headers, $params, $hasFile, $apiMode = 'v1', $maxNetworkRetries = null)
            {
                $body = $this->test->recordStripeRequest($method, $absUrl, $params, $headers);

                return [json_encode($body), $this->test->stripeStatus, []];
            }
        });
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient(null);
        Carbon::setTestNow();

        parent::tearDown();
    }

    public function recordStripeRequest(string $method, string $url, array $params, array $headers = []): array
    {
        $this->stripeRequests[] = compact('method', 'url', 'params', 'headers');

        return $this->stripeResponse instanceof \Closure
            ? ($this->stripeResponse)($url)
            : $this->stripeResponse;
    }

    private function product(array $attrs = []): Product
    {
        return Product::create(array_merge([
            'name' => 'Kurtos Test',
            'slug' => 'kurtos-test',
            'category' => 'Kurtos',
            'price' => 2000,
            'is_active' => true,
        ], $attrs));
    }

    private function payload(Product $product, array $orderData = [], string $option = '-', int $quantity = 1): array
    {
        return [
            'items' => [['product_id' => (string) $product->id, 'option' => $option, 'quantity' => $quantity]],
            'orderData' => array_merge([
                'name' => 'Ion Popescu',
                'phone' => '0712345678',
                'email' => 'ion@example.test',
                'deliveryType' => 'livrare',
                'street' => 'Str. Lungă 1',
                'city' => 'Brașov',
                'scheduledTime' => 'Cât mai curând',
            ], $orderData),
        ];
    }

    private function fakeCaptcha(bool $success): void
    {
        config(['services.recaptcha.secret' => 'captcha-secret']);
        Http::fake(['www.google.com/recaptcha/*' => Http::response(['success' => $success])]);
    }

    private function placedOrder(): Order
    {
        return Order::create([
            'status' => OrderStatus::Placed,
            'payment_method' => 'cash',
            'contact_name' => 'Ion Popescu',
            'contact_phone' => '0712345678',
            'contact_email' => 'ion@example.test',
            'delivery_type' => 'ridicare',
            'items' => [],
            'total' => 2500,
            'placed_at' => now(),
        ]);
    }

    public function test_a_cash_order_is_saved_as_placed_with_server_side_totals(): void
    {
        $product = $this->product();

        $this->postJson('/place-cash-order', $this->payload($product, quantity: 2))->assertOk();

        $order = Order::sole();
        $this->assertSame(OrderStatus::Placed, $order->status);
        $this->assertNotNull($order->placed_at);
        $this->assertSame('cash', $order->payment_method);
        $this->assertSame(sprintf('OSU-%d-%05d', now()->year, $order->id), $order->number);
        $this->assertSame(1800, $order->transport_fee);
        $this->assertSame(5800, $order->total);
        $this->assertSame('Kurtos Test', $order->items[0]['name']);
        $this->assertSame(2, $order->items[0]['quantity']);
    }

    public function test_a_tip_is_added_to_the_total_without_discount_or_free_delivery(): void
    {
        $product = $this->product(['price' => 7500]);

        $this->postJson('/place-cash-order', $this->payload($product, ['tip' => 1000]))->assertOk();

        $order = Order::sole();
        $this->assertSame(1000, $order->tip);
        $this->assertSame(1800, $order->transport_fee); // 75 lei of food, even with the tip over 80
        $this->assertSame(7500 + 1800 + 1000, $order->total);
        (new RestaurantOrderPlacedMail($order))->assertSeeInHtml('Bacșiș');
        (new CustomerOrderConfirmationMail($order))->assertSeeInHtml('10,00 RON');
    }

    public function test_a_tip_must_be_a_sensible_amount(): void
    {
        $product = $this->product();

        foreach ([-100, 20001, 'zece'] as $tip) {
            $this->postJson('/place-cash-order', $this->payload($product, ['tip' => $tip]))
                ->assertStatus(422)
                ->assertJsonValidationErrors('orderData.tip');
        }
        $this->assertSame(0, Order::count());
    }

    public function test_a_card_tip_is_raised_by_what_the_promo_code_takes_off_it(): void
    {
        $product = $this->product();
        $this->stripeResponse = fn (string $url) => str_contains($url, 'promotion_codes')
            ? ['object' => 'list', 'data' => [['id' => 'promo_1', 'object' => 'promotion_code', 'coupon' => ['object' => 'coupon', 'percent_off' => 20]]]]
            : ['id' => 'cs_test_tip', 'object' => 'checkout.session'];
        $payload = $this->payload($product, ['tip' => 1000]);
        $payload['promoCode'] = 'OSU20';

        $this->postJson('/create-checkout-session', $payload)->assertOk();

        $session = collect($this->stripeRequests)->first(fn ($r) => str_contains($r['url'], 'checkout/sessions'));
        $tipLine = collect($session['params']['line_items'])->firstWhere('price_data.product_data.name', 'Bacșiș pentru echipă');
        $this->assertSame(1250, (int) $tipLine['price_data']['unit_amount']); // 20% off 12,50 leaves 10 lei
        $this->assertSame(1000, Order::sole()->tip);
    }

    private function cozonac(): Product
    {
        return Product::firstOrCreate(['slug' => 'cozonac-nuca-ciocolata-2025'], [
            'name' => 'Cozonac Artizanal Nucă Învelit în Ciocolată',
            'category' => 'Ediție limitată',
            'price' => 3990,
            'is_active' => true,
        ]);
    }

    /** a cozonac order from the cozonac page, as of 3 December */
    private function cozonacOrder(array $orderData = [], int $quantity = 1): array
    {
        Carbon::setTestNow(Carbon::create(2026, 12, 3, 12, 0, 0, CozonacSchedule::TIMEZONE));
        $this->cozonac();

        return [
            'items' => [['product_id' => 'cozonac-nuca-ciocolata-2025', 'option' => '-', 'quantity' => $quantity]],
            'context' => 'editie-limitata',
            'orderData' => array_merge([
                'name' => 'Ion Popescu',
                'phone' => '0712345678',
                'email' => 'ion@example.test',
                'deliveryType' => 'livrare',
                'street' => 'Str. Lungă 1',
                'city' => 'Brașov',
            ], [
                'scheduledDate' => '2026-12-22',
                'scheduledTime' => 'La orice oră',
            ], $orderData),
        ];
    }

    public function test_a_cozonac_is_priced_by_slug_and_delivered_free_on_a_delivery_day(): void
    {
        $this->postJson('/place-cash-order', $this->cozonacOrder())->assertOk();

        $order = Order::sole();
        $this->assertTrue($order->is_cozonac);
        $this->assertSame(0, $order->transport_fee); // 39,90 lei, still free
        $this->assertSame(3990, $order->total);
        $this->assertSame('2026-12-22', $order->scheduled_date);
        $this->assertSame('La orice oră', $order->scheduled_time);
    }

    public function test_cozonaci_are_delivered_only_on_the_delivery_days(): void
    {
        foreach (['2026-12-20', '2026-12-25', '2026-12-31', 'mâine'] as $date) {
            $this->postJson('/place-cash-order', $this->cozonacOrder(['scheduledDate' => $date]))
                ->assertStatus(422)
                ->assertJsonPath('error', fn ($e) => str_contains($e, '22, 23, 24 și 29, 30 decembrie'));
        }

        $this->postJson('/place-cash-order', $this->cozonacOrder(['scheduledDate' => '2026-12-29']))->assertOk();
        $this->assertSame(1, Order::count());
    }

    public function test_cozonaci_are_ordered_at_least_two_days_ahead(): void
    {
        $payload = $this->cozonacOrder();
        Carbon::setTestNow(Carbon::create(2026, 12, 21, 9, 0, 0, CozonacSchedule::TIMEZONE));

        $this->postJson('/place-cash-order', $payload)->assertStatus(422); // the 22nd is tomorrow
        $payload['orderData']['scheduledDate'] = '2026-12-23';
        $this->postJson('/place-cash-order', $payload)->assertOk();

        Carbon::setTestNow(Carbon::create(2026, 12, 29, 9, 0, 0, CozonacSchedule::TIMEZONE));
        $payload['orderData']['scheduledDate'] = '2026-12-31';
        $this->postJson('/place-cash-order', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error', 'Comenzile de cozonaci s-au încheiat pentru anul acesta.');
    }

    public function test_cozonaci_are_picked_up_only_on_the_same_days_they_are_delivered(): void
    {
        $payload = $this->cozonacOrder(['deliveryType' => 'ridicare', 'street' => null, 'city' => null]);

        // the order that got through on 14 December, for a pickup on the 16th
        Carbon::setTestNow(Carbon::create(2026, 12, 14, 19, 10, 0, CozonacSchedule::TIMEZONE));
        // the route takes 5 a minute
        foreach (['2026-12-16', '2026-12-18', '2027-12-22'] as $date) {
            $payload['orderData']['scheduledDate'] = $date;
            $this->postJson('/place-cash-order', $payload)
                ->assertStatus(422)
                ->assertJsonPath('error', 'Cozonacii se pot ridica doar pe 22, 23, 24 și 29, 30 decembrie, comandați cu cel puțin 2 zile înainte.');
        }

        foreach (['2026-12-22', '2026-12-30'] as $date) {
            $payload['orderData']['scheduledDate'] = $date;
            $this->postJson('/place-cash-order', $payload)->assertOk();
        }
        $this->assertSame(2, Order::count());
    }

    public function test_stopping_the_cozonaci_takes_them_off_the_site_for_that_year(): void
    {
        $payload = $this->cozonacOrder();
        $this->get('/magazin')->assertInertia(fn ($page) => $page->where('cozonaciOpen', true));
        $this->get('/editie-speciala')->assertOk();

        config(['ordering.cozonaci_closed_year' => 2026]);
        $this->get('/magazin')->assertInertia(fn ($page) => $page->where('cozonaciOpen', false));
        $this->get('/editie-speciala')->assertRedirect(route('magazin'));
        $this->postJson('/place-cash-order', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error', 'Comenzile de cozonaci s-au încheiat pentru anul acesta.');
        $this->assertSame(0, Order::count());

        // out of season until November, then back by itself
        Carbon::setTestNow(Carbon::create(2027, 10, 31, 12, 0, 0, CozonacSchedule::TIMEZONE));
        $this->assertFalse(CozonacSchedule::isOpen());
        Carbon::setTestNow(Carbon::create(2027, 11, 1, 12, 0, 0, CozonacSchedule::TIMEZONE));
        $this->assertTrue(CozonacSchedule::isOpen());
    }

    public function test_an_admin_can_export_the_cozonac_orders_to_excel(): void
    {
        $this->placedOrder(); // kurtos: not in the file
        $order = $this->cozonacBoardOrder('2026-12-23', [
            ['name' => 'Cozonac cu mac', 'option' => '-', 'quantity' => 2, 'unit_amount' => 3990],
            ['name' => 'Cozonac cu nucă', 'option' => '-', 'quantity' => 1, 'unit_amount' => 3990],
        ]);
        $order->update(['contact_name' => '=1+1', 'total' => 11970]);
        $first = $this->cozonacBoardOrder('2026-12-22', [['name' => 'Cozonac cu mac', 'option' => '-', 'quantity' => 1]]);
        $cancelled = $this->cozonacBoardOrder('2026-12-23', [['name' => 'Cozonac cu mac', 'option' => '-', 'quantity' => 5]]);
        $cancelled->update(['status' => OrderStatus::Cancelled, 'cancelled_at' => now(), 'cancellation_reason' => 'S-a răzgândit']);
        $this->cozonacBoardOrder('2026-12-23', [])->update(['status' => OrderStatus::PendingPayment]);

        $url = route('dashboard.orders.export-cozonaci');
        $seller = User::factory()->create();
        $seller->forceFill(['is_seller' => true])->save();
        $this->get($url)->assertRedirect(route('login'));
        $this->actingAs($seller)->get($url)->assertRedirect();

        $response = $this->actingAs($this->admin())->get($url)->assertOk();
        $path = tempnam(sys_get_temp_dir(), 'cozo');
        file_put_contents($path, $response->streamedContent());
        $file = IOFactory::load($path);
        unlink($path);

        $rows = $file->getSheetByName('Comenzi')->toArray(null, false, false);
        $this->assertCount(4, $rows);
        $this->assertSame($first->fresh()->number, $rows[1][0]);
        $row = array_combine($rows[0], $rows[2]);
        $this->assertSame('=1+1', $row['Client']);
        $this->assertSame('s', $file->getSheetByName('Comenzi')->getCell('F3')->getDataType());
        $this->assertSame('0712345678', $row['Telefon']);
        $this->assertSame("2 × Cozonac cu mac\n1 × Cozonac cu nucă", $row['Produse']);
        $this->assertEquals(119.7, $row['Total (lei)']);
        $this->assertSame('S-a răzgândit', array_combine($rows[0], $rows[3])['Motiv anulare']);

        // the cancelled order is listed, but not counted
        $this->assertEquals([
            ['Produs', '22.12.2026', '23.12.2026', 'Total'],
            ['Cozonac cu mac', 1, 2, 3],
            ['Cozonac cu nucă', 0, 1, 1],
            ['TOTAL', 1, 3, 4],
        ], $file->getSheetByName('Bucăți pe zile')->toArray(null, false, false));
    }

    public function test_cozonaci_and_kurtos_are_separate_orders(): void
    {
        $payload = $this->cozonacOrder();
        $kurtos = $this->product(['slug' => 'kurtos-nuca', 'name' => 'Kurtos Nucă']);
        $payload['items'][] = ['product_id' => (string) $kurtos->id, 'option' => '-', 'quantity' => 1];

        $this->postJson('/place-cash-order', $payload)
            ->assertStatus(422)
            ->assertJsonPath('error', fn ($e) => str_contains($e, 'Cozonacii se comandă separat'));
        $this->assertSame(0, Order::count());
    }

    public function test_an_order_can_be_paid_by_card_at_the_door(): void
    {
        $this->postJson('/place-cash-order', $this->payload($this->product(), ['paymentMethod' => 'card_pos']))->assertOk();

        $order = Order::sole();
        $this->assertSame('card_pos', $order->payment_method);
        $this->assertSame('Card la livrare (POS)', $order->paymentLabel());

        $this->postJson('/place-cash-order', $this->payload($this->product(['slug' => 'k2']), ['paymentMethod' => 'bitcoin']))
            ->assertStatus(422);
    }

    public function test_a_cash_order_emails_the_restaurant_and_the_customer(): void
    {
        $this->postJson('/place-cash-order', $this->payload($this->product()))->assertOk();

        Mail::assertQueued(RestaurantOrderPlacedMail::class, fn ($mail) => $mail->hasTo('comenzi@osu.test'));
        Mail::assertQueued(CustomerOrderConfirmationMail::class, fn ($mail) => $mail->hasTo('ion@example.test'));
    }

    public function test_without_a_recipient_only_the_customer_is_emailed(): void
    {
        config(['ordering.notification_email' => '']);

        $this->postJson('/place-cash-order', $this->payload($this->product()))->assertOk();

        Mail::assertNotQueued(RestaurantOrderPlacedMail::class);
        Mail::assertQueued(CustomerOrderConfirmationMail::class);
    }

    public function test_the_order_emails_show_the_order_and_escape_customer_text(): void
    {
        $this->postJson('/place-cash-order', $this->payload($this->product(), [
            'notes' => '<script>alert(1)</script>',
            'apartment' => '12',
        ], quantity: 2))->assertOk();
        $order = Order::sole();

        (new RestaurantOrderPlacedMail($order))
            ->assertSeeInHtml($order->number)
            ->assertSeeInHtml('Kurtos Test')
            ->assertSeeInHtml('40,00 RON')
            ->assertSeeInHtml('Str. Lungă 1, Ap. 12, Brașov')
            ->assertSeeInHtml('/dashboard/comenzi')
            ->assertDontSeeInHtml('<script>alert(1)</script>', false);

        (new CustomerOrderConfirmationMail($order))
            ->assertSeeInHtml($order->number)
            ->assertSeeInHtml('58,00 RON')
            ->assertDontSeeInHtml('/dashboard/comenzi');
    }

    public function test_pickup_has_no_transport_and_needs_no_address(): void
    {
        $product = $this->product();

        $this->postJson('/place-cash-order', $this->payload($product, [
            'deliveryType' => 'ridicare',
            'street' => '',
            'city' => '',
        ]))->assertOk();

        $this->assertSame(2000, Order::sole()->total);
    }

    public function test_an_order_needs_contact_details_and_a_delivery_address(): void
    {
        $product = $this->product();

        $this->postJson('/place-cash-order', $this->payload($product, ['phone' => '']))
            ->assertStatus(422)->assertJsonValidationErrors('orderData.phone');
        $this->postJson('/place-cash-order', $this->payload($product, ['street' => '']))
            ->assertStatus(422)->assertJsonValidationErrors('orderData.street');

        $this->assertSame(0, Order::count());
    }

    public function test_priced_extras_are_charged_like_the_storefront_shows_them(): void
    {
        $product = $this->product(['options' => ['extra cașcaval (3,50 lei)', 'extra nucă +2 RON']]);

        $this->postJson('/place-cash-order', $this->payload(
            $product,
            ['deliveryType' => 'ridicare'],
            'extra cașcaval (3,50 lei), extra nucă +2 RON',
        ))->assertOk();

        $this->assertSame(2550, Order::sole()->items[0]['unit_amount']);
    }

    public function test_a_priced_extra_does_not_also_select_the_muschi_tier(): void
    {
        $product = $this->product([
            'price_with_muschi' => 2700,
            'options' => ['extra mușchi (4 lei)'],
        ]);

        $this->postJson('/place-cash-order', $this->payload(
            $product,
            ['deliveryType' => 'ridicare'],
            'extra mușchi (4 lei)',
        ))->assertOk();

        $this->assertSame(2400, Order::sole()->items[0]['unit_amount']);
    }

    public function test_an_option_the_product_does_not_offer_is_refused(): void
    {
        $product = $this->product(['options' => ['extra mușchi (4 lei)']]);

        $this->postJson('/place-cash-order', $this->payload($product, option: 'extra mușchi'))
            ->assertStatus(422);

        $this->assertSame(0, Order::count());
    }

    public function test_a_solved_captcha_is_checked_with_google_and_lets_the_order_through(): void
    {
        $this->fakeCaptcha(success: true);

        $this->postJson('/place-cash-order', [
            ...$this->payload($this->product()),
            'recaptchaToken' => 'token-1',
        ])->assertOk();

        $this->assertSame(1, Order::count());
        Http::assertSent(fn ($request) => $request->url() === 'https://www.google.com/recaptcha/api/siteverify'
            && $request['secret'] === 'captcha-secret'
            && $request['response'] === 'token-1');
    }

    public function test_a_rejected_captcha_saves_nothing_and_notifies_nobody(): void
    {
        $this->fakeCaptcha(success: false);

        $this->postJson('/place-cash-order', [
            ...$this->payload($this->product()),
            'recaptchaToken' => 'forged',
        ])->assertStatus(422)->assertJsonStructure(['error']);

        $this->assertSame(0, Order::count());
        Mail::assertNothingQueued();
    }

    public function test_an_order_without_a_token_never_reaches_google(): void
    {
        $this->fakeCaptcha(success: true);

        $this->postJson('/place-cash-order', $this->payload($this->product()))->assertStatus(422);

        $this->assertSame(0, Order::count());
        Http::assertNothingSent();
    }

    public function test_a_form_mistake_does_not_use_up_the_token(): void
    {
        $this->fakeCaptcha(success: true);

        $this->postJson('/place-cash-order', [
            ...$this->payload($this->product(), ['phone' => '']),
            'recaptchaToken' => 'token-1',
        ])->assertStatus(422)->assertJsonValidationErrors('orderData.phone');

        Http::assertNothingSent();
    }

    public function test_a_card_checkout_needs_the_captcha_before_stripe_is_called(): void
    {
        $this->fakeCaptcha(success: false);

        $this->postJson('/create-checkout-session', [
            ...$this->payload($this->product()),
            'recaptchaToken' => 'forged',
        ])->assertStatus(422);

        $this->assertSame([], $this->stripeRequests);
        $this->assertSame(0, Order::count());
    }

    public function test_an_order_is_refused_when_google_cannot_be_reached(): void
    {
        config(['services.recaptcha.secret' => 'captcha-secret']);
        Http::fake(['*' => Http::failedConnection()]);

        $this->postJson('/place-cash-order', [
            ...$this->payload($this->product()),
            'recaptchaToken' => 'token-1',
        ])->assertStatus(422);

        $this->assertSame(0, Order::count());
    }

    public function test_production_refuses_orders_while_the_secret_is_missing(): void
    {
        Http::fake();
        $this->app->detectEnvironment(fn () => 'production');

        $this->assertFalse(app(RecaptchaVerifier::class)->passes('token-1'));
        Http::assertNothingSent();
    }

    public function test_a_card_checkout_waits_for_payment_with_a_short_lived_session(): void
    {
        $product = $this->product();
        $this->stripeResponse = ['id' => 'cs_test_1', 'object' => 'checkout.session'];

        $this->postJson('/create-checkout-session', $this->payload($product))
            ->assertOk()->assertExactJson(['id' => 'cs_test_1']);

        $order = Order::sole();
        $this->assertSame(OrderStatus::PendingPayment, $order->status);
        $this->assertSame('cs_test_1', $order->stripe_session_id);
        $this->assertNull($order->placed_at);
        Mail::assertNothingQueued();
        $this->assertSame(
            now()->addMinutes(CheckoutController::SESSION_LIFETIME_MINUTES)->timestamp,
            (int) $this->stripeRequests[0]['params']['expires_at'],
        );
    }

    public function test_the_success_page_places_a_paid_order_once(): void
    {
        $product = $this->product();
        $this->stripeResponse = ['id' => 'cs_test_1', 'object' => 'checkout.session'];
        $this->postJson('/create-checkout-session', $this->payload($product))->assertOk();

        $this->stripeResponse = [
            'id' => 'cs_test_1',
            'object' => 'checkout.session',
            'payment_status' => 'paid',
            'amount_total' => 3500,
        ];

        $this->getJson('/api/stripe/success?session_id=cs_test_1')->assertOk();
        $order = Order::sole();
        $this->assertSame(OrderStatus::Placed, $order->status);
        $this->assertSame(3500, $order->total);
        $placedAt = $order->placed_at;

        $this->travel(2)->minutes();
        $this->getJson('/api/stripe/success?session_id=cs_test_1')->assertOk();
        $this->assertTrue($placedAt->equalTo($order->fresh()->placed_at));
        Mail::assertQueuedCount(2);
    }

    public function test_the_sweep_places_a_paid_order_whose_customer_closed_the_tab(): void
    {
        $product = $this->product();
        $this->stripeResponse = ['id' => 'cs_test_1', 'object' => 'checkout.session'];
        $this->postJson('/create-checkout-session', $this->payload($product))->assertOk();

        $this->stripeResponse = [
            'id' => 'cs_test_1',
            'object' => 'checkout.session',
            'payment_status' => 'paid',
            'amount_total' => 3800,
        ];
        $this->artisan('orders:confirm-payments')->assertSuccessful();

        $this->assertSame(OrderStatus::Placed, Order::sole()->status);
        Mail::assertQueued(RestaurantOrderPlacedMail::class);
        Mail::assertQueued(CustomerOrderConfirmationMail::class);
    }

    public function test_the_sweep_leaves_unpaid_orders_waiting_and_forgets_expired_ones(): void
    {
        $product = $this->product();
        $this->stripeResponse = ['id' => 'cs_test_1', 'object' => 'checkout.session'];
        $this->postJson('/create-checkout-session', $this->payload($product))->assertOk();

        $this->stripeResponse = [
            'id' => 'cs_test_1',
            'object' => 'checkout.session',
            'payment_status' => 'unpaid',
        ];
        $this->artisan('orders:confirm-payments')->assertSuccessful();
        $this->assertSame(OrderStatus::PendingPayment, Order::sole()->status);

        $requestsBefore = count($this->stripeRequests);
        $this->travel(CheckoutController::SESSION_LIFETIME_MINUTES + 6)->minutes();
        $this->artisan('orders:confirm-payments')->assertSuccessful();
        $this->assertCount($requestsBefore, $this->stripeRequests);
    }

    public function test_staff_see_waiting_orders_but_not_unpaid_ones(): void
    {
        $admin = User::factory()->create(['is_admin' => true]);
        $waiting = $this->placedOrder();
        $unpaid = $this->placedOrder();
        $unpaid->update(['status' => OrderStatus::PendingPayment]);

        $this->actingAs($admin)
            ->get(route('dashboard.orders'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard/Orders', false)
                ->where('tab', 'site')
                ->has('orders', 1)
                ->where('orders.0.number', $waiting->fresh()->number)
                ->where('orders.0.next_action', 'Acceptă')
                ->where('orders.0.can_cancel', true)
                ->where('orders.0.allowed_moves', ['accepted', 'preparing', 'ready', 'completed'])
                ->where('orders.0.transport_fee', 0)
                ->where('orders.0.discount_percent', 0)
                ->where('orders.0.tip', 0)
                ->where('counts.site', ['waiting' => 1, 'open' => 1])
                ->where('counts.cozonaci', ['waiting' => 0, 'open' => 0]));
    }

    public function test_cozonac_orders_have_a_board_of_their_own(): void
    {
        $kurtos = $this->placedOrder();
        $cozonac = $this->cozonacBoardOrder('2026-12-23', [['name' => 'Cozonac cu mac', 'option' => '750 g', 'quantity' => 2]]);
        $this->cozonacBoardOrder('2026-12-22', [['name' => 'Cozonac cu mac', 'option' => '750 g', 'quantity' => 1]]);
        $this->cozonacBoardOrder('2026-12-22', [
            ['name' => 'Cozonac cu mac', 'option' => '750 g', 'quantity' => 3],
            ['name' => 'Cozonac cu nucă', 'option' => '-', 'quantity' => 1],
        ]);
        $baked = $this->cozonacBoardOrder('2026-12-22', [['name' => 'Cozonac cu nucă', 'option' => '-', 'quantity' => 5]]);
        $baked->update(['status' => OrderStatus::Ready, 'ready_at' => now()]);
        $admin = $this->admin();

        $this->actingAs($admin)->get(route('dashboard.orders'))
            ->assertInertia(fn ($page) => $page
                ->has('orders', 1)
                ->where('orders.0.id', $kurtos->id)
                ->where('production', []));

        $this->actingAs($admin)->get(route('dashboard.orders', ['tab' => 'cozonaci']))
            ->assertInertia(fn ($page) => $page
                ->where('tab', 'cozonaci')
                ->has('orders', 4)
                ->where('orders.0.scheduled_date', '2026-12-22') // by the day they go out
                ->where('orders.3.id', $cozonac->id)
                ->where('counts.cozonaci', ['waiting' => 3, 'open' => 4])
                ->where('production', [
                    ['date' => '2026-12-22', 'orders' => 2, 'items' => [
                        ['name' => 'Cozonac cu mac (750 g)', 'quantity' => 4],
                        ['name' => 'Cozonac cu nucă', 'quantity' => 1],
                    ]],
                    ['date' => '2026-12-23', 'orders' => 1, 'items' => [
                        ['name' => 'Cozonac cu mac (750 g)', 'quantity' => 2],
                    ]],
                ]));
    }

    public function test_an_order_can_be_moved_to_any_column_and_back(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();
        $order->update(['delivery_type' => 'livrare', 'street' => 'Str. Lungă 1', 'city' => 'Brașov']);

        $this->move($admin, $order, OrderStatus::Placed, OrderStatus::Ready)->assertRedirect();
        $order->refresh();
        $this->assertSame(OrderStatus::Ready, $order->status);
        $this->assertSame($admin->id, $order->accepted_by);
        $this->assertNotNull($order->ready_at);

        $this->move($admin, $order, OrderStatus::Ready, OrderStatus::Completed);
        $this->assertNotNull($order->fresh()->completed_at);

        $this->move($admin, $order, OrderStatus::Completed, OrderStatus::Preparing);
        $order->refresh();
        $this->assertSame(OrderStatus::Preparing, $order->status);
        $this->assertNotNull($order->preparing_at);
        $this->assertNull($order->ready_at);
        $this->assertNull($order->completed_at);
        $this->assertTrue($order->isCancellable());
    }

    public function test_the_board_refuses_moves_that_make_no_sense(): void
    {
        $admin = $this->admin();
        $pickup = $this->placedOrder();

        $this->move($admin, $pickup, OrderStatus::Placed, OrderStatus::OutForDelivery);
        $this->move($admin, $pickup, OrderStatus::Placed, OrderStatus::Cancelled); // needs a reason
        $this->move($admin, $pickup, OrderStatus::Placed, OrderStatus::PendingPayment);
        $this->assertSame(OrderStatus::Placed, $pickup->fresh()->status);

        $this->move($admin, $pickup, OrderStatus::Placed, OrderStatus::Accepted);
        $this->move($admin, $pickup, OrderStatus::Accepted, OrderStatus::Placed); // the alert watches Placed
        $this->assertSame(OrderStatus::Accepted, $pickup->fresh()->status);

        $cancelled = $this->placedOrder();
        $cancelled->update(['status' => OrderStatus::Cancelled, 'cancelled_at' => now()]);
        $this->move($admin, $cancelled, OrderStatus::Cancelled, OrderStatus::Accepted);
        $this->assertSame(OrderStatus::Cancelled, $cancelled->fresh()->status);
        Mail::assertNothingQueued();
    }

    public function test_a_move_from_a_status_the_order_no_longer_has_changes_nothing(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();
        $this->move($admin, $order, OrderStatus::Placed, OrderStatus::Preparing);

        $this->move($admin, $order, OrderStatus::Placed, OrderStatus::Accepted)
            ->assertSessionHas('error');

        $this->assertSame(OrderStatus::Preparing, $order->fresh()->status);
    }

    public function test_only_staff_can_move_orders(): void
    {
        $order = $this->placedOrder();
        $data = ['from' => 'placed', 'to' => 'accepted'];

        $this->post(route('dashboard.orders.move', $order), $data)->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->post(route('dashboard.orders.move', $order), $data)->assertForbidden();

        $this->assertSame(OrderStatus::Placed, $order->fresh()->status);
    }

    public function test_orders_placed_before_the_split_are_sorted_onto_their_board(): void
    {
        $this->artisan('migrate:rollback', ['--path' => 'database/migrations/2026_12_10_120000_add_is_cozonac_to_orders_table.php'])->assertSuccessful();

        $cozonacProduct = $this->product(['slug' => 'cozonac-mac-2026', 'name' => 'Cozonac cu mac', 'category' => 'Ediție limitată']);
        $kurtosProduct = $this->product();
        $insert = fn (array $items) => DB::table('orders')->insertGetId([
            'number' => 'OSU-'.uniqid(),
            'status' => 'placed',
            'payment_method' => 'cash',
            'contact_name' => 'Ion',
            'contact_phone' => '07',
            'contact_email' => 'ion@example.test',
            'delivery_type' => 'ridicare',
            'items' => json_encode($items),
            'total' => 100,
        ]);
        $byProduct = $insert([['product_id' => $cozonacProduct->id, 'name' => 'Pachet de sărbători', 'quantity' => 1]]);
        $byName = $insert([['product_id' => 999, 'name' => 'Cozonac Artizanal cu Zmeură', 'quantity' => 1]]);
        $kurtos = $insert([['product_id' => $kurtosProduct->id, 'name' => 'Kurtos Test', 'quantity' => 2]]);

        $this->artisan('migrate')->assertSuccessful();

        $this->assertTrue(Order::find($byProduct)->is_cozonac);
        $this->assertTrue(Order::find($byName)->is_cozonac);
        $this->assertFalse(Order::find($kurtos)->is_cozonac);
        $this->assertSame(3, Order::count());
    }

    public function test_accepting_stops_the_order_waiting_and_records_who_did_it(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();

        $this->advance($admin, $order, OrderStatus::Placed)->assertRedirect();

        $order->refresh();
        $this->assertSame(OrderStatus::Accepted, $order->status);
        $this->assertNotNull($order->accepted_at);
        $this->assertSame($admin->id, $order->accepted_by);
    }

    public function test_an_unpaid_card_order_cannot_be_accepted(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();
        $order->update(['status' => OrderStatus::PendingPayment]);

        $this->advance($admin, $order, OrderStatus::PendingPayment);
        $this->advance($admin, $order, OrderStatus::Placed);

        $this->assertSame(OrderStatus::PendingPayment, $order->fresh()->status);
    }

    public function test_only_staff_can_see_or_change_orders(): void
    {
        $customer = User::factory()->create(['is_admin' => false]);
        $order = $this->placedOrder();
        $accept = ['from' => OrderStatus::Placed->value];
        $decline = ['reason' => 'test'];

        $this->get(route('dashboard.orders'))->assertRedirect(route('login'));
        $this->post(route('dashboard.orders.advance', $order), $accept)->assertRedirect(route('login'));
        $this->post(route('dashboard.orders.cancel', $order), $decline)->assertRedirect(route('login'));
        $this->actingAs($customer)->post(route('dashboard.orders.advance', $order), $accept)->assertForbidden();
        $this->actingAs($customer)->post(route('dashboard.orders.cancel', $order), $decline)->assertForbidden();

        $this->assertSame(OrderStatus::Placed, $order->fresh()->status);
    }

    public function test_a_delivery_order_goes_through_every_step_to_delivered(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();
        $order->update(['delivery_type' => 'livrare', 'street' => 'Str. Lungă 1', 'city' => 'Brașov']);

        $steps = [
            OrderStatus::Placed, OrderStatus::Accepted, OrderStatus::Preparing,
            OrderStatus::Ready, OrderStatus::OutForDelivery,
        ];
        foreach ($steps as $from) {
            $this->advance($admin, $order, $from)->assertRedirect();
        }

        $order->refresh();
        $this->assertSame(OrderStatus::Completed, $order->status);
        $this->assertSame('Livrată', $order->statusLabel());
        foreach (['accepted_at', 'preparing_at', 'ready_at', 'out_for_delivery_at', 'completed_at'] as $column) {
            $this->assertNotNull($order->{$column}, $column);
        }
        $this->assertFalse($order->isCancellable());
    }

    public function test_a_pickup_order_is_handed_over_straight_from_ready(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();

        foreach ([OrderStatus::Placed, OrderStatus::Accepted, OrderStatus::Preparing] as $from) {
            $this->advance($admin, $order, $from);
        }
        $this->assertSame('Marchează ridicată', $order->fresh()->nextActionLabel());

        $this->advance($admin, $order, OrderStatus::Ready);

        $order->refresh();
        $this->assertSame(OrderStatus::Completed, $order->status);
        $this->assertSame('Ridicată', $order->statusLabel());
        $this->assertNull($order->out_for_delivery_at);
    }

    public function test_a_double_click_moves_the_order_only_one_step(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();

        $this->advance($admin, $order, OrderStatus::Placed);
        $this->advance($admin, $order, OrderStatus::Placed);

        $this->assertSame(OrderStatus::Accepted, $order->fresh()->status);
    }

    public function test_declining_tells_the_customer_why_and_ends_the_alerts(): void
    {
        $admin = $this->admin();
        $order = $this->placedOrder();

        $this->actingAs($admin)
            ->post(route('dashboard.orders.cancel', $order), ['reason' => 'Nu mai avem aluat azi.'])
            ->assertRedirect();

        $order->refresh();
        $this->assertSame(OrderStatus::Cancelled, $order->status);
        $this->assertSame('Nu mai avem aluat azi.', $order->cancellation_reason);
        $this->assertSame($admin->id, $order->cancelled_by);
        $this->assertNotNull($order->cancelled_at);
        $this->assertNull($order->refunded_at);
        $this->assertSame([], $this->stripeRequests);
        Mail::assertQueued(CustomerOrderCancelledMail::class, fn ($mail) => $mail->hasTo('ion@example.test'));

        (new CustomerOrderCancelledMail($order))
            ->assertSeeInHtml('Nu mai avem aluat azi.')
            ->assertDontSeeInHtml('Am returnat');
    }

    public function test_cancelling_needs_a_reason(): void
    {
        $order = $this->placedOrder();

        $this->actingAs($this->admin())
            ->post(route('dashboard.orders.cancel', $order), ['reason' => ' '])
            ->assertSessionHasErrors('reason');

        $this->assertSame(OrderStatus::Placed, $order->fresh()->status);
        Mail::assertNothingQueued();
    }

    public function test_cancelling_a_paid_card_order_refunds_it_once(): void
    {
        $order = $this->paidCardOrder();
        $this->stripeResponse = fn (string $url) => str_contains($url, '/v1/refunds')
            ? ['id' => 're_1', 'object' => 'refund', 'status' => 'succeeded']
            : ['id' => 'cs_test_9', 'object' => 'checkout.session', 'payment_intent' => 'pi_9'];
        $admin = $this->admin();

        $this->actingAs($admin)->post(route('dashboard.orders.cancel', $order), ['reason' => 'Închidem mai devreme.']);
        $this->actingAs($admin)->post(route('dashboard.orders.cancel', $order), ['reason' => 'Al doilea click.']);

        $order->refresh();
        $this->assertSame(OrderStatus::Cancelled, $order->status);
        $this->assertSame('Închidem mai devreme.', $order->cancellation_reason);
        $this->assertNotNull($order->refunded_at);

        $refunds = array_values(array_filter($this->stripeRequests, fn ($r) => str_contains($r['url'], '/v1/refunds')));
        $this->assertCount(1, $refunds);
        $this->assertSame('pi_9', $refunds[0]['params']['payment_intent']);
        $this->assertContains("Idempotency-Key: osu-order-{$order->id}-refund", $refunds[0]['headers']);

        Mail::assertQueuedCount(1);
        (new CustomerOrderCancelledMail($order))->assertSeeInHtml('Am returnat 25,00 RON');
    }

    public function test_a_failed_refund_leaves_the_order_as_it_was(): void
    {
        $order = $this->paidCardOrder();
        $this->stripeStatus = 400;
        $this->stripeResponse = ['error' => ['type' => 'invalid_request_error', 'message' => 'No such payment']];

        $this->actingAs($this->admin())
            ->post(route('dashboard.orders.cancel', $order), ['reason' => 'Închidem mai devreme.'])
            ->assertRedirect()
            ->assertSessionHas('error');

        $order->refresh();
        $this->assertSame(OrderStatus::Placed, $order->status);
        $this->assertNull($order->refunded_at);
        $this->assertNull($order->cancellation_reason);
        Mail::assertNothingQueued();
    }

    public function test_a_finished_order_can_no_longer_be_cancelled(): void
    {
        $order = $this->placedOrder();
        $order->update(['status' => OrderStatus::Completed, 'completed_at' => now()]);

        $this->actingAs($this->admin())
            ->post(route('dashboard.orders.cancel', $order), ['reason' => 'Prea târziu.']);

        $this->assertSame(OrderStatus::Completed, $order->fresh()->status);
        Mail::assertNothingQueued();
    }

    public function test_stopped_orders_are_refused_with_the_reason_until_started_again(): void
    {
        $product = $this->product();
        $admin = $this->admin();

        $this->actingAs($admin)->post(route('dashboard.orders.pause'), ['reason' => 'Revenim pe 4 ianuarie.', 'allows_pickup' => false]);

        $message = 'Momentan nu preluăm comenzi online. Revenim pe 4 ianuarie.';
        $this->postJson('/place-cash-order', $this->payload($product))->assertStatus(422)->assertJson(['error' => $message]);
        $this->postJson('/place-cash-order', $this->payload($product, ['deliveryType' => 'ridicare']))->assertStatus(422);
        $this->postJson('/create-checkout-session', $this->payload($product))->assertStatus(422)->assertJson(['error' => $message]);
        $this->assertSame(0, Order::count());
        $this->assertSame([], $this->stripeRequests);
        Mail::assertNothingQueued();

        $this->get('/magazin')->assertInertia(fn ($page) => $page->where('pause.reason', 'Revenim pe 4 ianuarie.'));
        $this->get(route('dashboard.orders'))->assertInertia(fn ($page) => $page
            ->component('Dashboard/Orders', false)
            ->where('pause.reason', 'Revenim pe 4 ianuarie.'));

        $this->post(route('dashboard.orders.resume'));

        $this->get('/magazin')->assertInertia(fn ($page) => $page->where('pause', null));
        $this->postJson('/place-cash-order', $this->payload($product))->assertOk();
    }

    public function test_the_reason_is_optional_and_can_change_while_orders_are_stopped(): void
    {
        $admin = $this->admin();

        $this->actingAs($admin)->post(route('dashboard.orders.pause'), ['reason' => '', 'allows_pickup' => false])->assertSessionHasNoErrors();
        $this->assertNull(OrderPause::current()->reason);
        $this->assertSame('Momentan nu preluăm comenzi online.', OrderPause::current()->customerMessage());

        $this->post(route('dashboard.orders.pause'), ['reason' => 'Nu mai avem aluat.', 'allows_pickup' => false]);
        $this->assertSame('Nu mai avem aluat.', OrderPause::sole()->reason);
        $this->assertSame($admin->id, OrderPause::sole()->paused_by);
    }

    public function test_stopping_only_the_deliveries_still_takes_pickup_orders(): void
    {
        $product = $this->product();

        $this->actingAs($this->admin())->post(route('dashboard.orders.pause'), [
            'reason' => 'Revenim pe 4 ianuarie.',
            'allows_pickup' => true,
        ]);

        $this->get('/magazin')->assertInertia(fn ($page) => $page->where('pause.allows_pickup', true));
        $refused = ['error' => 'Momentan nu facem livrări, dar poți comanda cu ridicare. Revenim pe 4 ianuarie.'];
        $this->postJson('/place-cash-order', $this->payload($product))->assertStatus(422)->assertJson($refused);
        $this->postJson('/create-checkout-session', $this->payload($product))->assertStatus(422)->assertJson($refused);

        $this->postJson('/place-cash-order', $this->payload($product, ['deliveryType' => 'ridicare']))->assertOk();
        $this->assertSame('ridicare', Order::sole()->delivery_type);
    }

    public function test_stopped_orders_leave_the_cozonaci_on_their_own_schedule(): void
    {
        OrderPause::create(['reason' => 'Doar cozonaci.']);

        $this->postJson('/place-cash-order', $this->cozonacOrder())->assertOk();
    }

    public function test_only_staff_can_stop_or_start_the_orders(): void
    {
        $this->post(route('dashboard.orders.pause'))->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->post(route('dashboard.orders.pause'));
        $this->assertNull(OrderPause::current());

        OrderPause::create();
        $this->post(route('dashboard.orders.resume'));
        $this->assertNotNull(OrderPause::current());
    }

    private function admin(): User
    {
        return User::factory()->create(['is_admin' => true]);
    }

    private function advance(User $admin, Order $order, OrderStatus $from)
    {
        return $this->actingAs($admin)
            ->post(route('dashboard.orders.advance', $order), ['from' => $from->value]);
    }

    private function move(User $admin, Order $order, OrderStatus $from, OrderStatus $to)
    {
        return $this->actingAs($admin)
            ->post(route('dashboard.orders.move', $order), ['from' => $from->value, 'to' => $to->value]);
    }

    private function cozonacBoardOrder(string $date, array $items): Order
    {
        $order = $this->placedOrder();
        $order->update(['is_cozonac' => true, 'scheduled_date' => $date, 'items' => $items]);

        return $order;
    }

    private function paidCardOrder(): Order
    {
        $order = $this->placedOrder();
        $order->update(['payment_method' => 'card', 'stripe_session_id' => 'cs_test_9']);

        return $order;
    }
}
