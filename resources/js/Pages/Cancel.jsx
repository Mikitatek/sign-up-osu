import React from "react";
import SiteLayout from "@/Layouts/SiteLayout";
import { ICONS, Icon } from "@/Components/Shop/ui";

export default function Cancel() {
    // back to the page the payment started from
    const back =
        typeof window !== "undefined" &&
        localStorage.getItem("osu_paying_cart") === "osu_cart_cozonaci"
            ? "/editie-speciala"
            : "/magazin";

    return (
        <SiteLayout>
            <main className="flex min-h-[70vh] items-center justify-center px-4 pt-[130px] pb-16">
                <div className="animate-fadeIn w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl ring-1 ring-gray-100">
                    <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                        <Icon d={ICONS.card} className="h-9 w-9" />
                    </span>
                    <h1 className="mt-4 text-2xl font-bold text-[#194039]">
                        Plata a fost anulată
                    </h1>
                    <p className="mt-2 text-gray-600">
                        Nu ți-am luat niciun ban. Coșul tău e încă acolo, așa că
                        poți încerca din nou oricând.
                    </p>
                    <a
                        href={back}
                        className="mt-6 inline-block rounded-full bg-[#194039] px-6 py-3 font-bold text-white hover:bg-[#f24738]"
                    >
                        Înapoi la coș
                    </a>
                </div>
            </main>
        </SiteLayout>
    );
}
