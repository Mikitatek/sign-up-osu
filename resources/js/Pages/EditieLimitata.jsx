// resources/js/Pages/EditieLimitata.jsx — Cozonacii lui Oșu de Crăciun
import React, { useEffect, useMemo, useRef, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import emailjs from "@emailjs/browser";
import ReCAPTCHA from "react-google-recaptcha";
import SiteLayout from "@/Layouts/SiteLayout";
import { Link } from "@inertiajs/react";

// ----- Cozonacii de Crăciun 2026 -----
// `id` is the product slug the server prices the order by.
const COZONAC_PRODUCTS = [
    {
        id: "cozonac-nuca-ciocolata-2025",
        name: "Cozonac Artizanal Nucă Învelit în Ciocolată",
        label: "Nucă",
        title: "Cozonac cu nucă",
        tagline:
            "Clasicul de la bunica: miez generos de nucă, sub o crustă de ciocolată.",
        description:
            "Ingrediente: făină, sare, zahăr, ouă, lapte, grăsimi vegetale, drojdie, arome de vanilie, nucă, rom și lămâie, ciocolată cu lapte amăruie, nucă, cacao, soia.",
        image: "/img/cozonac-nuca.webp",
        accent: "bg-amber-700",
        basePrice: 3990,
        weights: [{ label: "750 g", key: "750g", priceDelta: 0 }],
        gramaj: "750 g",
    },
    {
        id: "cozonac-mac-2026",
        name: "Cozonac Artizanal cu Mac Învelit în Ciocolată",
        label: "Mac",
        title: "Cozonac cu mac",
        tagline:
            "Spirală densă de mac, cu vanilie și coajă de lămâie, învelit în ciocolată.",
        description:
            "Ingrediente: făină, sare, zahăr, ouă, lapte, grăsimi vegetale, drojdie, arome de vanilie, rom și lămâie, mac, ciocolată cu lapte amăruie.",
        image: "/img/cozonac-mac.webp",
        accent: "bg-slate-800",
        basePrice: 3990,
        weights: [{ label: "750 g", key: "750g", priceDelta: 0 }],
        gramaj: "750 g",
    },
    {
        id: "cozonac-ciocolata-merisoare-2025",
        name: "Cozonac Artizanal Ciocolată cu Merișoare Învelit în Ciocolată Duo",
        label: "Ciocolată cu merișoare",
        title: "Cozonac cu ciocolată și merișoare",
        tagline:
            "Cremă de ciocolată cu merișoare acrișoare, învelit în ciocolată duo.",
        description:
            "Ingrediente: făină, sare, zahăr, ouă, lapte, grăsimi vegetale, drojdie, arome de vanilie, rom și lămâie, ciocolată cu lapte amăruie, ciocolată albă, cremă de ciocolată, merișoare.",
        image: "/img/cozonac-merisoare.webp",
        accent: "bg-red-700",
        basePrice: 3990,
        weights: [{ label: "750 g", key: "750g", priceDelta: 0 }],
        gramaj: "750 g",
    },
    {
        id: "cozonac-kinder-bueno-2026",
        name: "Cozonac Artizanal Kinder Bueno cu Cereale Învelit în Ciocolată",
        label: "Kinder Bueno cu cereale",
        title: "Cozonac Kinder Bueno cu cereale",
        tagline:
            "Cremă Kinder Bueno și cereale crocante: preferatul celor mici (și nu numai).",
        description:
            "Ingrediente: făină, sare, zahăr, ouă, lapte, grăsimi vegetale, drojdie, arome de vanilie, rom și lămâie, cremă Kinder Bueno, cereale cu ciocolată, ciocolată cu lapte.",
        image: "/img/cozonac-bueno.webp",
        accent: "bg-[#7a4527]",
        basePrice: 3990,
        weights: [{ label: "750 g", key: "750g", priceDelta: 0 }],
        gramaj: "750 g",
    },
];

// ----- Pachetul de 4 (unul din fiecare), cu discount -----
const BUNDLE_PRODUCT = {
    id: "cozonac-bundle-4x-2026",
    name: "Pachet Cozonaci: 4 Bucăți (unul din fiecare)",
    label: "Pachetul de 4",
    title: "Pachetul cu toți 4 cozonacii",
    tagline:
        "Câte unul din fiecare: nucă, mac, ciocolată cu merișoare și Kinder Bueno cu cereale.",
    description:
        "4 cozonaci artizanali de 750 g, toți înveliți în ciocolată. Perfect pentru masa de sărbători sau ca un cadou.",
    image: "/img/cozonaci-craciun.webp",
    isBundle: true,
    accent: "bg-red-600",
    basePrice: 13990, // charged at checkout (the server's price wins)
    originalPrice: 15960, // 4 × 39,90 lei, for the strike-through
    weights: [{ label: "4 × 750 g", key: "4x750g", priceDelta: 0 }],
    gramaj: "4 × 750 g",
};

const SELLABLE_IDS = new Set(
    [...COZONAC_PRODUCTS, BUNDLE_PRODUCT].map((p) => p.id),
);

const DELIVERY_CITIES =
    "Brașov, Ghimbav, Cristian, Sânpetru, Stupini și Hărman";

const lei = (bani) => `${(bani / 100).toFixed(2).replace(".", ",")} lei`;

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

/* ---------------- Small decorative pieces ---------------- */

// A cross-stitch band, like the trim on the flyer.
function FolkBand({ id, className = "" }) {
    return (
        <svg
            aria-hidden="true"
            className={`block w-full h-[18px] ${className}`}
        >
            <defs>
                <pattern
                    id={id}
                    width="32"
                    height="18"
                    patternUnits="userSpaceOnUse"
                >
                    <path
                        d="M16 2l7 7-7 7-7-7z"
                        fill="none"
                        stroke="#f6ead2"
                        strokeWidth="1.5"
                    />
                    <path d="M16 6.5l2.5 2.5-2.5 2.5-2.5-2.5z" fill="#f24738" />
                    <circle cx="0" cy="9" r="1.6" fill="#f6ead2" />
                    <circle cx="32" cy="9" r="1.6" fill="#f6ead2" />
                </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${id})`} />
        </svg>
    );
}

function FolkStar({ className = "", style }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className={className}
            style={style}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
        >
            <path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" />
            <path d="M12 8l4 4-4 4-4-4z" fill="currentColor" stroke="none" />
        </svg>
    );
}

function Icon({ d, className = "w-6 h-6" }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            <path d={d} />
        </svg>
    );
}

const ICONS = {
    truck: "M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12",
    gift: "M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z",
    calendar:
        "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5",
    check: "m4.5 12.75 6 6 9-13.5",
    cart: "M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z",
};

// The four cozonaci stacked together, for the pack.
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

function Snowfall({ count = 36 }) {
    const flakes = useMemo(
        () =>
            Array.from({ length: count }, () => {
                const size = 2 + Math.random() * 5;
                return {
                    left: `${Math.random() * 100}%`,
                    width: size,
                    height: size,
                    opacity: 0.35 + Math.random() * 0.5,
                    animationDuration: `${9 + Math.random() * 10}s`,
                    animationDelay: `-${Math.random() * 18}s`,
                    "--drift": `${-40 + Math.random() * 80}px`,
                };
            }),
        [count],
    );
    return (
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
            {flakes.map((style, i) => (
                <span key={i} className="cozo-snowflake" style={style} />
            ))}
        </div>
    );
}

export default function EditieLimitata() {
    // ----- Cart is separate for Cozonaci -----
    const CART_KEY = "osu_cart_cozonaci";

    // ----- Global state (same look & feel) -----
    const [cartItems, setCartItems] = useState([]);
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [showCart, setShowCart] = useState(false);
    const [orderSuccessMessage, setOrderSuccessMessage] = useState("");
    const cartRef = useRef(null);

    const [promoCode, setPromoCode] = useState("");
    const [discount, setDiscount] = useState(0);
    const [promoStatus, setPromoStatus] = useState("");

    const [selectedProduct, setSelectedProduct] = useState(null);
    const [selectedWeight, setSelectedWeight] = useState(null);
    const [isAnimatingOut, setIsAnimatingOut] = useState(false);

    const [addedToast, setAddedToast] = useState(null);
    const toastTimer = useRef(null);

    const [contactStatus, setContactStatus] = useState({
        message: "",
        success: null,
    });

    const [formData, setFormData] = useState({
        name: "",
        phone: "",
        email: "",
        deliveryType: "livrare",
        street: "",
        apartment: "",
        staircase: "",
        floor: "",
        city: "",
        paymentMethod: "card",
        notes: "",
        scheduledDate: "",
        scheduledHour: "asap",
    });

    const [formErrors, setFormErrors] = useState({});
    const [captchaToken, setCaptchaToken] = useState(null);
    const captchaRef = useRef(null);
    const placingOrder = useRef(false);

    // Tokenul e de unică folosință: după o încercare eșuată trebuie bifat din nou.
    const resetCaptcha = () => {
        captchaRef.current?.reset();
        setCaptchaToken(null);
    };

    const form = useRef();

    // --- Date limits: only 2+ days ahead, until 24 Dec of current year ---
    const today = new Date();

    const formatDate = (d) => d.toISOString().split("T")[0];

    // earliest date = today + 2 days
    const minOrderDateObj = new Date(today);
    minOrderDateObj.setDate(minOrderDateObj.getDate() + 2);

    // latest date = 24 Dec (current year)
    const currentYear = today.getFullYear();
    const maxOrderDateObj = new Date(`${currentYear}-12-24T23:59:59`);

    const minOrderDate = formatDate(minOrderDateObj);
    const maxOrderDate = formatDate(maxOrderDateObj);

    // the last day an order can still be delivered by Christmas Eve
    const lastOrderDateObj = new Date(maxOrderDateObj);
    lastOrderDateObj.setDate(lastOrderDateObj.getDate() - 2);
    const canStillOrder = today <= lastOrderDateObj;
    const daysToChristmas = daysUntilChristmas(today);

    const phoneRegex = /^07\d{8}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const isPhoneValid = phoneRegex.test(formData.phone);
    const isEmailValid = emailRegex.test(formData.email);

    // ----- Stripe -----
    const stripePromise = loadStripe(
        "pk_live_51RWwVcGrsyEky6rcB0YtwifR8JwxQenPKJx1YS0iYlsZTGJiywebGqnJlZdBl1c9f1j5FD48FGLx974zydC2fUjc00WYdqKaNi",
    );

    // ----- LocalStorage (separate) -----
    useEffect(() => {
        const saved = localStorage.getItem(CART_KEY);
        // drop cozonaci from past seasons that can no longer be ordered
        if (saved)
            setCartItems(
                JSON.parse(saved).filter((i) => SELLABLE_IDS.has(i.id)),
            );
    }, []);
    useEffect(() => {
        localStorage.setItem(CART_KEY, JSON.stringify(cartItems));
    }, [cartItems]);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    // ----- Modal scroll lock -----
    useEffect(() => {
        const shouldBlock = selectedProduct !== null || isCartOpen;
        document.body.style.overflow = shouldBlock ? "hidden" : "auto";
        return () => (document.body.style.overflow = "auto");
    }, [selectedProduct, isCartOpen]);

    // Close cart on outside click
    useEffect(() => {
        if (!isCartOpen) return;
        function handleClickOutside(e) {
            if (cartRef.current && !cartRef.current.contains(e.target))
                closeCart();
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () =>
            document.removeEventListener("mousedown", handleClickOutside);
    }, [isCartOpen]);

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
    const closeModal = () => {
        setSelectedProduct(null);
        setSelectedWeight(null);
    };
    const handleClose = () => {
        setIsAnimatingOut(true);
        setTimeout(() => closeModal(), 300);
    };

    const addProductToCart = (product, weightKey) => {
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
        setShowCart(true);
        setTimeout(() => setIsCartOpen(true), 10);
    };
    const closeCart = () => {
        setIsCartOpen(false);
        setTimeout(() => setShowCart(false), 300);
    };

    const updateQuantity = (cartKey, delta) => {
        setCartItems((prev) =>
            prev
                .map((i) =>
                    i.cartKey === cartKey ? { ...i, qty: i.qty + delta } : i,
                )
                .filter((i) => i.qty > 0),
        );
    };

    const sendEmail = (e) => {
        e.preventDefault();

        const formEl = form.current;
        const name = formEl.user_name.value.trim();
        const email = formEl.user_email.value.trim();
        const phone = formEl.user_phone.value.trim();
        const message = formEl.message.value.trim();

        const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        const isValidPhone = /^0\d{9}$/.test(phone); // Număr românesc

        if (!isValidEmail) {
            setContactStatus({
                message: "Adresa de email nu este validă.",
                success: false,
            });
            return;
        }

        if (!isValidPhone) {
            setContactStatus({
                message:
                    "Numărul de telefon trebuie să aibă 10 cifre și să înceapă cu 0.",
                success: false,
            });
            return;
        }

        emailjs
            .sendForm(
                "service_p8d703k",
                "template_lfv6klb",
                formEl,
                "BGDnmfh9gasmMLC2U",
            )
            .then(
                () => {
                    setContactStatus({
                        message: "Mesaj trimis cu succes!",
                        success: true,
                    });
                    formEl.reset();
                },
                (error) => {
                    console.error("EmailJS error:", error);
                    setContactStatus({
                        message: "Eroare la trimiterea mesajului.",
                        success: false,
                    });
                },
            );
    };

    const subtotal = cartItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const isPickup = formData.deliveryType === "ridicare";
    const discountedSubtotal = subtotal * ((100 - discount) / 100);
    const transportFee = isPickup ? 0 : discountedSubtotal >= 6000 ? 0 : 1800;
    const total = discountedSubtotal + transportFee;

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
                setPromoStatus(`Cod valid: -${data.discount}%`);
            } else {
                setDiscount(0);
                setPromoStatus("Cod invalid");
            }
        } catch {
            setPromoStatus("Eroare la validare cod");
        }
    };

    // ----- Checkout (same flow) -----
    const handleCheckout = async () => {
        if (
            !formData.name ||
            !formData.phone ||
            !formData.email ||
            !formData.deliveryType ||
            !formData.paymentMethod ||
            !formData.street ||
            !formData.city
        ) {
            setFormErrors({
                general: "Te rugăm să completezi toate câmpurile obligatorii.",
            });
            return;
        }
        if (!captchaToken) {
            setFormErrors({
                general: "Te rugăm să confirmi că nu ești robot.",
            });
            return;
        }
        if (formData.scheduledHour !== "asap" && !formData.scheduledDate) {
            setFormErrors({
                general: "Te rugăm să selectezi o dată pentru livrare.",
            });
            return;
        }

        // Validate selected date is between minOrderDate and maxOrderDate
        if (formData.scheduledDate) {
            const selectedDate = new Date(formData.scheduledDate);
            const minDate = new Date(minOrderDate);
            const maxDate = new Date(maxOrderDate);

            if (selectedDate < minDate || selectedDate > maxDate) {
                setFormErrors({
                    general:
                        `Poți programa livrarea doar începând cu ` +
                        `${minOrderDate.split("-").reverse().join(".")} ` +
                        `și până la ${maxOrderDate
                            .split("-")
                            .reverse()
                            .join(".")}.`,
                });
                return;
            }
        }

        if (formData.paymentMethod === "cash") {
            sendOrderEmail();
            return;
        }

        // Al doilea click ar refolosi tokenul și ar fi refuzat.
        if (placingOrder.current) return;
        placingOrder.current = true;

        const fail = (message) => {
            resetCaptcha();
            setFormErrors({
                general:
                    message ||
                    "Nu am putut porni plata. Te rugăm să încerci din nou.",
            });
        };

        try {
            // Prețurile, discountul și transportul se calculează pe server,
            // din prețurile reale Stripe — aici trimitem doar produsele alese.
            const response = await fetch("/create-checkout-session", {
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
                    promoCode: promoCode.trim(),
                    orderData: {
                        ...formData,
                        scheduledDate: formData.scheduledDate || minOrderDate,
                        scheduledTime:
                            formData.scheduledHour === "asap"
                                ? "La orice oră"
                                : formData.scheduledHour,
                    },
                    recaptchaToken: captchaToken,
                }),
            });

            localStorage.setItem(
                "osu_order_data",
                JSON.stringify({ formData, items: cartItems, discount, total }),
            );

            const session = await response.json();
            if (session.id) {
                const stripe = await stripePromise;
                stripe.redirectToCheckout({ sessionId: session.id });
            } else {
                fail(session.error);
            }
        } catch (error) {
            console.error("Checkout error:", error);
            fail();
        } finally {
            placingOrder.current = false;
        }
    };

    // ----- Email (cash) -----
    const sendOrderEmail = () => {
        const emailData = {
            name: formData.name,
            phone: formData.phone,
            email: formData.email,
            deliveryType: formData.deliveryType,
            paymentMethod: formData.paymentMethod,
            street: formData.street,
            apartment: formData.apartment,
            staircase: formData.staircase,
            floor: formData.floor,
            city: formData.city,
            notes: formData.notes,
            scheduledDate: formData.scheduledDate || "Azi",
            scheduledHour: formData.scheduledHour || "La orice oră",
            items: cartItems
                .map((item) => {
                    const originalTotal = (item.qty * item.price) / 100;
                    const discountedTotal =
                        originalTotal * ((100 - discount) / 100);
                    return discount > 0
                        ? `${item.name} (${item.option}) x ${
                              item.qty
                          } = ${discountedTotal.toFixed(
                              2,
                          )} RON (redus din ${originalTotal.toFixed(
                              2,
                          )} RON, -${discount}%)`
                        : `${item.name} (${item.option}) x ${
                              item.qty
                          } = ${originalTotal.toFixed(2)} RON`;
                })
                .join("\n"),
            total: (total / 100).toFixed(2),
        };

        emailjs
            .send(
                "service_p8d703k",
                "template_x3q7wos",
                emailData,
                "BGDnmfh9gasmMLC2U",
            )
            .then(() => {
                setOrderSuccessMessage("✅ Comanda a fost trimisă cu succes!");
                localStorage.removeItem(CART_KEY);
                closeCart();
                setTimeout(() => {
                    setOrderSuccessMessage("");
                    window.location.reload();
                }, 4000);
            })
            .catch((error) => console.error("EmailJS error:", error));
    };

    // ----- Time options -----
    function generateTimeOptions(startHour, endHour, stepMinutes) {
        const options = [];
        for (let h = startHour; h <= endHour; h++) {
            options.push(`${h.toString().padStart(2, "0")}:00`);
            if (stepMinutes === 30 && h < endHour)
                options.push(`${h.toString().padStart(2, "0")}:30`);
        }
        return options;
    }
    function generateTimeOptionsDynamic(selectedDate) {
        const now = new Date();
        const todayStr = now.toISOString().split("T")[0];
        if (selectedDate === todayStr) {
            const nextHour = now.getHours() + 2;
            const startHour = Math.min(Math.max(nextHour, 10), 21);
            return generateTimeOptions(startHour, 21, 30);
        }
        return generateTimeOptions(10, 21, 30);
    }

    const totalItemCount = cartItems.reduce((s, i) => s + i.qty, 0);

    const savings = BUNDLE_PRODUCT.originalPrice - BUNDLE_PRODUCT.basePrice;

    return (
        <SiteLayout
            totalItemCount={totalItemCount}
            subtotal={subtotal}
            setIsCartOpen={openCart}
        >
            <main className="max-w-6xl mx-auto py-10 md:px-6 pt-[120px] md:pt-[130px]">
                <div className="flex items-center my-4 px-4 md:px-0">
                    <Link
                        href="/magazin"
                        className="flex items-center text-emerald-800 hover:text-emerald-600 focus:outline-none"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            className="h-6 w-6 mr-1"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M15 19l-7-7 7-7"
                            />
                        </svg>
                        <span className="text-lg">Înapoi la Magazin</span>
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
                                {canStillOrder && (
                                    <span className="rounded-full bg-[#ffcf7a] px-3 py-1.5 text-[#194039]">
                                        Comandă până pe{" "}
                                        {lastOrderDateObj.getDate()} decembrie
                                        pentru livrare până în Ajun
                                    </span>
                                )}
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

                {/* ---------------- INFO STRIP ---------------- */}
                <section className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 px-4 md:px-0">
                    {[
                        {
                            icon: ICONS.truck,
                            title: "Livrare la ușa ta",
                            text: `În ${DELIVERY_CITIES}.`,
                        },
                        {
                            icon: ICONS.gift,
                            title: "Transport gratuit peste 60 lei",
                            text: "Sub 60 lei, transportul e 18 lei. Doi cozonaci și ai scăpat de el.",
                        },
                        {
                            icon: ICONS.calendar,
                            title: "Tu alegi ziua",
                            text: "Programezi livrarea cu cel puțin 2 zile înainte, până pe 24 decembrie.",
                        },
                    ].map((b) => (
                        <div
                            key={b.title}
                            className="flex items-start gap-3 rounded-2xl bg-[#fbf5ea] p-4 ring-1 ring-[#eadfc9]"
                        >
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#194039] text-[#fbf5ea]">
                                <Icon d={b.icon} className="w-6 h-6" />
                            </span>
                            <div>
                                <p className="font-bold text-[#194039]">
                                    {b.title}
                                </p>
                                <p className="text-sm text-gray-600">
                                    {b.text}
                                </p>
                            </div>
                        </div>
                    ))}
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
            <section id="locatie" className=" mx-auto py-10 text-center">
                <h2 className="text-3xl font-bold mb-6">
                    Vrei să ne vizitezi?
                </h2>
                <p className="text-gray-600 mb-10">
                    Aici este locația noastră!
                </p>

                <div className="w-full h-96 overflow-hidden shadow-lg border border-gray-300">
                    <iframe
                        title="Locație Osu"
                        width="100%"
                        height="100%"
                        frameBorder="0"
                        style={{ border: 0 }}
                        src="https://www.google.com/maps/embed?pb=!1m14!1m8!1m3!1d499.0492402131647!2d25.564468792704826!3d45.664276020213336!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x40b35b0050861a07%3A0xcd6693c330236943!2zT8iYVSBLdXJ0b3MgyJlpIExhbmdvyJk!5e0!3m2!1sen!2sro!4v1750363162698!5m2!1sen!2sro"
                        allowFullScreen=""
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        className="w-full h-full"
                    ></iframe>
                </div>
            </section>
            <section
                id="contact"
                className="max-w-3xl mx-auto px-4 py-10 text-center"
            >
                <h2 className="text-3xl font-bold mb-6">Contactează-ne</h2>
                <p className="text-gray-600 mb-10">
                    Ai alte întrebări? Lasă-ne un mesaj și revenim rapid!
                </p>

                <form ref={form} onSubmit={sendEmail} className="space-y-6">
                    <input
                        type="text"
                        name="user_name"
                        placeholder="Nume"
                        required
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 shadow-sm placeholder-italic placeholder-gray-400 focus:ring-2 focus:ring-emerald-800 focus:outline-none"
                    />
                    <input
                        type="email"
                        name="user_email"
                        placeholder="Email"
                        required
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 shadow-sm placeholder-italic placeholder-gray-400 focus:ring-2 focus:ring-emerald-800 focus:outline-none"
                    />
                    <input
                        type="tel"
                        name="user_phone"
                        placeholder="Telefon"
                        required
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 shadow-sm placeholder-italic placeholder-gray-400 focus:ring-2 focus:ring-emerald-800 focus:outline-none"
                    />
                    <textarea
                        name="message"
                        rows="5"
                        placeholder="Mesaj"
                        required
                        className="w-full border border-gray-300 rounded-lg px-4 py-3 shadow-sm placeholder-italic placeholder-gray-400 focus:ring-2 focus:ring-emerald-800 focus:outline-none"
                    ></textarea>
                    {contactStatus.message && (
                        <p
                            className={`text-sm ${
                                contactStatus.success
                                    ? "text-green-600"
                                    : "text-red-600"
                            }`}
                        >
                            {contactStatus.message}
                        </p>
                    )}

                    <button
                        type="submit"
                        className="bg-emerald-800 text-white px-6 py-3 rounded-full font-bold hover:bg-red-500 transition"
                    >
                        Trimite mesajul
                    </button>
                </form>
            </section>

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

            {/* Added-to-cart toast */}
            {addedToast && (
                <div
                    role="status"
                    className="cozo-toast fixed left-1/2 bottom-24 md:bottom-8 z-40 flex w-[calc(100%-2rem)] max-w-sm items-center gap-3 rounded-2xl bg-[#194039] px-4 py-3 text-white shadow-2xl ring-1 ring-white/10"
                >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f24738]">
                        <Icon d={ICONS.check} className="w-5 h-5" />
                    </span>
                    <p className="flex-1 text-sm leading-snug">
                        <strong>{addedToast}</strong> a fost adăugat în coș.
                    </p>
                    <button
                        type="button"
                        onClick={openCart}
                        className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#194039] hover:bg-[#ffcf7a]"
                    >
                        Vezi coșul
                    </button>
                </div>
            )}

            {/* Success toast */}
            {orderSuccessMessage && (
                <div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50">
                    <div className="bg-white text-emerald-800 text-xl font-bold px-6 py-4 rounded-lg shadow-xl text-center max-w-md w-full">
                        {orderSuccessMessage}
                    </div>
                </div>
            )}

            {/* Cart modal */}
            <CartModal
                isOpen={isCartOpen}
                showCart={showCart}
                closeCart={closeCart}
                cartRef={cartRef}
                cartItems={cartItems}
                updateQuantity={updateQuantity}
                promoCode={promoCode}
                setPromoCode={setPromoCode}
                applyPromoCode={applyPromoCode}
                promoStatus={promoStatus}
                discount={discount}
                subtotal={subtotal}
                total={total}
                transportFee={transportFee}
                formData={formData}
                setFormData={setFormData}
                isPhoneValid={isPhoneValid}
                isEmailValid={isEmailValid}
                formErrors={formErrors}
                setFormErrors={setFormErrors}
                captchaRef={captchaRef}
                setCaptchaToken={setCaptchaToken}
                minOrderDate={minOrderDate}
                maxOrderDate={maxOrderDate}
                generateTimeOptionsDynamic={generateTimeOptionsDynamic}
                handleCheckout={handleCheckout}
                form={form}
            />
        </SiteLayout>
    );
}

/* ---------------- Cart Modal Component (reused styling) ---------------- */
function CartModal({
    isOpen,
    showCart,
    closeCart,
    cartRef,
    cartItems,
    updateQuantity,
    promoCode,
    setPromoCode,
    applyPromoCode,
    promoStatus,
    discount,
    subtotal,
    total,
    transportFee,
    formData,
    setFormData,
    isPhoneValid,
    isEmailValid,
    formErrors,
    setFormErrors,
    captchaRef,
    setCaptchaToken,
    minOrderDate,
    maxOrderDate,
    generateTimeOptionsDynamic,
    handleCheckout,
    form,
}) {
    return (
        showCart && (
            <div
                className={`fixed inset-0 bg-black/50 flex items-center justify-center z-50 transition-opacity duration-300 ${
                    isOpen ? "opacity-100" : "opacity-0"
                }`}
            >
                <div
                    className={`bg-white rounded-lg shadow-xl transform transition-all duration-300 ${
                        isOpen ? "scale-100 opacity-100" : "scale-95 opacity-0"
                    }`}
                >
                    <div
                        className="bg-white p-6 rounded-lg shadow-xl max-w-md w-full relative overflow-y-auto max-h-[90vh] sm:max-h-screen"
                        ref={cartRef}
                    >
                        <button
                            onClick={() => closeCart()}
                            className="absolute top-2 right-2 text-gray-500 hover:text-black text-3xl w-10 h-10 flex items-center justify-center"
                        >
                            ×
                        </button>
                        <h3 className="text-2xl font-bold mb-4">
                            Coș de cumpărături
                        </h3>
                        {cartItems.length === 0 ? (
                            <p className="text-gray-600">Coșul este gol.</p>
                        ) : (
                            <>
                                <ul className="mb-4">
                                    {cartItems.map((item) => {
                                        const fullPrice =
                                            (item.price * item.qty) / 100;
                                        const discountedPrice =
                                            fullPrice *
                                            ((100 - discount) / 100);
                                        return (
                                            <li
                                                key={item.cartKey}
                                                className="flex justify-between items-center mb-2"
                                            >
                                                <div>
                                                    <div>
                                                        {item.name}{" "}
                                                        {item.option &&
                                                            `(${item.option})`}
                                                    </div>
                                                    <div className="text-sm text-gray-600 placeholder-italic">
                                                        {discount > 0 ? (
                                                            <>
                                                                <span className="line-through mr-2">
                                                                    {fullPrice.toFixed(
                                                                        2,
                                                                    )}{" "}
                                                                    RON
                                                                </span>
                                                                <span className="text-green-600 font-semibold">
                                                                    {discountedPrice.toFixed(
                                                                        2,
                                                                    )}{" "}
                                                                    RON
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <span>
                                                                {fullPrice.toFixed(
                                                                    2,
                                                                )}{" "}
                                                                RON
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex items-center space-x-2">
                                                    <button
                                                        onClick={() =>
                                                            updateQuantity(
                                                                item.cartKey,
                                                                -1,
                                                            )
                                                        }
                                                        className="px-2 py-1 bg-gray-200 rounded"
                                                    >
                                                        -
                                                    </button>
                                                    <span>{item.qty}</span>
                                                    <button
                                                        onClick={() =>
                                                            updateQuantity(
                                                                item.cartKey,
                                                                1,
                                                            )
                                                        }
                                                        className="px-2 py-1 bg-gray-200 rounded"
                                                    >
                                                        +
                                                    </button>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </>
                        )}
                        {/* Promo code */}
                        {/* <div className="mb-4">
                            <label
                                htmlFor="promo"
                                className="block text-sm font-medium text-gray-700"
                            >
                                Cod promoțional:
                            </label>
                            <div className="flex flex-col sm:flex-row sm:space-x-2 mt-1 space-y-2 sm:space-y-0">
                                <input
                                    type="text"
                                    id="promo"
                                    value={promoCode}
                                    onChange={(e) =>
                                        setPromoCode(e.target.value)
                                    }
                                    className="flex-1 border border-gray-300 rounded-md shadow-sm px-3 py-2 placeholder-italic"
                                />
                                <button
                                    onClick={applyPromoCode}
                                    className="w-full sm:w-auto px-4 py-2 bg-emerald-800 text-white rounded hover:bg-red-500 font-bold"
                                >
                                    Aplică
                                </button>
                            </div>
                            {promoStatus && (
                                <p className="text-sm mt-1 text-gray-600">
                                    {promoStatus}
                                </p>
                            )}
                        </div> */}
                        {/* Totals */}
                        <p className="text-lg font-semibold mt-4">
                            Subtotal:{" "}
                            {discount > 0 ? (
                                <>
                                    <span className="line-through mr-2">
                                        {(subtotal / 100).toFixed(2)} RON
                                    </span>
                                    <span>
                                        {(
                                            (subtotal *
                                                ((100 - discount) / 100)) /
                                            100
                                        ).toFixed(2)}{" "}
                                        RON
                                    </span>
                                </>
                            ) : (
                                <span>{(subtotal / 100).toFixed(2)} RON</span>
                            )}
                        </p>
                        <p className="text-sm text-gray-700 my-2 italic">
                            {formData.deliveryType === "ridicare"
                                ? "Ridicare personală – fără cost transport"
                                : transportFee > 0
                                  ? `+ Transport: ${(
                                        transportFee / 100
                                    ).toFixed(2)} RON (gratuit peste 60 RON)`
                                  : "Transport gratuit (comenzi peste 60 RON)"}
                        </p>
                        <p className="text-lg font-semibold mb-4">
                            Total: <span>{(total / 100).toFixed(2)} RON</span>
                        </p>
                        <textarea
                            className="w-full border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-4 placeholder-italic"
                            placeholder="Mențiuni/Observații (opțional)"
                            value={formData.notes}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    notes: e.target.value,
                                })
                            }
                        ></textarea>
                        {/* Delivery details */}
                        <h3 className="text-2xl font-bold my-4">
                            Detalii de livrare
                        </h3>
                        <input
                            required
                            className="w-full border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                            type="text"
                            placeholder="Nume și prenume *"
                            value={formData.name}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    name: e.target.value,
                                })
                            }
                        />
                        <input
                            required
                            className={`w-full border ${
                                !isPhoneValid && formData.phone
                                    ? "border-red-500"
                                    : "border-gray-300"
                            } rounded-md shadow-sm px-3 py-2 mb-1 placeholder-italic`}
                            type="tel"
                            placeholder="Telefon *"
                            value={formData.phone}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    phone: e.target.value,
                                })
                            }
                        />
                        {!isPhoneValid && formData.phone && (
                            <p className="text-red-600 text-sm mb-2">
                                Număr invalid. Ex.: 07XXXXXXXX
                            </p>
                        )}
                        <input
                            required
                            className={`w-full border ${
                                !isEmailValid && formData.email
                                    ? "border-red-500"
                                    : "border-gray-300"
                            } rounded-md shadow-sm px-3 py-2 mb-1 placeholder-italic`}
                            type="email"
                            placeholder="Email *"
                            value={formData.email}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    email: e.target.value,
                                })
                            }
                        />
                        {!isEmailValid && formData.email && (
                            <p className="text-red-600 text-sm mb-2">
                                Adresa de email nu este validă.
                            </p>
                        )}
                        <h5 className="text-2xl font-bold my-4">Livrare</h5>
                        <>
                            <input
                                required
                                className="w-full border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                                type="text"
                                placeholder="Stradă *"
                                value={formData.street}
                                onChange={(e) =>
                                    setFormData({
                                        ...formData,
                                        street: e.target.value,
                                    })
                                }
                            />
                            <div className="flex gap-2">
                                <input
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                                    type="text"
                                    placeholder="Apartament (opțional)"
                                    value={formData.apartment}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            apartment: e.target.value,
                                        })
                                    }
                                />
                                <input
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                                    type="text"
                                    placeholder="Scară (opțional)"
                                    value={formData.staircase}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            staircase: e.target.value,
                                        })
                                    }
                                />
                            </div>
                            <div className="flex gap-2">
                                <input
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                                    type="text"
                                    placeholder="Etaj (opțional)"
                                    value={formData.floor}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            floor: e.target.value,
                                        })
                                    }
                                />
                                <select
                                    required
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-2 placeholder-italic"
                                    value={formData.city}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            city: e.target.value,
                                        })
                                    }
                                >
                                    <option value="">Localitate *</option>
                                    {[
                                        "Brașov",
                                        "Hărman",
                                        "Ghimbav",
                                        "Cristian",
                                        "Sânpetru",
                                        "Stupini",
                                    ].map((city) => (
                                        <option key={city} value={city}>
                                            {city}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </>
                        <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Livrare programată
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="date"
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 placeholder-italic"
                                    value={
                                        formData.scheduledDate || minOrderDate
                                    }
                                    min={minOrderDate}
                                    max={maxOrderDate}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            scheduledDate: e.target.value,
                                            scheduledHour: "asap",
                                        })
                                    }
                                />

                                <select
                                    className="w-1/2 border border-gray-300 rounded-md shadow-sm px-3 py-2 placeholder-italic"
                                    value={formData.scheduledHour || "asap"}
                                    onChange={(e) =>
                                        setFormData({
                                            ...formData,
                                            scheduledHour: e.target.value,
                                        })
                                    }
                                >
                                    <option value="asap">La orice oră</option>
                                    {generateTimeOptionsDynamic(
                                        formData.scheduledDate || minOrderDate,
                                    ).map((hour) => (
                                        <option key={hour} value={hour}>
                                            {hour}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <h5 className="text-2xl font-bold my-4">
                            Metoda de plată
                        </h5>
                        <select
                            required
                            className="w-full border border-gray-300 rounded-md shadow-sm px-3 py-2 mb-4 placeholder-italic"
                            value={formData.paymentMethod}
                            onChange={(e) =>
                                setFormData({
                                    ...formData,
                                    paymentMethod: e.target.value,
                                })
                            }
                        >
                            <option value="card">Plata cu cardul</option>
                        </select>
                        <p className="mb-4">
                            Pentru plățile cu cash, comanda trebuie plasată la
                            locația fizică.
                        </p>
                        {formErrors.general && (
                            <p className="text-red-600 text-sm mb-2">
                                {formErrors.general}
                            </p>
                        )}
                        <div
                            className="mb-4"
                            style={{
                                transform: "scale(0.85)",
                                transformOrigin: "0 0",
                            }}
                        >
                            <ReCAPTCHA
                                ref={captchaRef}
                                //live
                                sitekey="6LfYzhguAAAAAG6wVUOX6MYNEnCjqUqKslgrlSdm"
                                //test
                                // sitekey="6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
                                onChange={setCaptchaToken}
                            />
                        </div>
                        {cartItems.length === 0 && (
                            <p className="text-red-600 text-sm font-semibold mb-2">
                                Coșul este gol. Adaugă produse pentru a putea
                                plasa comanda.
                            </p>
                        )}
                        <button
                            onClick={handleCheckout}
                            disabled={
                                cartItems.length === 0 ||
                                !isPhoneValid ||
                                !isEmailValid
                            }
                            className={`w-full mt-4 py-2 rounded font-bold transition ${
                                cartItems.length === 0 ||
                                !isPhoneValid ||
                                !isEmailValid
                                    ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                                    : "bg-emerald-800 text-white hover:bg-red-500"
                            }`}
                        >
                            Trimite comanda
                        </button>
                    </div>
                </div>
            </div>
        )
    );
}
