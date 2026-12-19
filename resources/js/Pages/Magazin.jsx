import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import { loadStripe } from "@stripe/stripe-js";
import SiteLayout from "@/Layouts/SiteLayout";
import CartDrawer, { rememberedContact } from "@/Components/Shop/CartDrawer";
import VisitAndContact from "@/Components/Shop/VisitAndContact";
import {
    AddedToast,
    FolkBand,
    FolkStar,
    ICONS,
    Icon,
    OrderPlaced,
    STORE,
    Snowfall,
    isStoreOpen,
    lei,
} from "@/Components/Shop/ui";
import {
    BUNDLE_PRODUCT,
    COZONAC_CART_KEY,
    COZONAC_PAGE,
    COZONAC_PRODUCTS,
    DELIVERY_DAYS_TEXT,
} from "@/Components/Shop/cozonaci";

/**
 * An extra option can carry its own price in the label, e.g.
 * "extra mușchi (4 lei)" or "extra cașcaval (+3 RON)". Returns the clean
 * label plus the price in bani (0 when the option has no explicit price).
 */
function parseOptionPrice(raw) {
    const label = String(raw ?? "").trim();
    const match =
        label.match(/\(\s*\+?\s*(\d+(?:[.,]\d+)?)\s*(?:lei|ron)?\s*\)\s*$/i) ||
        label.match(/[+]\s*(\d+(?:[.,]\d+)?)\s*(?:lei|ron)?\s*$/i) ||
        label.match(/(\d+(?:[.,]\d+)?)\s*(?:lei|ron)\s*$/i);
    if (!match) return { label, priceBani: 0 };
    const value = parseFloat(match[1].replace(",", "."));
    return {
        label: label.slice(0, match.index).trim() || label,
        priceBani: Number.isFinite(value) ? Math.round(value * 100) : 0,
    };
}

/** Sum of the explicit prices of the currently selected extra options. */
function extrasTotalBani(options = []) {
    return options.reduce((sum, o) => sum + parseOptionPrice(o).priceBani, 0);
}

/**
 * Unit price for a product with the chosen options. The legacy "cu mușchi"
 * price tier only applies to a bare option with no explicit price of its own
 * (an "extra mușchi (4 lei)" uses the +4).
 */
function unitPrice(product, options = []) {
    const hasMuschi = options.some(
        (opt) =>
            /mu[șş]chi|muschi/i.test(opt) &&
            parseOptionPrice(opt).priceBani === 0,
    );

    let base = product.price || 0;
    if (Array.isArray(product.prices)) {
        const basic = product.prices.find(
            (p) => p.metadata?.option?.toLowerCase() === "basic",
        );
        const withMuschi = product.prices.find(
            (p) => p.metadata?.option?.toLowerCase() === "with_muschi",
        );
        const fallback = product.prices.find((p) => p.unit_amount > 0);
        base =
            (hasMuschi ? withMuschi : basic)?.unit_amount ??
            fallback?.unit_amount ??
            0;
    }
    return base + extrasTotalBani(options);
}

const LIMITED_EDITION_GROUP = "Ediție Limitată";

/** the Christmas cozonaci, which have their own order page */
const isCozonac = (p) => /edi[țt]ie limitat/i.test(p.category || "");
const CATEGORY_ORDER = [
    LIMITED_EDITION_GROUP,
    "Produse de Post",
    "Langos",
    "Kurtos Umplut",
    "Kurtos",
    "Băuturi",
];

const CART_KEY = "osu_cart";
const ASAP = "Cât mai curând";
const FREE_DELIVERY_FROM = 8000;
const TRANSPORT_FEE = 1800;

// Delivery and pickup both follow the shop's hours, 08:00 – 04:00.

const pad = (n) => String(n).padStart(2, "0");
const localDate = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function slots(fromHour, toHour) {
    const out = [];
    for (let h = fromHour; h <= toHour; h++)
        out.push(`${pad(h)}:00`, `${pad(h)}:30`);
    return out;
}

const SEARCH_NORMALIZE = (s) =>
    String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "");

function ProductCard({ product, onOpen, onAdd }) {
    const price = unitPrice(product);
    const limited =
        product.is_limited_edition ||
        /edi[țt]ie limitat/i.test(product.category || "");
    return (
        <article
            onClick={() => onOpen(product)}
            className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-gray-200/80 transition duration-300 hover:-translate-y-0.5 hover:shadow-xl"
        >
            <div className="relative aspect-square overflow-hidden bg-white">
                <img
                    src={product.image}
                    alt={product.name}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-contain transition duration-500 group-hover:scale-[1.06]"
                />
                {limited && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#f24738] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow">
                        Ediție limitată
                    </span>
                )}
            </div>
            <div className="flex flex-1 flex-col border-t border-gray-100 p-3 md:p-4">
                <h3 className="text-sm md:text-base font-bold leading-snug text-[#194039] line-clamp-2">
                    {product.name}
                </h3>
                {product.description && (
                    <p className="mt-1 hidden text-xs text-gray-500 line-clamp-2 sm:block">
                        {product.description}
                    </p>
                )}
                <div className="mt-auto flex items-end justify-between gap-2 pt-3">
                    <div className="leading-tight">
                        <span className="block whitespace-nowrap text-base md:text-lg font-bold text-gray-900">
                            {lei(price)}
                        </span>
                        {product.metadata?.gramaj && (
                            <span className="text-[11px] text-gray-500">
                                {product.metadata.gramaj}
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onAdd(product);
                        }}
                        aria-label={`Adaugă ${product.name} în coș`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#194039] text-white shadow-md transition hover:bg-[#f24738] active:scale-90"
                    >
                        <Icon
                            d={ICONS.plus}
                            className="h-5 w-5"
                            strokeWidth={2.4}
                        />
                    </button>
                </div>
            </div>
        </article>
    );
}

export default function ShopPage({ cozonaciOpen, pause }) {
    const [products, setProducts] = useState([]);
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedOptions, setSelectedOptions] = useState([]);
    const [modalQty, setModalQty] = useState(1);
    const [isAnimatingOut, setIsAnimatingOut] = useState(false);

    const [cartItems, setCartItems] = useState([]);
    const [cozonacCount, setCozonacCount] = useState(0);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [addedToast, setAddedToast] = useState(null);
    const toastTimer = useRef(null);
    const [orderPlaced, setOrderPlaced] = useState(false);

    const [promoCode, setPromoCode] = useState("");
    const [discount, setDiscount] = useState(0);
    const [promoStatus, setPromoStatus] = useState("");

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
        deliveryType: pause ? "ridicare" : "livrare",
        paymentMethod: "card",
        notes: "",
        scheduledDate: "",
        scheduledTime: ASAP,
    }));
    const [checkoutError, setCheckoutError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [captchaToken, setCaptchaToken] = useState(null);
    const captchaRef = useRef(null);
    const placingOrder = useRef(false);

    const [activeCategory, setActiveCategory] = useState("");
    const [query, setQuery] = useState("");
    const categoryRefs = useRef({});
    const navRef = useRef(null);

    const now = new Date();
    const today = localDate(now);
    const storeOpen = isStoreOpen(now);
    const isPickup = formData.deliveryType === "ridicare";

    // Comenzile programate merg și în afara programului; doar „cât mai curând” nu.
    const isScheduledOrder = /^\d{2}:\d{2}$/.test(formData.scheduledTime);
    const canOrderNow = isScheduledOrder || storeOpen;
    const closedNotice = canOrderNow
        ? ""
        : isPickup
          ? `Acum suntem închiși (deschidem la 0${STORE.opensAt}:00). Alege o oră la care să vii după comandă.`
          : `Acum suntem închiși (deschidem la 0${STORE.opensAt}:00). Alege o oră pentru livrare.`;

    // ----- data -----
    useEffect(() => {
        fetch("/products")
            .then((res) => res.json())
            .then((data) => {
                if (!Array.isArray(data)) {
                    throw new Error(
                        "Răspunsul de la /products nu este un array!",
                    );
                }
                setProducts(
                    data.map((product) => {
                        try {
                            const metadata = product.metadata || {};
                            const options = metadata.options
                                ? JSON.parse(metadata.options)
                                : [];
                            const oneOption = metadata.oneoption
                                ? JSON.parse(metadata.oneoption)
                                : [];
                            product.options =
                                options.length > 0 ? options : oneOption;
                            product.isSingleOption = oneOption.length > 0;
                        } catch {
                            product.options = [];
                            product.isSingleOption = false;
                        }
                        return product;
                    }),
                );
            })
            .catch((err) => console.error("Products fetch error:", err));
    }, []);

    useEffect(() => {
        const saved = localStorage.getItem(CART_KEY);
        if (saved) setCartItems(JSON.parse(saved));
        const cozonaci = JSON.parse(
            localStorage.getItem(COZONAC_CART_KEY) || "[]",
        );
        setCozonacCount(cozonaci.reduce((n, i) => n + (i.qty || 0), 0));
    }, []);

    useEffect(() => {
        const ids = new Set(products.filter(isCozonac).map((p) => p.id));
        if (ids.size)
            setCartItems((prev) => prev.filter((i) => !ids.has(i.id)));
    }, [products]);

    useEffect(() => {
        localStorage.setItem(CART_KEY, JSON.stringify(cartItems));
    }, [cartItems]);

    useEffect(() => {
        const block = selectedProduct !== null || isCartOpen;
        document.body.style.overflow = block ? "hidden" : "auto";
        return () => {
            document.body.style.overflow = "auto";
        };
    }, [selectedProduct, isCartOpen]);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    // ----- categories -----
    // Cozonacii au pagina lor (cu zilele de livrare), deci nu apar aici.
    const menu = useMemo(
        () => products.filter((p) => !isCozonac(p)),
        [products],
    );

    // Un produs marcat „ediție limitată" apare de două ori: în secțiunea
    // „Ediție Limitată" (sus) și în categoria lui reală.
    const grouped = useMemo(
        () =>
            menu.reduce((acc, product) => {
                const push = (key) => (acc[key] ||= []).push(product);
                push(product.category || "Altele");
                if (product.is_limited_edition === true)
                    push(LIMITED_EDITION_GROUP);
                return acc;
            }, {}),
        [menu],
    );

    const categories = useMemo(
        () =>
            [
                ...CATEGORY_ORDER,
                ...Object.keys(grouped).filter(
                    (c) => !CATEGORY_ORDER.includes(c),
                ),
            ].filter((c) => grouped[c]?.length > 0),
        [grouped],
    );

    const sortedItems = (cat) =>
        grouped[cat]
            .slice()
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

    const searchResults = useMemo(() => {
        const q = SEARCH_NORMALIZE(query.trim());
        if (!q) return null;
        return menu.filter((p) =>
            SEARCH_NORMALIZE(`${p.name} ${p.description}`).includes(q),
        );
    }, [menu, query]);

    useEffect(() => {
        const onScroll = () => {
            let current = categories[0] || "";
            for (const cat of categories) {
                const el = categoryRefs.current[cat];
                if (el && el.getBoundingClientRect().top - 190 <= 0)
                    current = cat;
            }
            setActiveCategory(current);
        };
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, [categories]);

    // keep the active pill in view on small screens, scrolling only the
    // row of pills (scrollIntoView would move the whole page as well)
    useEffect(() => {
        const nav = navRef.current;
        const pill = nav?.querySelector(`[data-cat="${activeCategory}"]`);
        if (!nav || !pill) return;
        nav.scrollTo({
            left: pill.offsetLeft - (nav.clientWidth - pill.clientWidth) / 2,
            behavior: "smooth",
        });
    }, [activeCategory]);

    const scrollToCategory = (cat) => {
        setQuery("");
        const el = categoryRefs.current[cat];
        if (!el) return;
        window.scrollTo({
            top: el.getBoundingClientRect().top + window.scrollY - 175,
            behavior: "smooth",
        });
    };

    const scrollToMenu = () => {
        const el = document.getElementById("meniu");
        if (el)
            window.scrollTo({
                top: el.getBoundingClientRect().top + window.scrollY - 110,
                behavior: "smooth",
            });
    };

    // ----- cart -----
    const showAdded = (name) => {
        clearTimeout(toastTimer.current);
        setAddedToast(name);
        toastTimer.current = setTimeout(() => setAddedToast(null), 3500);
    };

    const addToCart = (product, options = [], qty = 1) => {
        const optionDesc = options.join(", ");
        const cartKey = `${product.id}-${optionDesc}`;
        const price = unitPrice(product, options);

        setCartItems((prev) => {
            const existing = prev.find((i) => i.cartKey === cartKey);
            if (existing) {
                return prev.map((i) =>
                    i.cartKey === cartKey ? { ...i, qty: i.qty + qty } : i,
                );
            }
            return [
                ...prev,
                {
                    id: product.id,
                    name: product.name,
                    image: product.image,
                    option: optionDesc,
                    cartKey,
                    qty,
                    price,
                },
            ];
        });
        showAdded(product.name);
    };

    const quickAdd = (product) => {
        if (product.options?.length) openProduct(product);
        else addToCart(product);
    };

    const updateQuantity = (cartKey, delta) =>
        setCartItems((prev) =>
            prev
                .map((i) =>
                    i.cartKey === cartKey ? { ...i, qty: i.qty + delta } : i,
                )
                .filter((i) => i.qty > 0),
        );

    const openCart = () => {
        setAddedToast(null);
        setIsCartOpen(true);
    };
    const closeCart = useCallback(() => {
        setIsCartOpen(false);
        setCaptchaToken(null);
    }, []);

    // ----- product modal -----
    const openProduct = (product) => {
        setSelectedProduct(product);
        setSelectedOptions([]);
        setModalQty(1);
        setIsAnimatingOut(false);
    };
    const closeProduct = () => {
        setIsAnimatingOut(true);
        setTimeout(() => {
            setSelectedProduct(null);
            setSelectedOptions([]);
        }, 300);
    };
    const toggleOption = (opt) => {
        if (selectedProduct.isSingleOption) {
            setSelectedOptions([opt]);
        } else {
            setSelectedOptions((prev) =>
                prev.includes(opt)
                    ? prev.filter((o) => o !== opt)
                    : [...prev, opt],
            );
        }
    };

    // ----- totals (a preview; the server recomputes them) -----
    const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const discountedSubtotal = subtotal * ((100 - discount) / 100);
    const transportFee = isPickup
        ? 0
        : discountedSubtotal >= FREE_DELIVERY_FROM
          ? 0
          : TRANSPORT_FEE;
    const total = discountedSubtotal + transportFee;
    const totalItemCount = cartItems.reduce((sum, i) => sum + i.qty, 0);

    const applyPromoCode = async () => {
        try {
            const res = await fetch("/validate-promo", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-CSRF-TOKEN": document
                        .querySelector('meta[name="csrf-token"]')
                        .getAttribute("content"),
                },
                body: JSON.stringify({ code: promoCode }),
            });
            const data = await res.json();
            if (data.valid) {
                setDiscount(data.discount);
                setPromoStatus(`Cod aplicat: −${data.discount}%`);
            } else {
                setDiscount(0);
                setPromoStatus("Codul nu este valid.");
            }
        } catch (error) {
            setPromoStatus("Nu am putut verifica codul.");
            console.error("Promo code validation error:", error);
        }
    };

    // ----- checkout -----
    // Publishable key comes from .env (VITE_STRIPE_KEY); falls back to the
    // live key so existing production builds keep working until env is set.
    const stripePromise = useMemo(
        () =>
            loadStripe(
                import.meta.env.VITE_STRIPE_KEY ??
                    "pk_live_51RWwVcGrsyEky6rcB0YtwifR8JwxQenPKJx1YS0iYlsZTGJiywebGqnJlZdBl1c9f1j5FD48FGLx974zydC2fUjc00WYdqKaNi",
            ),
        [],
    );

    // Un token merge o singură dată, deci după un eșec trebuie bifat din nou.
    const resetCaptcha = () => {
        captchaRef.current?.reset();
        setCaptchaToken(null);
    };

    // Prețurile, discountul și transportul se calculează pe server, din
    // catalogul local — aici trimitem doar produsele alese.
    const postOrder = (url) =>
        fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
                "X-CSRF-TOKEN": document
                    .querySelector('meta[name="csrf-token"]')
                    .getAttribute("content"),
            },
            body: JSON.stringify({
                items: cartItems.map((item) => ({
                    product_id: item.id,
                    option: item.option || "-",
                    quantity: item.qty,
                })),
                context: "magazin",
                promoCode: promoCode.trim(),
                orderData: {
                    ...formData,
                    scheduledDate: formData.scheduledDate || today,
                },
                recaptchaToken: captchaToken,
            }),
        });

    const fail = (message, fallback) => {
        resetCaptcha();
        setCheckoutError(message || fallback);
    };

    const placeCashOrder = async () => {
        try {
            const response = await postOrder("/place-cash-order");
            if (response.ok) {
                localStorage.removeItem(CART_KEY);
                setIsCartOpen(false);
                setOrderPlaced(true);
                setTimeout(() => window.location.reload(), 4000);
            } else {
                const data = await response.json().catch(() => ({}));
                fail(
                    data.error,
                    "Nu am putut trimite comanda. Te rugăm să încerci din nou.",
                );
            }
        } catch (error) {
            console.error("Cash order error:", error);
            fail(
                null,
                "Nu am putut trimite comanda. Te rugăm să încerci din nou.",
            );
        }
    };

    const startCardPayment = async () => {
        try {
            const response = await postOrder("/create-checkout-session");
            const session = await response.json();
            if (session.id) {
                // the success page empties this cart once Stripe confirms
                localStorage.setItem("osu_paying_cart", CART_KEY);
                const stripe = await stripePromise;
                await stripe.redirectToCheckout({ sessionId: session.id });
            } else {
                fail(
                    session.error,
                    "Nu am putut porni plata. Te rugăm să încerci din nou.",
                );
            }
        } catch (error) {
            console.error("Checkout error:", error);
            fail(null, "Nu am putut porni plata. Te rugăm să încerci din nou.");
        }
    };

    const handleCheckout = async () => {
        setCheckoutError("");
        if (!captchaToken) {
            setCheckoutError("Te rugăm să confirmi că nu ești robot.");
            return;
        }
        // Al doilea click ar refolosi tokenul și ar fi refuzat.
        if (placingOrder.current) return;
        placingOrder.current = true;
        setSubmitting(true);
        try {
            // cash or card on the POS: paid at the door, placed right away
            if (formData.paymentMethod !== "card") await placeCashOrder();
            else await startCardPayment();
        } finally {
            placingOrder.current = false;
            setSubmitting(false);
        }
    };

    const timeOptions = (date, deliveryType) => {
        // after midnight until closing, then from opening to midnight
        const all = [
            ...slots(0, STORE.closesAt - 1),
            ...slots(STORE.opensAt, 23),
        ];
        if (date !== today) return all;
        const current = new Date().toTimeString().slice(0, 5);
        return all.filter((t) => t > current);
    };

    // ----- hero picks: one of each kind, from the live menu -----
    const heroPicks = ["Kurtos Umplut", "Langos", "Kurtos"]
        .map((cat) => grouped[cat] && sortedItems(cat)[0])
        .filter(Boolean);

    const month = now.getMonth();
    // while cozonaci can be ordered, they lead the home page
    const cozonacStar = cozonaciOpen;
    const KurtosTitle = cozonacStar ? "h2" : "h1";
    const isWinter = month === 11 || month === 0;

    const grid =
        "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4";

    return (
        <SiteLayout
            totalItemCount={totalItemCount}
            subtotal={subtotal}
            setIsCartOpen={openCart}
        >
            <main className="max-w-6xl mx-auto pt-[112px] md:pt-[124px] pb-12">
                {/* ---------------- ORDERS STOPPED BY THE STAFF ---------------- */}
                {pause && (
                    <section
                        role="status"
                        className="mx-4 my-4 rounded-2xl bg-[#ffcf7a] px-5 py-4 text-center text-[#194039] shadow md:mx-6"
                    >
                        <p className="text-lg font-bold md:text-xl">
                            {pause.allows_pickup
                                ? "Momentan nu facem livrări, doar ridicare"
                                : "Momentan nu preluăm comenzi online"}
                        </p>
                        {pause.reason && (
                            <p className="mt-1 whitespace-pre-line text-sm font-medium md:text-base">
                                {pause.reason}
                            </p>
                        )}
                        {pause.allows_pickup && (
                            <p className="mt-1 text-sm font-medium md:text-base">
                                Poți comanda online și ridici de la{" "}
                                {STORE.place}, zilnic între {STORE.hours}.
                            </p>
                        )}
                    </section>
                )}

                {/* ---------------- COZONACI (the star, in season) ---------------- */}
                {cozonacStar && (
                    <section className="relative overflow-hidden bg-gradient-to-b from-[#c22d22] to-[#8f1d15] text-white shadow-xl md:mx-6 md:mt-4 md:rounded-3xl">
                        <Snowfall count={30} />
                        <FolkBand
                            id="folk-cozo-top"
                            className="relative opacity-80"
                        />

                        {cozonacCount > 0 && (
                            <a
                                href={`${COZONAC_PAGE}?cos=1`}
                                className="relative mx-4 mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-[#194039] shadow-lg md:mx-10"
                            >
                                <span className="text-sm font-bold md:text-base">
                                    Ai {cozonacCount}{" "}
                                    {cozonacCount === 1
                                        ? "cozonac"
                                        : "cozonaci"}{" "}
                                    în coșul de cozonaci
                                </span>
                                <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#c22d22] px-4 py-2 text-sm font-bold text-white">
                                    Finalizează
                                    <Icon
                                        d={ICONS.arrow}
                                        className="h-4 w-4"
                                        strokeWidth={2}
                                    />
                                </span>
                            </a>
                        )}

                        <div className="relative px-5 pb-6 pt-7 text-center md:px-10 md:pt-10">
                            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[#c22d22] shadow md:text-sm">
                                🎄 Comenzile au început
                            </span>
                            <h1 className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight drop-shadow-[0_3px_0_rgba(0,0,0,0.2)] sm:text-5xl md:text-6xl">
                                Cozonacii lui Oșu
                                <span className="block text-[#ffcf7a]">
                                    de Crăciun
                                </span>
                            </h1>
                            <p className="mt-3 text-base text-white/90 md:text-xl">
                                4 arome, toți înveliți în ciocolată{" "}
                                <span className="whitespace-nowrap">
                                    ·{" "}
                                    <strong className="text-white">
                                        {lei(COZONAC_PRODUCTS[0].basePrice)}
                                    </strong>{" "}
                                    bucata, 750 g
                                </span>
                            </p>
                            <p className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#194039] px-4 py-2.5 text-sm font-bold shadow-lg md:text-lg">
                                <Icon
                                    d={ICONS.truck}
                                    className="h-5 w-5 shrink-0 text-[#ffcf7a] md:h-6 md:w-6"
                                />
                                Livrare gratuită pe {DELIVERY_DAYS_TEXT}
                            </p>
                        </div>

                        <div className="relative grid grid-cols-2 gap-3 px-4 pb-6 md:grid-cols-5 md:px-10">
                            {[...COZONAC_PRODUCTS, BUNDLE_PRODUCT].map((p) => (
                                <div
                                    key={p.id}
                                    className={`flex flex-col rounded-2xl bg-white p-3 text-gray-900 shadow-lg ${p.isBundle ? "col-span-2 md:col-span-1" : ""}`}
                                >
                                    <a
                                        href={`${COZONAC_PAGE}?adauga=${p.id}`}
                                        className="block"
                                        aria-label={`Comandă ${p.title}`}
                                    >
                                        <img
                                            src={p.image}
                                            alt={p.title}
                                            className={`mx-auto object-contain ${p.isBundle ? "aspect-[2/1] md:aspect-square" : "aspect-square"} w-full`}
                                        />
                                    </a>
                                    <p className="mt-2 font-bold leading-tight text-[#194039]">
                                        {p.title}
                                    </p>
                                    <p className="mt-auto pt-1 text-lg font-bold">
                                        {lei(p.basePrice)}
                                        {p.originalPrice && (
                                            <span className="ml-2 text-sm font-normal text-gray-400 line-through">
                                                {lei(p.originalPrice)}
                                            </span>
                                        )}
                                    </p>
                                    <a
                                        href={`${COZONAC_PAGE}?adauga=${p.id}`}
                                        className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#c22d22] py-2.5 text-sm font-bold text-white transition hover:bg-[#a5251c]"
                                    >
                                        <Icon
                                            d={ICONS.cart}
                                            className="h-4 w-4"
                                        />
                                        Comandă
                                    </a>
                                </div>
                            ))}
                        </div>

                        <div className="relative flex flex-col items-center gap-2 px-5 pb-8 text-center">
                            <a
                                href={COZONAC_PAGE}
                                className="cozo-shine flex items-center gap-2 rounded-full bg-white px-8 py-3.5 text-lg font-bold text-[#c22d22] shadow-xl transition hover:scale-[1.03]"
                            >
                                Vezi pagina cozonacilor
                                <Icon
                                    d={ICONS.arrow}
                                    className="h-5 w-5"
                                    strokeWidth={2}
                                />
                            </a>
                            <p className="max-w-md text-sm text-white/85">
                                Cozonacii se comandă pe pagina lor, unde alegi
                                și ziua livrării.
                            </p>
                        </div>
                        <FolkBand
                            id="folk-cozo-bottom"
                            className="relative opacity-80"
                        />
                    </section>
                )}

                {cozonacStar && (
                    <div className="mx-4 mt-12 text-center md:mx-6">
                        <span
                            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${storeOpen ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}
                        >
                            <span
                                className={`h-2 w-2 rounded-full ${storeOpen ? "animate-pulse bg-emerald-500" : "bg-gray-400"}`}
                            />
                            {storeOpen
                                ? `Deschis acum · până la 0${STORE.closesAt}:00`
                                : `Închis · deschidem la 0${STORE.opensAt}:00`}
                        </span>
                        <p className="mt-3 text-sm font-bold uppercase tracking-widest text-[#f24738]">
                            Meniul de zi cu zi
                        </p>
                        <h2 className="mt-1 text-3xl font-bold text-[#194039] md:text-4xl">
                            Kurtos și langoși, pentru acum
                        </h2>
                        <p className="mx-auto mt-2 max-w-2xl text-gray-600 md:text-lg">
                            Ți-i aducem în 45–55 de minute, zilnic între{" "}
                            {STORE.hours}. Se comandă din meniul de mai jos, cu
                            coșul lor.
                        </p>
                    </div>
                )}

                {/* ---------------- HERO (out of season) ---------------- */}
                {!cozonacStar && (
                    <>
                        <section
                            className={`relative overflow-hidden bg-[#194039] text-[#fbf5ea] shadow-xl md:mx-6 md:rounded-3xl ${cozonacStar ? "mt-6" : "md:mt-4"}`}
                        >
                            <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-[radial-gradient(ellipse_at_80%_60%,rgba(255,196,110,0.25),transparent_55%),radial-gradient(ellipse_at_10%_0%,rgba(242,71,56,0.2),transparent_45%)]"
                            />
                            {isWinter && <Snowfall count={24} />}
                            <FolkBand
                                id="folk-shop-top"
                                className="relative opacity-80"
                            />

                            <div className="relative grid grid-cols-1 items-center gap-6 px-5 py-8 md:grid-cols-2 md:px-10 md:py-12">
                                <div className="text-center md:text-left">
                                    <span
                                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${storeOpen ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-white/80"}`}
                                    >
                                        <span
                                            className={`h-2 w-2 rounded-full ${storeOpen ? "animate-pulse bg-emerald-300" : "bg-white/50"}`}
                                        />
                                        {storeOpen
                                            ? `Deschis acum · până la 0${STORE.closesAt}:00`
                                            : `Închis · deschidem la 0${STORE.opensAt}:00`}
                                    </span>
                                    <KurtosTitle className="mt-4 text-4xl sm:text-5xl font-bold leading-[1.05] tracking-tight">
                                        Kurtos și langoși,
                                        <span className="block text-[#ffcf7a]">
                                            calzi și pufoși
                                        </span>
                                    </KurtosTitle>
                                    <p className="mt-4 text-sm md:text-lg text-[#fbf5ea]/85">
                                        Copți pe loc la {STORE.place}, în{" "}
                                        {STORE.city}. Ți-i aducem acasă sau
                                        treci tu pe la noi.
                                    </p>
                                    <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row md:justify-start sm:justify-center">
                                        <button
                                            type="button"
                                            onClick={scrollToMenu}
                                            className="cozo-shine rounded-full bg-[#f24738] px-7 py-3 font-bold text-white shadow-lg transition hover:scale-[1.03]"
                                        >
                                            {pause && !pause.allows_pickup
                                                ? "Vezi meniul"
                                                : "Comandă acum"}
                                        </button>
                                        <a
                                            href={STORE.phoneHref}
                                            className="flex items-center gap-2 rounded-full px-5 py-3 font-bold ring-2 ring-[#fbf5ea]/50 transition hover:bg-white/10"
                                        >
                                            <Icon
                                                d={ICONS.phone}
                                                className="h-5 w-5"
                                            />
                                            {STORE.phone}
                                        </a>
                                    </div>
                                </div>

                                <div className="relative mx-auto h-56 w-full max-w-md sm:h-72">
                                    {heroPicks.map((p, i) => {
                                        const pos = [
                                            "left-0 top-6 w-[46%]",
                                            "left-[27%] top-0 z-10 w-[50%]",
                                            "right-0 top-10 w-[42%]",
                                        ][i];
                                        return (
                                            <button
                                                key={p.id}
                                                type="button"
                                                onClick={() => openProduct(p)}
                                                className={`absolute ${pos} focus:outline-none`}
                                                aria-label={p.name}
                                            >
                                                <div
                                                    className="cozo-float aspect-square overflow-hidden rounded-full bg-white shadow-2xl ring-4 ring-white/20"
                                                    style={{
                                                        animationDelay: `${i * 0.8}s`,
                                                    }}
                                                >
                                                    <img
                                                        src={p.image}
                                                        alt={p.name}
                                                        className="h-full w-full object-contain transition duration-300 hover:scale-105"
                                                    />
                                                </div>
                                            </button>
                                        );
                                    })}
                                    <FolkStar className="cozo-twinkle absolute -right-1 -top-2 h-6 w-6 text-[#ffcf7a]" />
                                    <FolkStar
                                        className="cozo-twinkle absolute bottom-2 left-2 h-5 w-5 text-[#f24738]"
                                        style={{ animationDelay: "1.1s" }}
                                    />
                                </div>
                            </div>
                            <FolkBand
                                id="folk-shop-bottom"
                                className="relative opacity-80"
                            />
                        </section>
                    </>
                )}

                {/* ---------------- INFO STRIP ---------------- */}
                <section className="mx-4 mt-6 grid grid-cols-2 gap-2 md:mx-6 md:grid-cols-4 md:gap-3">
                    {[
                        {
                            icon: ICONS.truck,
                            title: lei(TRANSPORT_FEE),
                            text: "livrare",
                        },
                        {
                            icon: ICONS.gift,
                            title: "Gratuit",
                            text: `livrare peste ${FREE_DELIVERY_FROM / 100} lei`,
                        },
                        {
                            icon: ICONS.clock,
                            title: "45–55 min",
                            text: "timp de livrare",
                        },
                        {
                            icon: ICONS.store,
                            title: STORE.hours,
                            text: "deschis zilnic",
                        },
                    ].map((b) => (
                        <div
                            key={b.text}
                            className="flex items-center gap-3 rounded-2xl bg-[#fbf5ea] p-3 ring-1 ring-[#eadfc9]"
                        >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#194039] text-[#fbf5ea]">
                                <Icon d={b.icon} className="h-5 w-5" />
                            </span>
                            <span className="leading-tight">
                                <strong className="block text-sm text-[#194039]">
                                    {b.title}
                                </strong>
                                <span className="text-xs text-gray-600">
                                    {b.text}
                                </span>
                            </span>
                        </div>
                    ))}
                </section>
                <p className="mx-4 mt-3 text-center text-xs text-gray-500 md:mx-6">
                    Livrăm în {STORE.deliveryCities.slice(0, -1).join(", ")} și{" "}
                    {STORE.deliveryCities.at(-1)}.
                </p>

                {/* ---------------- MENU ---------------- */}
                <div
                    id="meniu"
                    className="sticky top-[100px] z-30 mt-8 border-y border-gray-100 bg-white/95 backdrop-blur md:top-[100px]"
                >
                    <div className="flex items-center gap-3 px-4 py-2.5 md:px-6">
                        <div
                            ref={navRef}
                            className="flex flex-1 gap-2 overflow-x-auto scrollbar-hide"
                        >
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    data-cat={cat}
                                    type="button"
                                    onClick={() => scrollToCategory(cat)}
                                    className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
                                        activeCategory === cat && !searchResults
                                            ? "bg-[#194039] text-white shadow"
                                            : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                                    }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                        <label className="relative hidden shrink-0 md:block">
                            <Icon
                                d={ICONS.search}
                                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
                            />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Caută în meniu"
                                className="w-52 rounded-full border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-sm focus:border-[#194039] focus:ring-[#194039]/20"
                            />
                        </label>
                    </div>
                    <label className="relative block px-4 pb-2.5 md:hidden">
                        <Icon
                            d={ICONS.search}
                            className="pointer-events-none absolute left-7 top-[18px] h-4 w-4 -translate-y-1/2 text-gray-400"
                        />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Caută în meniu"
                            className="w-full rounded-full border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-sm focus:border-[#194039] focus:ring-[#194039]/20"
                        />
                    </label>
                </div>

                <div className="px-4 pt-6 md:px-6">
                    {products.length === 0 && (
                        <div className={grid}>
                            {Array.from({ length: 8 }, (_, i) => (
                                <div
                                    key={i}
                                    className="aspect-[3/4] animate-pulse rounded-2xl bg-gray-100"
                                />
                            ))}
                        </div>
                    )}

                    {searchResults ? (
                        <section>
                            <h2 className="mb-4 text-xl font-bold text-[#194039]">
                                {searchResults.length
                                    ? `Rezultate pentru „${query.trim()}”`
                                    : `Nimic găsit pentru „${query.trim()}”`}
                            </h2>
                            <div className={grid}>
                                {searchResults.map((p) => (
                                    <ProductCard
                                        key={p.id}
                                        product={p}
                                        onOpen={openProduct}
                                        onAdd={quickAdd}
                                    />
                                ))}
                            </div>
                        </section>
                    ) : (
                        categories.map((cat) => (
                            <section
                                key={cat}
                                ref={(el) => (categoryRefs.current[cat] = el)}
                                className="mb-10"
                            >
                                <div className="mb-4 flex items-baseline gap-3">
                                    <h2 className="text-2xl font-bold text-[#194039]">
                                        {cat}
                                    </h2>
                                    <span className="text-sm text-gray-400">
                                        {grouped[cat].length} produse
                                    </span>
                                </div>
                                <div className={grid}>
                                    {sortedItems(cat).map((p) => (
                                        <ProductCard
                                            key={`${cat}-${p.id}`}
                                            product={p}
                                            onOpen={openProduct}
                                            onAdd={quickAdd}
                                        />
                                    ))}
                                </div>
                            </section>
                        ))
                    )}
                </div>
            </main>

            <VisitAndContact />

            {/* ---------------- PRODUCT MODAL ---------------- */}
            {selectedProduct && (
                <div
                    className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
                    onClick={closeProduct}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-3xl ${isAnimatingOut ? "animate-fadeOut" : "animate-fadeIn"}`}
                    >
                        <button
                            onClick={closeProduct}
                            aria-label="Închide"
                            className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow hover:text-black"
                        >
                            <Icon d={ICONS.close} className="h-5 w-5" />
                        </button>

                        <div className="overflow-y-auto">
                            <div className="bg-white px-10 pt-6">
                                <img
                                    src={selectedProduct.image}
                                    alt={selectedProduct.name}
                                    className="mx-auto aspect-square w-full max-w-[260px] object-contain"
                                />
                            </div>

                            <div className="px-6 pb-4">
                                <h3 className="text-2xl font-bold leading-tight text-[#194039]">
                                    {selectedProduct.name}
                                </h3>
                                {selectedProduct.metadata?.gramaj && (
                                    <span className="mt-2 inline-block rounded-full bg-[#194039]/10 px-2.5 py-0.5 text-xs font-bold text-[#194039]">
                                        {selectedProduct.metadata.gramaj}
                                    </span>
                                )}
                                {selectedProduct.description && (
                                    <p className="mt-3 text-sm leading-relaxed text-gray-600">
                                        {selectedProduct.description}
                                    </p>
                                )}

                                {selectedProduct.options?.length > 0 && (
                                    <div className="mt-5">
                                        <p className="mb-2 text-sm font-bold text-gray-800">
                                            {selectedProduct.isSingleOption
                                                ? "Alege o variantă"
                                                : "Extra (opțional)"}
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                            {selectedProduct.options.map(
                                                (opt) => {
                                                    const { label, priceBani } =
                                                        parseOptionPrice(opt);
                                                    const on =
                                                        selectedOptions.includes(
                                                            opt,
                                                        );
                                                    return (
                                                        <button
                                                            key={opt}
                                                            type="button"
                                                            onClick={() =>
                                                                toggleOption(
                                                                    opt,
                                                                )
                                                            }
                                                            className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium ring-1 transition ${
                                                                on
                                                                    ? "bg-[#194039] text-white ring-[#194039]"
                                                                    : "bg-white text-gray-700 ring-gray-200 hover:ring-gray-300"
                                                            }`}
                                                        >
                                                            {on && (
                                                                <Icon
                                                                    d={
                                                                        ICONS.check
                                                                    }
                                                                    className="h-4 w-4"
                                                                    strokeWidth={
                                                                        2.4
                                                                    }
                                                                />
                                                            )}
                                                            {label}
                                                            {priceBani > 0 && (
                                                                <span
                                                                    className={
                                                                        on
                                                                            ? "text-[#ffcf7a]"
                                                                            : "text-emerald-700"
                                                                    }
                                                                >
                                                                    +
                                                                    {lei(
                                                                        priceBani,
                                                                    )}
                                                                </span>
                                                            )}
                                                        </button>
                                                    );
                                                },
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center gap-3 border-t border-gray-100 bg-white px-6 py-4">
                            <div className="flex items-center rounded-full bg-gray-100">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setModalQty((q) => Math.max(1, q - 1))
                                    }
                                    className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white hover:shadow"
                                    aria-label="Mai puțin"
                                >
                                    <Icon
                                        d={ICONS.minus}
                                        className="h-4 w-4"
                                        strokeWidth={2.2}
                                    />
                                </button>
                                <span className="w-6 text-center font-bold">
                                    {modalQty}
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setModalQty((q) => Math.min(20, q + 1))
                                    }
                                    className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white hover:shadow"
                                    aria-label="Mai mult"
                                >
                                    <Icon
                                        d={ICONS.plus}
                                        className="h-4 w-4"
                                        strokeWidth={2.2}
                                    />
                                </button>
                            </div>
                            <button
                                type="button"
                                disabled={
                                    selectedProduct.isSingleOption &&
                                    selectedOptions.length === 0
                                }
                                onClick={() => {
                                    addToCart(
                                        selectedProduct,
                                        selectedOptions,
                                        modalQty,
                                    );
                                    closeProduct();
                                }}
                                className="flex flex-1 items-center justify-between rounded-full bg-[#194039] px-5 py-3 font-bold text-white transition hover:bg-[#f24738] disabled:cursor-not-allowed disabled:bg-gray-300"
                            >
                                <span>
                                    {selectedProduct.isSingleOption &&
                                    selectedOptions.length === 0
                                        ? "Alege o variantă"
                                        : "Adaugă"}
                                </span>
                                <span>
                                    {lei(
                                        unitPrice(
                                            selectedProduct,
                                            selectedOptions,
                                        ) * modalQty,
                                    )}
                                </span>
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
                title="Coșul de kurtos și langoși"
                items={cartItems}
                onQuantity={updateQuantity}
                subtotal={subtotal}
                discount={discount}
                transportFee={transportFee}
                total={total}
                freeDeliveryFrom={FREE_DELIVERY_FROM}
                promo={{
                    code: promoCode,
                    setCode: setPromoCode,
                    apply: applyPromoCode,
                    status: promoStatus,
                }}
                formData={formData}
                setFormData={setFormData}
                allowPickup
                paymentMethods={["card", "card_pos", "cash"]}
                schedule={{
                    minDate: today,
                    asapLabel: ASAP,
                    timeOptions,
                    hint: isPickup
                        ? `Ne găsești zilnic între ${STORE.hours}.`
                        : `Livrăm zilnic între ${STORE.hours}. Lasă „${ASAP}” sau alege o oră.`,
                }}
                notice={closedNotice}
                blocked={!canOrderNow}
                allowDelivery={!pause}
                paused={
                    pause && !pause.allows_pickup
                        ? `Momentan nu preluăm comenzi online. ${pause.reason ?? ""}`.trim()
                        : ""
                }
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
