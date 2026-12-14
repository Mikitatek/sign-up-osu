// The Christmas cozonaci: what they are, and the days they can be delivered.
// Shared by the cozonac order page and the home page, which shows them off.
// Keep the days in step with App\Support\CozonacSchedule on the server.

// `id` is the product slug the server prices the order by.
export const COZONAC_PRODUCTS = [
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
export const BUNDLE_PRODUCT = {
    id: "cozonac-bundle-4x-2026",
    name: "Pachet Cozonaci: 4 Bucăți (unul din fiecare)",
    label: "Pachetul de 4",
    title: "Pachetul cu toți 4 cozonacii",
    tagline:
        "Câte unul din fiecare: nucă, mac, ciocolată cu merișoare și Kinder Bueno cu cereale.",
    description:
        "4 cozonaci artizanali de 750 g, toți înveliți în ciocolată. Perfect pentru masa de sărbători sau ca un cadou.",
    image: "/img/cozonaci-pachet.webp",
    isBundle: true,
    accent: "bg-red-600",
    basePrice: 11990, // charged at checkout (the server's price wins)
    originalPrice: 15960, // 4 × 39,90 lei, for the strike-through
    weights: [{ label: "4 × 750 g", key: "4x750g", priceDelta: 0 }],
    gramaj: "4 × 750 g",
};

export const SELLABLE_IDS = new Set(
    [...COZONAC_PRODUCTS, BUNDLE_PRODUCT].map((p) => p.id),
);

export const COZONAC_PAGE = "/editie-speciala";
export const COZONAC_CART_KEY = "osu_cart_cozonaci";
export const KURTOS_CART_KEY = "osu_cart";

/**
 * The only days cozonaci go out, before Christmas and before New Year: free
 * delivery and pickup at the shop alike.
 */
export const DELIVERY_DAYS = [
    { group: "Înainte de Crăciun", month: 11, day: 22 },
    { group: "Înainte de Crăciun", month: 11, day: 23 },
    { group: "Înainte de Crăciun", month: 11, day: 24 },
    { group: "Înainte de Revelion", month: 11, day: 29 },
    { group: "Înainte de Revelion", month: 11, day: 30 },
];

/** cozonacii se coc la comandă: cel puțin 2 zile înainte */
export const LEAD_DAYS = 2;

/** "22, 23, 24 și 29, 30 decembrie" */
export const DELIVERY_DAYS_TEXT = "22, 23, 24 și 29, 30 decembrie";

const pad = (n) => String(n).padStart(2, "0");
export const localDate = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const WEEKDAYS = [
    "Duminică",
    "Luni",
    "Marți",
    "Miercuri",
    "Joi",
    "Vineri",
    "Sâmbătă",
];

/**
 * What can still be ordered as of `now`: the first day an order can be for,
 * the delivery days still ahead, and the last pickup day.
 */
export function cozonacSchedule(now = new Date()) {
    const year = now.getFullYear();
    const earliest = new Date(year, now.getMonth(), now.getDate() + LEAD_DAYS);
    const lastDay = new Date(year, 11, 30);

    const deliveryDays = DELIVERY_DAYS.map((d) => ({
        ...d,
        date: new Date(year, d.month, d.day),
    }))
        .filter((d) => d.date >= earliest)
        .map((d) => ({
            group: d.group,
            value: localDate(d.date),
            weekday: WEEKDAYS[d.date.getDay()],
            day: d.day,
            month: "decembrie",
        }));

    const month = now.getMonth();
    return {
        earliest: localDate(earliest),
        lastDay: localDate(lastDay),
        deliveryDays,
        /** orders are still taken: one of the days is still far enough ahead */
        open: deliveryDays.length > 0 && (month === 10 || month === 11),
        /** the last day an order can be placed */
        lastOrderDay: new Date(year, 11, 30 - LEAD_DAYS),
    };
}

/** delivery days, grouped for the day buttons in the cart */
export function groupedDays(days) {
    const groups = [];
    for (const d of days) {
        let g = groups.find((x) => x.title === d.group);
        if (!g) groups.push((g = { title: d.group, days: [] }));
        g.days.push(d);
    }
    return groups;
}
