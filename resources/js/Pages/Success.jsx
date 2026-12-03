import React, { useEffect, useState } from "react";
import SiteLayout from "@/Layouts/SiteLayout";
import { ICONS, Icon, STORE } from "@/Components/Shop/ui";

function Card({ tone, icon, title, children }) {
    const tones = {
        ok: "bg-emerald-100 text-emerald-700",
        wait: "bg-gray-100 text-gray-500",
        bad: "bg-red-100 text-red-600",
    };
    return (
        <main className="flex min-h-[70vh] items-center justify-center px-4 pt-[130px] pb-16">
            <div className="animate-fadeIn w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-gray-100">
                <span
                    className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${tones[tone]}`}
                >
                    {icon}
                </span>
                <h1 className="mt-4 text-2xl font-bold text-[#194039]">
                    {title}
                </h1>
                {children}
            </div>
        </main>
    );
}

export default function Success() {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const sessionId = new URLSearchParams(window.location.search).get(
            "session_id",
        );
        if (!sessionId) {
            setError("Nu am găsit plata.");
            setLoading(false);
            return;
        }

        fetch(`/api/stripe/success?session_id=${encodeURIComponent(sessionId)}`)
            .then((res) => res.json())
            .then((data) => {
                if (data.success) {
                    const cart =
                        localStorage.getItem("osu_paying_cart") || "osu_cart";
                    localStorage.removeItem(cart);
                    localStorage.removeItem("osu_paying_cart");
                } else {
                    setError(data.error || "Plata nu a fost confirmată.");
                }
            })
            .catch(() => setError("A apărut o eroare la verificarea plății."))
            .finally(() => setLoading(false));
    }, []);

    return (
        <SiteLayout>
            {loading ? (
                <Card
                    tone="wait"
                    title="Verificăm plata…"
                    icon={
                        <span className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-[#194039]" />
                    }
                >
                    <p className="mt-2 text-gray-600">Durează doar o clipă.</p>
                </Card>
            ) : error ? (
                <Card
                    tone="bad"
                    title="Ceva nu a mers"
                    icon={
                        <Icon
                            d={ICONS.close}
                            className="h-9 w-9"
                            strokeWidth={2.2}
                        />
                    }
                >
                    <p className="mt-2 text-gray-600">{error}</p>
                    <p className="mt-2 text-sm text-gray-500">
                        Dacă ți s-au luat banii, sună-ne la{" "}
                        <a
                            href={STORE.phoneHref}
                            className="font-bold text-[#194039]"
                        >
                            {STORE.phone}
                        </a>
                        .
                    </p>
                    <a
                        href="/magazin"
                        className="mt-6 inline-block rounded-full bg-[#194039] px-6 py-3 font-bold text-white hover:bg-[#f24738]"
                    >
                        Înapoi la magazin
                    </a>
                </Card>
            ) : (
                <Card
                    tone="ok"
                    title="Plata a reușit!"
                    icon={
                        <Icon
                            d={ICONS.check}
                            className="h-9 w-9"
                            strokeWidth={2.2}
                        />
                    }
                >
                    <p className="mt-2 text-gray-600">
                        Mulțumim! Ne apucăm de comanda ta. Îți trimitem
                        confirmarea pe email.
                    </p>
                    <ol className="mt-6 space-y-2 text-left text-sm">
                        {[
                            "Plata e confirmată",
                            "Pregătim comanda",
                            "Te anunțăm când pleacă spre tine",
                        ].map((step, i) => (
                            <li
                                key={step}
                                className="flex items-center gap-3 rounded-xl bg-[#fbf5ea] px-3 py-2"
                            >
                                <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === 0 ? "bg-emerald-600 text-white" : "bg-white text-[#194039] ring-1 ring-[#eadfc9]"}`}
                                >
                                    {i === 0 ? "✓" : i + 1}
                                </span>
                                {step}
                            </li>
                        ))}
                    </ol>
                    <a
                        href="/magazin"
                        className="mt-6 inline-block rounded-full bg-[#194039] px-6 py-3 font-bold text-white hover:bg-[#f24738]"
                    >
                        Înapoi la magazin
                    </a>
                </Card>
            )}
        </SiteLayout>
    );
}
