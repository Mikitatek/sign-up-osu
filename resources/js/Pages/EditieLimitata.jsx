// resources/js/Pages/EditieLimitata.jsx — Cozonacii lui Oșu de Crăciun
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { loadStripe } from "@stripe/stripe-js";
import SiteLayout from "@/Layouts/SiteLayout";
import { Link } from "@inertiajs/react";
import CartDrawer, { rememberedContact } from "@/Components/Shop/CartDrawer";
import VisitAndContact from "@/Components/Shop/VisitAndContact";
import {
    AddedToast,
    OrderPlaced,
    FolkBand,
    FolkStar,
    ICONS,
    Icon,
    STORE,
    Snowfall,
    lei,
} from "@/Components/Shop/ui";
import {
    BUNDLE_PRODUCT,
    COZONAC_CART_KEY,
    COZONAC_PRODUCTS,
    DELIVERY_DAYS,
    DELIVERY_DAYS_TEXT,
    KURTOS_CART_KEY,
    SELLABLE_IDS,
    WEEKDAYS,
    cozonacSchedule,
    groupedDays,
} from "@/Components/Shop/cozonaci";

const DELIVERY_CITIES =
    "Brașov, Ghimbav, Cristian, Sânpetru, Stupini și Hărman";

// Romanian: "5 zile", but "20 de zile"
const zile = (n) => `${n}${n % 100 >= 20 || n % 100 === 0 ? " de" : ""} zile`;

function daysUntilChristmas(now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const christmas = new Date(now.getFullYear(), 11, 25);
    return Math.round((christmas - today) / 86400000);
}

function scrollToId(id) {
    const target = document.getElementById(id);
    if (!target) return;
    const top = target.getBoundingClientRect().top + window.scrollY - 110;
    window.scrollTo({ top, behavior: "smooth" });
}

function BundleArt({ className = "" }) {
    const placement = [
        { left: "0%", top: "2%", rotate: -8 },
        { right: "0%", top: "0%", rotate: 7 },
        { left: "6%", bottom: "0%", rotate: -3 },
        { right: "4%", bottom: "3%", rotate: 5 },
    ];
    return (
        <div className={`relative ${className}`}>
            {COZONAC_PRODUCTS.map((p, i) => {
                const { rotate, ...pos } = placement[i];
                return (
                    <img
                        key={p.id}
                        src={p.image}
                        alt=""
                        loading="lazy"
                        className="absolute w-[56%] drop-shadow-[0_14px_14px_rgba(40,20,5,0.35)]"
                        style={{ ...pos, transform: `rotate(${rotate}deg)` }}
                    />
                );
            })}
        </div>
    );
}

const CART_KEY = COZONAC_CART_KEY;
const ASAP = "La orice oră";

export default function EditieLimitata() {
    // Delivery only on a few fixed days; pickup any day until 30 December.
    // Either way, at least 2 days ahead: the cozonaci are baked to order.
    const today = new Date();
    const schedule = cozonacSchedule(today);
    const minOrderDate = schedule.earliest;
    const maxOrderDate = schedule.lastDay;
    const deliveryDates = schedule.deliveryDays.map((d) => d.value);
    const canStillOrder = schedule.open;
    const canDeliver = deliveryDates.length > 0;
    const daysToChristmas = daysUntilChristmas(today);
    const fmt = (d) => d.split("-").reverse().join(".");

    const [cartItems, setCartItems] = useState([]);
    const [kurtosCount, setKurtosCount] = useState(0);
    const [isCartOpen, setIsCartOpen] = useState(false);

    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedWeight, setSelectedWeight] = useState(null);
    const [isAnimatingOut, setIsAnimatingOut] = useState(false);

    const [addedToast, setAddedToast] = useState(null);
    const [orderPlaced, setOrderPlaced] = useState(false);
    const toastTimer = useRef(null);

    const [formData, setFormData] = useState(() => ({
        name: "",
        phone: "",
        email: "",
        street: "",
        apartment: "",
        staircase: "",
        floor: "",
        city: "",
        ...rememberedContact(),
        deliveryType: canDeliver ? "livrare" : "ridicare",
        paymentMethod: "card",
        notes: "",
        scheduledDate: deliveryDates[0] ?? minOrderDate,
        scheduledTime: ASAP,
    }));
    const [checkoutError, setCheckoutError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [captchaToken, setCaptchaToken] = useState(null);
    const captchaRef = useRef(null);
    const placingOrder = useRef(false);

    const stripePromise = useMemo(
        () =>
            loadStripe(
                import.meta.env.VITE_STRIPE_KEY ??
                    "pk_live_51RWwVcGrsyEky6rcB0YtwifR8JwxQenPKJx1YS0iYlsZTGJiywebGqnJlZdBl1c9f1j5FD48FGLx974zydC2fUjc00WYdqKaNi",
            ),
        [],
    );

    // ----- LocalStorage (separate cart) -----
    useEffect(() => {
        const saved = localStorage.getItem(CART_KEY);
        // drop cozonaci from past seasons that can no longer be ordered
        if (saved)
            setCartItems(
                JSON.parse(saved)
                    .filter((i) => SELLABLE_IDS.has(i.id))
                    .map((i) => {
                        // prices and pictures follow the current lineup
                        const p = [...COZONAC_PRODUCTS, BUNDLE_PRODUCT].find(
                            (x) => x.id === i.id,
                        );
                        return {
                            ...i,
                            name: p.name,
                            price: p.basePrice,
                            image: p.image,
                        };
                    }),
            );
    }, []);
    useEffect(() => {
        localStorage.setItem(CART_KEY, JSON.stringify(cartItems));
    }, [cartItems]);
    useEffect(() => {
        const kurtos = JSON.parse(
            localStorage.getItem(KURTOS_CART_KEY) || "[]",
        );
        setKurtosCount(kurtos.reduce((n, i) => n + (i.qty || 0), 0));
    }, []);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    // a delivery can only be on one of the delivery days
    useEffect(() => {
        if (
            formData.deliveryType === "livrare" &&
            !deliveryDates.includes(formData.scheduledDate)
        ) {
            setFormData((f) => ({
                ...f,
                scheduledDate: deliveryDates[0] ?? minOrderDate,
            }));
        }
    }, [formData.deliveryType]); // eslint-disable-line react-hooks/exhaustive-deps

    // "Comandă" on the home page lands here with ?adauga=<slug>
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const slug = params.get("adauga");
        const product = [...COZONAC_PRODUCTS, BUNDLE_PRODUCT].find(
            (p) => p.id === slug,
        );
        if (params.has("adauga") || params.has("cos")) {
            window.history.replaceState(null, "", window.location.pathname);
        }
        if (product) {
            addProductToCart(product, null, { quiet: true });
            setIsCartOpen(true);
        } else if (params.has("cos")) {
            setIsCartOpen(true);
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const block = selectedProduct !== null || isCartOpen;
        document.body.style.overflow = block ? "hidden" : "auto";
        return () => (document.body.style.overflow = "auto");
    }, [selectedProduct, isCartOpen]);

    // ----- Helpers -----
    const priceFor = (product, weightKey) => {
        const weight =
            product.weights?.find((w) => w.key === weightKey) ??
            product.weights?.[0];
        return product.basePrice + (weight?.priceDelta ?? 0);
    };

    const openModal = (product) => {
        setSelectedProduct(product);
        setIsAnimatingOut(false);
        setSelectedWeight(product.weights?.[0]?.key ?? null);
    };
    const handleClose = () => {
        setIsAnimatingOut(true);
        setTimeout(() => {
            setSelectedProduct(null);
            setSelectedWeight(null);
        }, 300);
    };

    const addProductToCart = (product, weightKey, { quiet = false } = {}) => {
        const weight =
            product.weights?.find((w) => w.key === weightKey) ??
            product.weights?.[0];
        const price = priceFor(product, weight?.key);
        const cartKey = `${product.id}-novar-${weight?.key || "now"}`;

        setCartItems((prev) => {
            const existing = prev.find((i) => i.cartKey === cartKey);
            if (existing) {
                return prev.map((i) =>
                    i.cartKey === cartKey ? { ...i, qty: i.qty + 1 } : i,
                );
            }
            return [
                ...prev,
                {
                    id: product.id,
                    name: product.name,
                    image: product.image,
                    option: weight?.label ?? "",
                    cartKey,
                    qty: 1,
                    price,
                },
            ];
        });

        if (quiet) return;
        clearTimeout(toastTimer.current);
        setAddedToast(product.title);
        toastTimer.current = setTimeout(() => setAddedToast(null), 3500);
    };

    const addToCart = () => {
        if (!selectedProduct) return;
        addProductToCart(selectedProduct, selectedWeight);
        handleClose();
    };

    const openCart = () => {
        setAddedToast(null);
        setIsCartOpen(true);
    };
    const closeCart = useCallback(() => {
        setIsCartOpen(false);
        setCaptchaToken(null);
    }, []);

    const updateQuantity = (cartKey, delta) =>
        setCartItems((prev) =>
            prev
                .map((i) =>
                    i.cartKey === cartKey ? { ...i, qty: i.qty + delta } : i,
                )
                .filter((i) => i.qty > 0),
        );

    // ----- totals (a preview; the server recomputes them) -----
    const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const isPickup = formData.deliveryType === "ridicare";
    const transportFee = 0; // livrarea cozonacilor e gratuită
    const total = subtotal + transportFee;
    const totalItemCount = cartItems.reduce((s, i) => s + i.qty, 0);

    // ----- Checkout: card only, priced on the server -----
    const handleCheckout = async () => {
        setCheckoutError("");
        if (!captchaToken) {
            setCheckoutError("Te rugăm să confirmi că nu ești robot.");
            return;
        }
        const date = formData.scheduledDate || minOrderDate;
        if (
            formData.deliveryType === "livrare" &&
            !deliveryDates.includes(date)
        ) {
            setCheckoutError(
                `Livrăm cozonacii doar pe ${DELIVERY_DAYS_TEXT}. Alege una dintre zilele de mai sus.`,
            );
            return;
        }
        if (date < minOrderDate || date > maxOrderDate) {
            setCheckoutError(
                `Poți veni după cozonaci în orice zi între ${fmt(minOrderDate)} și ${fmt(maxOrderDate)}.`,
            );
            return;
        }

        // Al doilea click ar refolosi tokenul și ar fi refuzat.
        if (placingOrder.current) return;
        placingOrder.current = true;
        setSubmitting(true);

        const payOnline = formData.paymentMethod === "card";
        const fail = (message) => {
            captchaRef.current?.reset();
            setCaptchaToken(null);
            setCheckoutError(
                message ||
                    (payOnline
                        ? "Nu am putut porni plata. Te rugăm să încerci din nou."
                        : "Nu am putut trimite comanda. Te rugăm să încerci din nou."),
            );
        };

        try {
            const url = payOnline
                ? "/create-checkout-session"
                : "/place-cash-order"; // ramburs: plătește la livrare
            const response = await fetch(url, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-CSRF-TOKEN": document
                        .querySelector('meta[name="csrf-token"]')
                        .getAttribute("content"),
                },
                body: JSON.stringify({
                    // Gramajul e fix, deci nu e o opțiune prețuită pe server.
                    items: cartItems.map((item) => ({
                        product_id: item.id,
                        option: "-",
                        quantity: item.qty,
                    })),
                    context: "editie-limitata",
                    // ziua contează, ora nu: îi aducem în ziua aleasă
                    orderData: {
                        ...formData,
                        scheduledDate: date,
                        scheduledTime: ASAP,
                    },
                    recaptchaToken: captchaToken,
                }),
            });

            const session = await response.json().catch(() => ({}));
            if (!payOnline) {
                if (response.ok) {
                    localStorage.removeItem(CART_KEY);
                    setCartItems([]);
                    setIsCartOpen(false);
                    setOrderPlaced(true);
                    setTimeout(() => setOrderPlaced(false), 6000);
                } else {
                    fail(session.error);
                }
            } else if (session.id) {
                // the success page empties this cart once Stripe confirms
                localStorage.setItem("osu_paying_cart", CART_KEY);
                const stripe = await stripePromise;
                await stripe.redirectToCheckout({ sessionId: session.id });
            } else {
                fail(session.error);
            }
        } catch (error) {
            console.error("Checkout error:", error);
            fail();
        } finally {
            placingOrder.current = false;
            setSubmitting(false);
        }
    };

    const savings = BUNDLE_PRODUCT.originalPrice - BUNDLE_PRODUCT.basePrice;

    return (
        <SiteLayout
            totalItemCount={totalItemCount}
            subtotal={subtotal}
            setIsCartOpen={openCart}
        >
            <main className="max-w-6xl mx-auto py-10 md:px-6 pt-[120px] md:pt-[130px]">
                {/* what is ordered here, and where the rest is */}
                <div className="mx-4 mb-4 flex flex-col gap-3 rounded-2xl bg-[#fdecea] p-3 ring-1 ring-[#f6c6c1] sm:flex-row sm:items-center md:mx-0">
                    <div className="flex flex-1 items-center gap-3">
                        <img
                            src="/img/cozonaci-pachet.webp"
                            alt=""
                            className="h-12 w-12 shrink-0 object-contain"
                        />
                        <p className="text-sm leading-snug text-gray-700 md:text-base">
                            <strong className="block text-[#c22d22]">
                                Aici comanzi cozonaci de Crăciun
                            </strong>
                            Se livrează doar pe {DELIVERY_DAYS_TEXT}.
                            {kurtosCount > 0 && (
                                <span className="mt-1 block text-xs text-gray-500">
                                    Kurtosii și langoșii din celălalt coș rămân
                                    acolo, se comandă separat.
                                </span>
                            )}
                        </p>
                    </div>
                    <Link
                        href="/magazin#meniu"
                        className="flex items-center justify-center gap-2 rounded-full bg-[#194039] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#245a50]"
                    >
                        Vrei kurtos sau langoși? Meniul zilnic
                        <Icon
                            d={ICONS.arrow}
                            className="h-4 w-4"
                            strokeWidth={2}
                        />
                    </Link>
                </div>

                {/* ---------------- HERO ---------------- */}
                <section className="relative overflow-hidden md:rounded-3xl bg-[#194039] text-[#fbf5ea] shadow-xl">
                    {/* warm glow behind the cozonaci */}
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_75%,rgba(255,196,110,0.28),transparent_60%),radial-gradient(ellipse_at_15%_10%,rgba(242,71,56,0.18),transparent_45%),radial-gradient(ellipse_at_90%_15%,rgba(255,255,255,0.08),transparent_40%)]"
                    />
                    <Snowfall />
                    <FolkBand
                        id="folk-hero-top"
                        className="relative opacity-90"
                    />

                    <FolkStar className="cozo-twinkle absolute left-4 top-10 w-6 h-6 md:left-10 md:top-14 md:w-8 md:h-8 text-[#f24738]" />
                    <FolkStar
                        className="cozo-twinkle absolute right-5 top-16 w-5 h-5 md:right-12 md:top-12 md:w-7 md:h-7 text-[#f6ead2]"
                        style={{ animationDelay: "1.2s" }}
                    />
                    <FolkStar
                        className="cozo-twinkle absolute left-[12%] top-[46%] w-4 h-4 text-[#f6ead2] hidden md:block"
                        style={{ animationDelay: "0.6s" }}
                    />
                    <FolkStar
                        className="cozo-twinkle absolute right-[10%] top-[44%] w-5 h-5 text-[#f24738] hidden md:block"
                        style={{ animationDelay: "1.8s" }}
                    />

                    <div className="relative px-5 pt-8 md:pt-12 text-center">
                        <span className="inline-flex items-center gap-2 rounded-full bg-[#f24738] px-4 py-1.5 text-xs md:text-sm font-bold uppercase tracking-wider text-white shadow-lg">
                            <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                            </span>
                            Comenzile au început!
                        </span>

                        <h1 className="mt-5 text-4xl sm:text-5xl md:text-6xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_3px_0_rgba(0,0,0,0.25)]">
                            Cozonacii lui Oșu
                            <span className="block text-[#ffcf7a]">
                                de Crăciun
                            </span>
                        </h1>

                        <p className="mt-4 max-w-xl mx-auto text-sm md:text-lg text-[#fbf5ea]/85">
                            Patru cozonaci artizanali, frământați ca acasă și{" "}
                            <strong className="text-white">
                                toți înveliți în ciocolată
                            </strong>
                            . Alege-ți preferatul sau ia-i pe toți patru.
                        </p>

                        {(daysToChristmas >= 0 || canStillOrder) && (
                            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs md:text-sm font-bold">
                                {daysToChristmas > 1 && (
                                    <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/20 backdrop-blur-sm">
                                        🎄 Mai sunt {zile(daysToChristmas)} până
                                        la Crăciun
                                    </span>
                                )}
                                {daysToChristmas === 1 && (
                                    <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/20">
                                        🎄 Mâine e Crăciunul!
                                    </span>
                                )}
                                {daysToChristmas === 0 && (
                                    <span className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/20">
                                        🎄 Crăciun fericit!
                                    </span>
                                )}
                                <span className="rounded-full bg-[#ffcf7a] px-3 py-1.5 text-[#194039]">
                                    {canStillOrder
                                        ? `🚚 Livrare gratuită pe ${DELIVERY_DAYS_TEXT}`
                                        : "Comenzile de cozonaci s-au încheiat pentru anul acesta"}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* the four cozonaci */}
                    <div className="relative mt-6 md:mt-4 grid grid-cols-2 md:grid-cols-4 gap-x-2 gap-y-4 px-3 md:px-8">
                        {COZONAC_PRODUCTS.map((p, i) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => openModal(p)}
                                className="group relative flex flex-col items-center focus:outline-none"
                                aria-label={`Vezi ${p.title}`}
                            >
                                <div
                                    className="cozo-float w-full"
                                    style={{
                                        animationDelay: `${i * 0.7}s`,
                                        "--tilt": `${i % 2 ? 2 : -2}deg`,
                                    }}
                                >
                                    <img
                                        src={p.image}
                                        alt={p.title}
                                        className="mx-auto w-full max-w-[240px] drop-shadow-[0_22px_18px_rgba(0,0,0,0.45)] transition duration-300 group-hover:scale-105 group-focus-visible:scale-105"
                                    />
                                </div>
                                <span
                                    className={`-mt-3 md:-mt-2 relative z-10 rounded-full bg-[#fbf5ea] px-3 py-1 text-xs md:text-sm font-bold text-[#194039] shadow-md ring-2 ring-[#f24738]/70 transition group-hover:bg-white ${
                                        i % 2 ? "rotate-2" : "-rotate-2"
                                    }`}
                                >
                                    {p.label}
                                </span>
                            </button>
                        ))}
                    </div>

                    {/* price ribbon + CTAs */}
                    <div className="relative mt-8 flex flex-col items-center gap-4 px-5 pb-10">
                        <div className="flex items-center gap-4 rounded-2xl bg-[#f24738] px-6 py-3 text-white shadow-2xl ring-4 ring-white/15">
                            <FolkStar className="hidden sm:block w-6 h-6 text-white/80" />
                            <span className="text-4xl md:text-5xl font-bold leading-none">
                                {lei(COZONAC_PRODUCTS[0].basePrice)}
                            </span>
                            <span className="border-l border-white/40 pl-4 text-left text-xs md:text-sm leading-tight">
                                750 g
                                <br />
                                bucata
                            </span>
                            <FolkStar className="hidden sm:block w-6 h-6 text-white/80" />
                        </div>

                        <div className="flex flex-col sm:flex-row items-center gap-3">
                            <button
                                type="button"
                                onClick={() => scrollToId("cozonac")}
                                className="cozo-shine rounded-full bg-[#fbf5ea] px-7 py-3 font-bold text-[#194039] shadow-lg transition hover:bg-white hover:scale-[1.03]"
                            >
                                Comandă acum
                            </button>
                            <button
                                type="button"
                                onClick={() => scrollToId("pachet")}
                                className="rounded-full px-6 py-3 font-bold text-[#fbf5ea] ring-2 ring-[#fbf5ea]/60 transition hover:bg-white/10"
                            >
                                Pachetul de 4 · {lei(BUNDLE_PRODUCT.basePrice)}
                            </button>
                        </div>
                    </div>

                    <FolkBand
                        id="folk-hero-bottom"
                        className="relative opacity-90"
                    />
                </section>

                {/* ---------------- WHEN ---------------- */}
                <section id="zile" className="mt-8 px-4 md:px-0 scroll-mt-32">
                    <div className="rounded-3xl bg-[#fbf5ea] p-5 ring-1 ring-[#eadfc9] md:p-8">
                        <h2 className="text-center text-2xl font-bold text-[#194039] md:text-3xl">
                            Când primești cozonacii
                        </h2>
                        <p className="mx-auto mt-2 max-w-2xl text-center text-gray-700 md:text-lg">
                            <strong>Livrarea e gratuită</strong>, dar o facem
                            doar în zilele de mai jos. Comanzi cu cel puțin 2
                            zile înainte și alegi ziua în coș.
                        </p>

                        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                            {["Înainte de Crăciun", "Înainte de Revelion"].map(
                                (group) => (
                                    <div
                                        key={group}
                                        className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#eadfc9]"
                                    >
                                        <p className="flex items-center gap-2 font-bold text-[#194039]">
                                            <Icon
                                                d={ICONS.truck}
                                                className="h-5 w-5 text-[#f24738]"
                                            />
                                            Livrare {group.toLowerCase()}
                                        </p>
                                        <div className="mt-3 flex gap-2">
                                            {DELIVERY_DAYS.filter(
                                                (d) => d.group === group,
                                            ).map((d) => {
                                                const value = `${today.getFullYear()}-12-${d.day}`;
                                                const ok =
                                                    deliveryDates.includes(
                                                        value,
                                                    );
                                                const date = new Date(
                                                    today.getFullYear(),
                                                    d.month,
                                                    d.day,
                                                );
                                                return (
                                                    <div
                                                        key={d.day}
                                                        className={`flex-1 rounded-xl px-2 py-2 text-center ${ok ? "bg-[#194039] text-white" : "bg-gray-100 text-gray-400 line-through"}`}
                                                    >
                                                        <span className="block text-xs">
                                                            {
                                                                WEEKDAYS[
                                                                    date.getDay()
                                                                ]
                                                            }
                                                        </span>
                                                        <span className="block text-2xl font-bold leading-tight">
                                                            {d.day}
                                                        </span>
                                                        <span className="block text-xs">
                                                            dec.
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ),
                            )}
                            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-[#eadfc9]">
                                <p className="flex items-center gap-2 font-bold text-[#194039]">
                                    <Icon
                                        d={ICONS.store}
                                        className="h-5 w-5 text-[#f24738]"
                                    />
                                    Sau vii tu după ei
                                </p>
                                <p className="mt-3 text-sm text-gray-700">
                                    <strong>{STORE.place}</strong>
                                    <br />
                                    {STORE.street}, {STORE.city}
                                    <br />
                                    în orice zi până pe 30 decembrie,
                                    <br />
                                    între {STORE.hours}
                                </p>
                            </div>
                        </div>
                        <p className="mt-4 text-center text-sm text-gray-500">
                            Livrăm în {DELIVERY_CITIES}.
                        </p>
                    </div>
                </section>

                {/* ---------------- THE FOUR ---------------- */}
                <section id="cozonac" className="mt-14 px-4 md:px-0">
                    <div className="text-center mb-8">
                        <p className="flex items-center justify-center gap-2 text-sm font-bold uppercase tracking-widest text-[#f24738]">
                            <FolkStar className="w-4 h-4" />
                            Ediția de Crăciun
                            <FolkStar className="w-4 h-4" />
                        </p>
                        <h2 className="mt-2 text-3xl md:text-4xl font-bold text-[#194039]">
                            Alege-ți cozonacul
                        </h2>
                        <p className="mt-2 text-gray-600">
                            Toți au 750 g, sunt făcuți în casă și{" "}
                            <strong>înveliți în ciocolată</strong>.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {COZONAC_PRODUCTS.map((p, i) => (
                            <article
                                key={p.id}
                                onClick={() => openModal(p)}
                                className="group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-[#eadfc9] shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl"
                            >
                                <div className="relative aspect-[4/3] bg-[radial-gradient(circle_at_50%_60%,#ffffff_0%,#f6ead2_75%)]">
                                    <img
                                        src={p.image}
                                        alt={p.title}
                                        loading="lazy"
                                        className={`absolute inset-0 m-auto w-[74%] drop-shadow-[0_16px_14px_rgba(70,35,10,0.28)] transition duration-500 group-hover:scale-[1.06] ${
                                            i % 2
                                                ? "group-hover:rotate-2"
                                                : "group-hover:-rotate-2"
                                        }`}
                                    />
                                    <span
                                        className={`absolute left-3 top-3 -rotate-3 rounded-full px-3 py-1 text-xs font-bold text-white shadow ${p.accent}`}
                                    >
                                        {p.label}
                                    </span>
                                </div>

                                <div className="flex flex-1 flex-col p-5">
                                    <h3 className="text-lg font-bold leading-snug text-[#194039]">
                                        {p.title}
                                    </h3>
                                    <p className="mt-1 text-sm text-gray-600">
                                        {p.tagline}
                                    </p>
                                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
                                        <span className="rounded-full bg-[#194039]/10 px-2 py-0.5 text-[#194039]">
                                            {p.gramaj}
                                        </span>
                                        <span className="rounded-full bg-amber-900/10 px-2 py-0.5 text-amber-900">
                                            Învelit în ciocolată
                                        </span>
                                    </div>

                                    <div className="mt-auto flex items-end justify-between gap-2 pt-5">
                                        <span className="whitespace-nowrap text-2xl lg:text-xl xl:text-2xl font-bold text-[#194039]">
                                            {lei(p.basePrice)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                addProductToCart(p);
                                            }}
                                            className="flex items-center gap-1.5 rounded-full bg-[#194039] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#f24738] active:scale-95"
                                        >
                                            <Icon
                                                d={ICONS.cart}
                                                className="w-4 h-4"
                                            />
                                            Adaugă
                                        </button>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>

                {/* ---------------- THE PACK OF 4 ---------------- */}
                <section id="pachet" className="mt-14 px-4 md:px-0">
                    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#f24738] via-[#d9352a] to-[#a8231a] text-white shadow-xl">
                        <FolkBand id="folk-pack" className="opacity-70" />
                        <FolkStar className="cozo-twinkle absolute right-6 top-8 w-7 h-7 text-white/70" />
                        <FolkStar
                            className="cozo-twinkle absolute left-6 bottom-8 w-5 h-5 text-[#ffcf7a] hidden md:block"
                            style={{ animationDelay: "1s" }}
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 items-center gap-6 p-6 md:p-10">
                            <button
                                type="button"
                                onClick={() => openModal(BUNDLE_PRODUCT)}
                                className="relative mx-auto w-full max-w-[420px] focus:outline-none"
                                aria-label="Vezi pachetul de 4"
                            >
                                <div className="absolute inset-[8%] rounded-full bg-[#fbf5ea]/95 shadow-inner" />
                                <BundleArt className="relative aspect-square transition duration-500 hover:scale-[1.03]" />
                            </button>

                            <div>
                                <span className="inline-block rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#d9352a]">
                                    Cadoul perfect
                                </span>
                                <h2 className="mt-3 text-3xl md:text-4xl font-bold leading-tight">
                                    Toți 4 cozonacii, într-un singur pachet
                                </h2>
                                <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-sm md:text-base">
                                    {COZONAC_PRODUCTS.map((p) => (
                                        <li
                                            key={p.id}
                                            className="flex items-center gap-2"
                                        >
                                            <Icon
                                                d={ICONS.check}
                                                className="w-5 h-5 shrink-0 text-[#ffcf7a]"
                                            />
                                            {p.label}
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-3 text-sm text-white/85">
                                    {BUNDLE_PRODUCT.gramaj} · toți înveliți în
                                    ciocolată · transport gratuit
                                </p>

                                <div className="mt-5 flex flex-wrap items-end gap-3">
                                    <span className="text-lg text-white/70 line-through">
                                        {lei(BUNDLE_PRODUCT.originalPrice)}
                                    </span>
                                    <span className="text-4xl md:text-5xl font-bold leading-none">
                                        {lei(BUNDLE_PRODUCT.basePrice)}
                                    </span>
                                    <span className="rounded-full bg-[#ffcf7a] px-3 py-1 text-xs font-bold text-[#7a1d14]">
                                        Economisești {lei(savings)}
                                    </span>
                                </div>

                                <button
                                    type="button"
                                    onClick={() =>
                                        addProductToCart(BUNDLE_PRODUCT)
                                    }
                                    className="cozo-shine mt-6 flex items-center gap-2 rounded-full bg-white px-7 py-3 font-bold text-[#c22d22] shadow-lg transition hover:scale-[1.03] active:scale-95"
                                >
                                    <Icon d={ICONS.cart} className="w-5 h-5" />
                                    Adaugă pachetul în coș
                                </button>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            <VisitAndContact />

            {/* Product modal */}
            {selectedProduct && (
                <div
                    className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
                    onClick={handleClose}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-2xl transform transition duration-300 ease-out ${
                            isAnimatingOut
                                ? "animate-fadeOut"
                                : "animate-fadeIn"
                        }`}
                    >
                        <button
                            onClick={handleClose}
                            aria-label="Închide"
                            className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-2xl text-gray-500 shadow hover:text-black"
                        >
                            &times;
                        </button>

                        <div className="relative bg-[radial-gradient(circle_at_50%_60%,#ffffff_0%,#f3e4c6_80%)] px-6 pt-8 pb-4">
                            {selectedProduct.isBundle ? (
                                <BundleArt className="mx-auto aspect-square w-60" />
                            ) : (
                                <img
                                    src={selectedProduct.image}
                                    alt={selectedProduct.title}
                                    className="mx-auto h-56 object-contain drop-shadow-[0_16px_14px_rgba(70,35,10,0.3)]"
                                />
                            )}
                            <span
                                className={`absolute left-4 top-4 -rotate-3 rounded-full px-3 py-1 text-xs font-bold text-white shadow ${selectedProduct.accent}`}
                            >
                                {selectedProduct.label}
                            </span>
                        </div>

                        <div className="p-6">
                            <h3 className="text-2xl font-bold leading-tight text-[#194039]">
                                {selectedProduct.title}
                            </h3>
                            <p className="mt-2 text-gray-700">
                                {selectedProduct.tagline}
                            </p>
                            <p className="mt-3 text-xs leading-relaxed text-gray-500">
                                {selectedProduct.description}
                            </p>

                            <div className="mt-4 flex flex-wrap gap-2">
                                {selectedProduct.weights?.map((w) => (
                                    <button
                                        key={w.key}
                                        type="button"
                                        onClick={() => setSelectedWeight(w.key)}
                                        className={`rounded-full px-3 py-1 text-sm font-bold ring-1 transition ${
                                            selectedWeight === w.key
                                                ? "bg-[#194039] text-white ring-[#194039]"
                                                : "bg-white text-[#194039] ring-gray-300"
                                        }`}
                                    >
                                        {w.label}
                                    </button>
                                ))}
                                <span className="rounded-full bg-amber-900/10 px-3 py-1 text-sm font-bold text-amber-900">
                                    Învelit în ciocolată
                                </span>
                            </div>

                            <p className="mt-5 mb-4 flex items-baseline gap-3">
                                {selectedProduct.originalPrice && (
                                    <span className="text-gray-500 line-through">
                                        {lei(selectedProduct.originalPrice)}
                                    </span>
                                )}
                                <span className="text-3xl font-bold text-[#f24738]">
                                    {lei(
                                        priceFor(
                                            selectedProduct,
                                            selectedWeight,
                                        ),
                                    )}
                                </span>
                            </p>

                            <button
                                onClick={addToCart}
                                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#194039] py-3 font-bold text-white transition hover:bg-[#f24738] active:scale-[0.98]"
                            >
                                <Icon d={ICONS.cart} className="w-5 h-5" />
                                Adaugă în coș
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <AddedToast text={addedToast} onOpenCart={openCart} />
            <OrderPlaced show={orderPlaced} />

            <CartDrawer
                open={isCartOpen}
                onClose={closeCart}
                items={cartItems}
                onQuantity={updateQuantity}
                subtotal={subtotal}
                transportFee={transportFee}
                total={total}
                title="Coșul de cozonaci"
                formData={formData}
                setFormData={setFormData}
                allowPickup
                paymentMethods={["card", "cash"]}
                cashLabel="Ramburs"
                schedule={{
                    minDate: minOrderDate,
                    maxDate: maxOrderDate,
                    asapLabel: ASAP,
                    dayOptions: (type) =>
                        type === "livrare"
                            ? groupedDays(schedule.deliveryDays)
                            : null,
                    hint: isPickup
                        ? `Vii după ei la ${STORE.place}, ${STORE.street}, în orice zi până pe 30 decembrie, între ${STORE.hours}.`
                        : `Livrarea e gratuită. Livrăm doar pe ${DELIVERY_DAYS_TEXT}.`,
                }}
                notice={
                    canStillOrder
                        ? ""
                        : "Comenzile online de cozonaci s-au încheiat pentru anul acesta."
                }
                blocked={!canStillOrder}
                error={checkoutError}
                submitting={submitting}
                onSubmit={handleCheckout}
                captchaRef={captchaRef}
                onCaptcha={(token) => {
                    setCaptchaToken(token);
                    if (token) setCheckoutError("");
                }}
            />
        </SiteLayout>
    );
}
