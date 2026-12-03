import React, { useMemo } from "react";

// ----- The shop, in one place -----
export const STORE = {
    name: "Oșu Kurtos și Langos",
    place: "Moara de Lemn",
    street: "Str. Carpaților 57-59",
    city: "Brașov",
    phone: "0723 758 663",
    phoneHref: "tel:+40723758663",
    hours: "08:00 – 04:00",
    opensAt: 8,
    closesAt: 4, // the next morning
    deliveryCities: [
        "Brașov",
        "Hărman",
        "Ghimbav",
        "Cristian",
        "Sânpetru",
        "Stupini",
    ],
};

export const STORE_ADDRESS = `${STORE.place}, ${STORE.street}, ${STORE.city}`;

export const MAP_EMBED_URL = `https://www.google.com/maps?q=${encodeURIComponent(
    `${STORE.place}, Strada Carpaților 57-59, Brașov`,
)}&z=16&output=embed`;

export const MAP_LINK_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${STORE.place}, Strada Carpaților 57-59, Brașov`,
)}`;

/** Is the shop open right now? It closes after midnight. */
export function isStoreOpen(now = new Date()) {
    const h = now.getHours();
    return h >= STORE.opensAt || h < STORE.closesAt;
}

export const lei = (bani) =>
    `${(Math.round(bani) / 100).toFixed(2).replace(".", ",")} lei`;

export function Icon({ d, className = "w-6 h-6", strokeWidth = 1.7 }) {
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
        >
            <path d={d} />
        </svg>
    );
}

export const ICONS = {
    truck: "M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12",
    gift: "M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z",
    calendar:
        "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5",
    check: "m4.5 12.75 6 6 9-13.5",
    cart: "M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z",
    clock: "M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    pin: "M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z",
    phone: "M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 0 0 2.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 0 1-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 0 0-1.091-.852H4.5A2.25 2.25 0 0 0 2.25 4.5v2.25Z",
    store: "M13.5 21v-7.5a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349M3.75 21V9.349m0 0a3.001 3.001 0 0 0 3.75-.615A2.993 2.993 0 0 0 9.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 0 0 2.25 1.016c.896 0 1.7-.393 2.25-1.015a3.001 3.001 0 0 0 3.75.614m-16.5 0a3.004 3.004 0 0 1-.621-4.72l1.189-1.19A1.5 1.5 0 0 1 5.378 3h13.243a1.5 1.5 0 0 1 1.06.44l1.19 1.189a3 3 0 0 1-.621 4.72M6.75 18h3.75a.75.75 0 0 0 .75-.75V13.5a.75.75 0 0 0-.75-.75H6.75a.75.75 0 0 0-.75.75v3.75c0 .414.336.75.75.75Z",
    card: "M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z",
    cash: "M2.25 18.75a60.07 60.07 0 0 1 15.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 0 1 3 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 0 0-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 0 1-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 0 0 3 15h-.75M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm3 0h.008v.008H18V10.5Zm-12 0h.008v.008H6V10.5Z",
    close: "M6 18 18 6M6 6l12 12",
    back: "M15.75 19.5 8.25 12l7.5-7.5",
    arrow: "M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3",
    plus: "M12 4.5v15m7.5-7.5h-15",
    minus: "M19.5 12h-15",
    trash: "m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0",
    tag: "M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z M6 6h.008v.008H6V6Z",
    lock: "M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z",
    search: "m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z",
    sparkles:
        "M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z",
};

// A cross-stitch band, like the trim on the Christmas flyer.
export function FolkBand({ id, className = "" }) {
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

export function FolkStar({ className = "", style }) {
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

export function Snowfall({ count = 36 }) {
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

/** Small "added to cart" toast with a shortcut to the cart. */
export function AddedToast({ text, onOpenCart }) {
    if (!text) return null;
    return (
        <div
            role="status"
            className="cozo-toast fixed left-1/2 bottom-24 md:bottom-8 z-40 flex w-[calc(100%-2rem)] max-w-sm items-center gap-3 rounded-2xl bg-[#194039] px-4 py-3 text-white shadow-2xl ring-1 ring-white/10"
        >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#f24738]">
                <Icon d={ICONS.check} className="w-5 h-5" strokeWidth={2.2} />
            </span>
            <p className="flex-1 text-sm leading-snug">
                <strong>{text}</strong> a fost adăugat în coș.
            </p>
            <button
                type="button"
                onClick={onOpenCart}
                className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#194039] hover:bg-[#ffcf7a]"
            >
                Vezi coșul
            </button>
        </div>
    );
}

/** Full-screen confirmation after a cash order. */
export function OrderPlaced({ show }) {
    if (!show) return null;
    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
            <div className="animate-fadeIn w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <Icon
                        d={ICONS.check}
                        className="w-9 h-9"
                        strokeWidth={2.2}
                    />
                </span>
                <h3 className="mt-4 text-2xl font-bold text-[#194039]">
                    Am primit comanda!
                </h3>
                <p className="mt-2 text-gray-600">
                    Îți trimitem confirmarea pe email. Dacă e nevoie, te sunăm
                    noi.
                </p>
            </div>
        </div>
    );
}
