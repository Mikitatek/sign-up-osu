import React, { useRef, useState } from "react";
import emailjs from "@emailjs/browser";
import {
    ICONS,
    Icon,
    MAP_EMBED_URL,
    MAP_LINK_URL,
    STORE,
    isStoreOpen,
} from "@/Components/Shop/ui";

const inputCls =
    "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm placeholder:text-gray-400 focus:border-[#194039] focus:ring-2 focus:ring-[#194039]/20";

/** Where to find us, and a message form, at the bottom of the shop pages. */
export default function VisitAndContact() {
    const form = useRef(null);
    const [status, setStatus] = useState({ message: "", success: null });
    // Google Maps sets its own cookies, so the map loads only on request
    const [showMap, setShowMap] = useState(false);
    const open = isStoreOpen();

    const send = (e) => {
        e.preventDefault();
        const el = form.current;
        const email = el.user_email.value.trim();
        const phone = el.user_phone.value.trim();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setStatus({
                message: "Adresa de email nu este validă.",
                success: false,
            });
            return;
        }
        if (!/^0\d{9}$/.test(phone)) {
            setStatus({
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
                el,
                "BGDnmfh9gasmMLC2U",
            )
            .then(
                () => {
                    setStatus({
                        message: "Mesaj trimis cu succes!",
                        success: true,
                    });
                    el.reset();
                },
                (error) => {
                    console.error("EmailJS error:", error);
                    setStatus({
                        message: "Eroare la trimiterea mesajului.",
                        success: false,
                    });
                },
            );
    };

    return (
        <div className="px-4 md:px-6 pb-16">
            <section id="locatie" className="mx-auto max-w-6xl scroll-mt-32">
                <div className="text-center mb-8">
                    <h2 className="text-3xl md:text-4xl font-bold text-[#194039]">
                        Treci pe la noi
                    </h2>
                    <p className="mt-2 text-gray-600">
                        Kurtos și langoși calzi, scoși chiar atunci din cuptor.
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                    <div className="lg:col-span-2 flex flex-col gap-3">
                        <div className="rounded-3xl bg-[#194039] p-6 text-[#fbf5ea] shadow-xl">
                            <span
                                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${open ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-white/80"}`}
                            >
                                <span
                                    className={`h-2 w-2 rounded-full ${open ? "bg-emerald-300 animate-pulse" : "bg-white/50"}`}
                                />
                                {open
                                    ? "Deschis acum"
                                    : `Închis · deschidem la 0${STORE.opensAt}:00`}
                            </span>
                            <ul className="mt-5 space-y-4">
                                <li className="flex gap-3">
                                    <Icon
                                        d={ICONS.pin}
                                        className="h-6 w-6 shrink-0 text-[#ffcf7a]"
                                    />
                                    <span>
                                        <strong className="block text-white">
                                            {STORE.place}
                                        </strong>
                                        {STORE.street}, {STORE.city}
                                    </span>
                                </li>
                                <li className="flex gap-3">
                                    <Icon
                                        d={ICONS.clock}
                                        className="h-6 w-6 shrink-0 text-[#ffcf7a]"
                                    />
                                    <span>
                                        <strong className="block text-white">
                                            Zilnic {STORE.hours}
                                        </strong>
                                        de luni până duminică
                                    </span>
                                </li>
                                <li className="flex gap-3">
                                    <Icon
                                        d={ICONS.phone}
                                        className="h-6 w-6 shrink-0 text-[#ffcf7a]"
                                    />
                                    <span>
                                        <a
                                            href={STORE.phoneHref}
                                            className="block font-bold text-white hover:underline"
                                        >
                                            {STORE.phone}
                                        </a>
                                        comenzi telefonice
                                    </span>
                                </li>
                            </ul>
                            <a
                                href={MAP_LINK_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#fbf5ea] px-5 py-2.5 text-sm font-bold text-[#194039] hover:bg-white"
                            >
                                Deschide în Google Maps
                                <Icon
                                    d={ICONS.arrow}
                                    className="h-4 w-4"
                                    strokeWidth={2}
                                />
                            </a>
                        </div>
                    </div>

                    <div className="lg:col-span-3 h-80 lg:h-auto min-h-[320px] overflow-hidden rounded-3xl ring-1 ring-gray-200 shadow-sm">
                        {showMap ? (
                            <iframe
                                title={`Locație ${STORE.name}`}
                                src={MAP_EMBED_URL}
                                className="h-full w-full"
                                style={{ border: 0 }}
                                allowFullScreen=""
                                loading="lazy"
                                referrerPolicy="no-referrer-when-downgrade"
                            />
                        ) : (
                            <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#eef3ef] p-6 text-center">
                                <Icon
                                    d={ICONS.pin}
                                    className="h-12 w-12 text-[#f24738]"
                                />
                                <p className="text-lg font-bold text-[#194039]">
                                    {STORE.place}, {STORE.street}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setShowMap(true)}
                                    className="rounded-full bg-[#194039] px-6 py-3 font-bold text-white transition hover:bg-[#245a50]"
                                >
                                    Arată harta
                                </button>
                                <p className="max-w-xs text-xs text-gray-500">
                                    Harta e afișată de Google Maps, care poate
                                    folosi cookie-uri proprii.
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            <section
                id="contact"
                className="mx-auto mt-16 max-w-3xl scroll-mt-32"
            >
                <div className="rounded-3xl bg-[#fbf5ea] p-6 md:p-10 ring-1 ring-[#eadfc9]">
                    <h2 className="text-center text-3xl font-bold text-[#194039]">
                        Scrie-ne
                    </h2>
                    <p className="mt-2 mb-8 text-center text-gray-600">
                        Ai o întrebare sau vrei o comandă mai mare? Îți
                        răspundem repede.
                    </p>

                    <form ref={form} onSubmit={send} className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <input
                                type="text"
                                name="user_name"
                                placeholder="Nume"
                                required
                                className={inputCls}
                            />
                            <input
                                type="email"
                                name="user_email"
                                placeholder="Email"
                                required
                                className={inputCls}
                            />
                            <input
                                type="tel"
                                name="user_phone"
                                placeholder="Telefon"
                                required
                                className={inputCls}
                            />
                        </div>
                        <textarea
                            name="message"
                            rows="4"
                            placeholder="Mesaj"
                            required
                            className={inputCls}
                        />
                        {status.message && (
                            <p
                                className={`text-sm ${status.success ? "text-emerald-700" : "text-red-600"}`}
                            >
                                {status.message}
                            </p>
                        )}
                        <div className="text-center">
                            <button
                                type="submit"
                                className="rounded-full bg-[#194039] px-8 py-3 font-bold text-white transition hover:bg-[#f24738]"
                            >
                                Trimite mesajul
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </div>
    );
}
