import React, { useEffect, useState } from "react";
import ReCAPTCHA from "react-google-recaptcha";
import { ICONS, Icon, STORE, STORE_ADDRESS, lei } from "@/Components/Shop/ui";

export const PHONE_RE = /^07\d{8}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CONTACT_KEY = "osu_checkout_contact";
const REMEMBERED = [
    "name",
    "phone",
    "email",
    "street",
    "apartment",
    "staircase",
    "floor",
    "city",
];

/** The fields a returning customer doesn't have to type again. */
export function rememberedContact() {
    try {
        return JSON.parse(localStorage.getItem(CONTACT_KEY)) || {};
    } catch {
        return {};
    }
}

/** only when the customer asks for it; otherwise anything kept is dropped */
function remember(formData, wanted) {
    if (!wanted) {
        localStorage.removeItem(CONTACT_KEY);
        return;
    }
    const keep = Object.fromEntries(
        REMEMBERED.map((k) => [k, formData[k] ?? ""]),
    );
    localStorage.setItem(CONTACT_KEY, JSON.stringify(keep));
}

const inputCls =
    "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#194039] focus:ring-2 focus:ring-[#194039]/20";

function Field({ label, error, children, className = "" }) {
    return (
        <label className={`block ${className}`}>
            {label && (
                <span className="mb-1 block text-xs font-bold text-gray-600">
                    {label}
                </span>
            )}
            {children}
            {error && (
                <span className="mt-1 block text-xs font-medium text-red-600">
                    {error}
                </span>
            )}
        </label>
    );
}

function Section({ title, children }) {
    return (
        <section className="rounded-2xl bg-white p-4 ring-1 ring-gray-100">
            <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#194039]">
                {title}
            </h4>
            {children}
        </section>
    );
}

function Segmented({ value, onChange, options }) {
    // three choices stack, so the labels stay big and readable
    const layout =
        options.length > 2
            ? "grid grid-cols-1 gap-2"
            : "grid grid-flow-col auto-cols-fr gap-2";
    return (
        <div className={layout}>
            {options.map((o) => (
                <button
                    key={o.value}
                    type="button"
                    onClick={() => onChange(o.value)}
                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left ring-1 transition ${
                        value === o.value
                            ? "bg-[#194039] text-white ring-[#194039] shadow-md"
                            : "bg-white text-gray-800 ring-gray-200 hover:ring-gray-300"
                    }`}
                >
                    <Icon
                        d={o.icon}
                        className={`h-6 w-6 shrink-0 ${value === o.value ? "text-[#ffcf7a]" : "text-[#194039]"}`}
                    />
                    <span>
                        <span className="block text-sm font-bold">
                            {o.label}
                        </span>
                        {o.hint && (
                            <span
                                className={`block text-xs ${value === o.value ? "text-white/75" : "text-gray-500"}`}
                            >
                                {o.hint}
                            </span>
                        )}
                    </span>
                </button>
            ))}
        </div>
    );
}

const TIP_PRESETS = [0, 500, 1000, 1500]; // bani
const MAX_TIP = 20000; // keep in step with CheckoutController::MAX_TIP

/** Fixed amounts, or one the customer types in lei. The value is in bani. */
function TipPicker({ value, onChange }) {
    const [custom, setCustom] = useState(
        () => value > 0 && !TIP_PRESETS.includes(value),
    );
    const chip = (active) =>
        `rounded-xl px-3 py-2.5 text-sm font-bold ring-1 transition ${
            active
                ? "bg-[#194039] text-white ring-[#194039] shadow-md"
                : "bg-white text-gray-800 ring-gray-200 hover:ring-gray-300"
        }`;

    return (
        <div>
            <div className="grid grid-cols-5 gap-2">
                {TIP_PRESETS.map((amount) => (
                    <button
                        key={amount}
                        type="button"
                        onClick={() => {
                            setCustom(false);
                            onChange(amount);
                        }}
                        className={chip(!custom && value === amount)}
                    >
                        {amount === 0 ? "Fără" : `${amount / 100} lei`}
                    </button>
                ))}
                <button
                    type="button"
                    onClick={() => {
                        setCustom(true);
                        onChange(0);
                    }}
                    className={chip(custom)}
                >
                    Altă sumă
                </button>
            </div>
            {custom && (
                <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
                    <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max={MAX_TIP / 100}
                        step="1"
                        autoFocus
                        className={`${inputCls} w-32`}
                        value={value ? value / 100 : ""}
                        onChange={(e) => {
                            const whole = Math.floor(Number(e.target.value) || 0);
                            onChange(Math.min(MAX_TIP, Math.max(0, whole * 100)));
                        }}
                    />
                    lei
                </label>
            )}
            <p className="mt-2 text-xs text-gray-500">
                Opțional. Ajunge întreg la echipa care îți pregătește comanda.
            </p>
        </div>
    );
}

function Row({ label, value, strong, accent }) {
    return (
        <div
            className={`flex items-baseline justify-between ${strong ? "text-base font-bold text-gray-900" : "text-sm text-gray-600"}`}
        >
            <span>{label}</span>
            <span className={accent || ""}>{value}</span>
        </div>
    );
}

/**
 * The cart and the checkout, in a panel that slides in from the right.
 * Step 1 is the cart; step 2 collects the delivery and payment details.
 * Prices here are previews: the server recomputes every total.
 */
export default function CartDrawer({
    open,
    onClose,
    items,
    onQuantity,
    subtotal,
    discount = 0,
    transportFee,
    total,
    freeDeliveryFrom,
    promo = null,
    formData,
    setFormData,
    allowPickup = true,
    allowDelivery = true,
    paymentMethods = ["card", "cash"],
    schedule,
    notice = "",
    blocked = false,
    paused = "",
    error = "",
    submitting = false,
    onSubmit,
    captchaRef,
    onCaptcha,
    title = "Coșul tău",
    cashLabel = "Cash",
}) {
    const [mounted, setMounted] = useState(open);
    const [shown, setShown] = useState(false);
    const [step, setStep] = useState("cart");
    const [promoOpen, setPromoOpen] = useState(false);
    const [keepContact, setKeepContact] = useState(
        () => Object.keys(rememberedContact()).length > 0,
    );

    useEffect(() => {
        if (open) {
            setMounted(true);
            const id = requestAnimationFrame(() =>
                requestAnimationFrame(() => setShown(true)),
            );
            return () => cancelAnimationFrame(id);
        }
        setShown(false);
        const t = setTimeout(() => setMounted(false), 300);
        return () => clearTimeout(t);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => e.key === "Escape" && onClose();
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open, onClose]);

    useEffect(() => {
        if (items.length === 0) setStep("cart");
    }, [items.length]);

    if (!mounted) return null;

    const set = (patch) => setFormData((f) => ({ ...f, ...patch }));
    const isPickup = formData.deliveryType === "ridicare";
    const tip = Math.max(0, Math.round(formData.tip || 0));
    const grandTotal = total + tip;
    const itemCount = items.reduce((s, i) => s + i.qty, 0);
    const discounted = subtotal * ((100 - discount) / 100);
    const missingForFree =
        freeDeliveryFrom && !isPickup
            ? Math.max(0, freeDeliveryFrom - discounted)
            : 0;

    const phoneOk = PHONE_RE.test(formData.phone);
    const emailOk = EMAIL_RE.test(formData.email);
    const addressOk = isPickup || (formData.street.trim() && formData.city);
    const detailsOk = formData.name.trim() && phoneOk && emailOk && addressOk;
    const canSubmit =
        items.length > 0 && detailsOk && !blocked && !paused && !submitting;

    const date = formData.scheduledDate || schedule.minDate;
    // without timeOptions the customer picks only the day (cozonaci)
    const times = schedule.timeOptions?.(date, formData.deliveryType) ?? null;
    // a few fixed days (cozonac deliveries) are shown as big buttons
    const days = schedule.dayOptions?.(formData.deliveryType) ?? null;
    const pickDay = (d) => {
        if (!schedule.timeOptions) {
            set({ scheduledDate: d });
            return;
        }
        const keep = schedule
            .timeOptions(d, formData.deliveryType)
            .includes(formData.scheduledTime);
        set({
            scheduledDate: d,
            scheduledTime: keep ? formData.scheduledTime : schedule.asapLabel,
        });
    };

    // the button has to say plainly that the order means paying
    const submitLabel =
        formData.paymentMethod === "card"
            ? `Plătește ${lei(grandTotal)}`
            : "Comandă cu obligație de plată";

    const submit = () => {
        remember(formData, keepContact);
        onSubmit();
    };

    return (
        <div
            className="fixed inset-0 z-50"
            role="dialog"
            aria-modal="true"
            aria-label={title}
        >
            <div
                className={`absolute inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
                onClick={onClose}
            />

            <aside
                className={`absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#f7f4ee] shadow-2xl transition-transform duration-300 ease-out ${shown ? "translate-x-0" : "translate-x-full"}`}
            >
                {/* header */}
                <header className="flex items-center gap-3 border-b border-black/5 bg-white px-4 py-3">
                    {step === "details" ? (
                        <button
                            type="button"
                            onClick={() => setStep("cart")}
                            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-gray-100"
                            aria-label="Înapoi la coș"
                        >
                            <Icon d={ICONS.back} className="h-5 w-5" />
                        </button>
                    ) : (
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#194039] text-white">
                            <Icon d={ICONS.cart} className="h-5 w-5" />
                        </span>
                    )}
                    <div className="flex-1">
                        <h3 className="text-lg font-bold leading-tight text-[#194039]">
                            {step === "cart" ? title : "Finalizează comanda"}
                        </h3>
                        <p className="text-xs text-gray-500">
                            {step === "cart"
                                ? `${itemCount} ${itemCount === 1 ? "produs" : "produse"}`
                                : `Pasul 2 din 2 · ${allowDelivery ? "livrare" : "ridicare"} și plată`}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-black"
                        aria-label="Închide coșul"
                    >
                        <Icon d={ICONS.close} className="h-5 w-5" />
                    </button>
                </header>

                {/* progress */}
                <div className="flex gap-1.5 bg-white px-4 pb-3">
                    <span className="h-1 flex-1 rounded-full bg-[#194039]" />
                    <span
                        className={`h-1 flex-1 rounded-full transition ${step === "details" ? "bg-[#194039]" : "bg-gray-200"}`}
                    />
                </div>

                {/* ---------- STEP 1: the cart ---------- */}
                <div
                    className={`flex-1 overflow-y-auto px-4 py-4 ${step === "cart" ? "" : "hidden"}`}
                >
                    {items.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center text-center">
                            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#194039] shadow-sm">
                                <Icon d={ICONS.cart} className="h-10 w-10" />
                            </span>
                            <p className="mt-4 text-lg font-bold text-[#194039]">
                                Coșul tău e gol
                            </p>
                            <p className="mt-1 text-sm text-gray-500">
                                Alege ceva bun din meniu și apare aici.
                            </p>
                            <button
                                type="button"
                                onClick={onClose}
                                className="mt-5 rounded-full bg-[#194039] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#f24738]"
                            >
                                Vezi meniul
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {freeDeliveryFrom > 0 && !isPickup && (
                                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-gray-100">
                                    <p className="flex items-center gap-2 text-sm font-medium text-gray-700">
                                        <Icon
                                            d={
                                                missingForFree > 0
                                                    ? ICONS.truck
                                                    : ICONS.gift
                                            }
                                            className="h-5 w-5 text-[#194039]"
                                        />
                                        {missingForFree > 0 ? (
                                            <span>
                                                Mai adaugă{" "}
                                                <strong>
                                                    {lei(missingForFree)}
                                                </strong>{" "}
                                                pentru transport gratuit
                                            </span>
                                        ) : (
                                            <strong className="text-emerald-700">
                                                Ai transport gratuit!
                                            </strong>
                                        )}
                                    </p>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-[#194039] to-emerald-500 transition-all duration-500"
                                            style={{
                                                width: `${Math.min(100, (discounted / freeDeliveryFrom) * 100)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            )}

                            <ul className="space-y-2">
                                {items.map((item) => (
                                    <li
                                        key={item.cartKey}
                                        className="flex gap-3 rounded-2xl bg-white p-2.5 ring-1 ring-gray-100"
                                    >
                                        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-gray-100">
                                            {item.image && (
                                                <img
                                                    src={item.image}
                                                    alt=""
                                                    className="h-full w-full object-contain"
                                                />
                                            )}
                                        </span>
                                        <div className="flex min-w-0 flex-1 flex-col">
                                            <p className="text-sm font-bold leading-snug text-gray-900">
                                                {item.name}
                                            </p>
                                            {item.option && (
                                                <p className="text-xs text-gray-500">
                                                    {item.option}
                                                </p>
                                            )}
                                            <div className="mt-auto flex items-center justify-between pt-1.5">
                                                <span className="text-sm font-bold text-[#194039]">
                                                    {discount > 0 && (
                                                        <span className="mr-1.5 text-xs font-normal text-gray-400 line-through">
                                                            {lei(
                                                                item.price *
                                                                    item.qty,
                                                            )}
                                                        </span>
                                                    )}
                                                    {lei(
                                                        item.price *
                                                            item.qty *
                                                            ((100 - discount) /
                                                                100),
                                                    )}
                                                </span>
                                                <div className="flex items-center rounded-full bg-gray-100">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onQuantity(
                                                                item.cartKey,
                                                                -1,
                                                            )
                                                        }
                                                        className="flex h-8 w-8 items-center justify-center rounded-full text-gray-700 hover:bg-white hover:shadow"
                                                        aria-label={
                                                            item.qty === 1
                                                                ? "Scoate din coș"
                                                                : "Mai puțin"
                                                        }
                                                    >
                                                        <Icon
                                                            d={
                                                                item.qty === 1
                                                                    ? ICONS.trash
                                                                    : ICONS.minus
                                                            }
                                                            className="h-4 w-4"
                                                            strokeWidth={2}
                                                        />
                                                    </button>
                                                    <span className="w-6 text-center text-sm font-bold">
                                                        {item.qty}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            onQuantity(
                                                                item.cartKey,
                                                                1,
                                                            )
                                                        }
                                                        className="flex h-8 w-8 items-center justify-center rounded-full text-gray-700 hover:bg-white hover:shadow"
                                                        aria-label="Mai mult"
                                                    >
                                                        <Icon
                                                            d={ICONS.plus}
                                                            className="h-4 w-4"
                                                            strokeWidth={2}
                                                        />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>

                            {promo && (
                                <div className="rounded-2xl bg-white p-3.5 ring-1 ring-gray-100">
                                    {promoOpen || promo.code ? (
                                        <>
                                            <div className="flex gap-2">
                                                <input
                                                    type="text"
                                                    value={promo.code}
                                                    onChange={(e) =>
                                                        promo.setCode(
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Cod promoțional"
                                                    className={inputCls}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={promo.apply}
                                                    className="rounded-xl bg-[#194039] px-4 text-sm font-bold text-white hover:bg-[#f24738]"
                                                >
                                                    Aplică
                                                </button>
                                            </div>
                                            {promo.status && (
                                                <p
                                                    className={`mt-1.5 text-xs font-medium ${discount > 0 ? "text-emerald-700" : "text-red-600"}`}
                                                >
                                                    {promo.status}
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => setPromoOpen(true)}
                                            className="flex items-center gap-2 text-sm font-bold text-[#194039]"
                                        >
                                            <Icon
                                                d={ICONS.tag}
                                                className="h-5 w-5"
                                            />
                                            Ai un cod promoțional?
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* ---------- STEP 2: delivery and payment ---------- */}
                <div
                    className={`flex-1 space-y-3 overflow-y-auto px-4 py-4 ${step === "details" ? "" : "hidden"}`}
                >
                    {allowPickup && (
                        <Section title="Cum o primești?">
                            <Segmented
                                value={formData.deliveryType}
                                onChange={(v) => set({ deliveryType: v })}
                                options={[
                                    {
                                        value: "livrare",
                                        label: "Livrare",
                                        hint: "la adresa ta",
                                        icon: ICONS.truck,
                                    },
                                    {
                                        value: "ridicare",
                                        label: "Ridicare",
                                        hint: "de la noi, gratuit",
                                        icon: ICONS.store,
                                    },
                                ].filter(
                                    (o) =>
                                        allowDelivery || o.value !== "livrare",
                                )}
                            />
                            {!allowDelivery && (
                                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
                                    Momentan nu facem livrări, doar ridicare.
                                </p>
                            )}
                            {isPickup && (
                                <p className="mt-3 flex items-start gap-2 rounded-xl bg-[#f6ead2]/60 p-3 text-sm text-gray-700">
                                    <Icon
                                        d={ICONS.pin}
                                        className="mt-0.5 h-5 w-5 shrink-0 text-[#f24738]"
                                    />
                                    <span>
                                        <strong>{STORE_ADDRESS}</strong>
                                        <br />
                                        Deschis zilnic {STORE.hours}
                                    </span>
                                </p>
                            )}
                        </Section>
                    )}

                    <Section title="Datele tale">
                        <div className="space-y-2.5">
                            <Field label="Nume și prenume *">
                                <input
                                    className={inputCls}
                                    type="text"
                                    autoComplete="name"
                                    value={formData.name}
                                    onChange={(e) =>
                                        set({ name: e.target.value })
                                    }
                                />
                            </Field>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <Field
                                    label="Telefon *"
                                    error={
                                        formData.phone && !phoneOk
                                            ? "Ex.: 07XXXXXXXX"
                                            : ""
                                    }
                                >
                                    <input
                                        className={`${inputCls} ${formData.phone && !phoneOk ? "border-red-400" : ""}`}
                                        type="tel"
                                        inputMode="numeric"
                                        autoComplete="tel"
                                        placeholder="07XXXXXXXX"
                                        value={formData.phone}
                                        onChange={(e) =>
                                            set({
                                                phone: e.target.value.replace(
                                                    /[\s.-]/g,
                                                    "",
                                                ),
                                            })
                                        }
                                    />
                                </Field>
                                <Field
                                    label="Email *"
                                    error={
                                        formData.email && !emailOk
                                            ? "Adresa nu e validă"
                                            : ""
                                    }
                                >
                                    <input
                                        className={`${inputCls} ${formData.email && !emailOk ? "border-red-400" : ""}`}
                                        type="email"
                                        autoComplete="email"
                                        value={formData.email}
                                        onChange={(e) =>
                                            set({
                                                email: e.target.value.trim(),
                                            })
                                        }
                                    />
                                </Field>
                            </div>
                        </div>
                    </Section>

                    {!isPickup && (
                        <Section title="Adresa de livrare">
                            <div className="space-y-2.5">
                                <Field label="Stradă și număr *">
                                    <input
                                        className={inputCls}
                                        type="text"
                                        autoComplete="street-address"
                                        value={formData.street}
                                        onChange={(e) =>
                                            set({ street: e.target.value })
                                        }
                                    />
                                </Field>
                                <div className="grid grid-cols-3 gap-2">
                                    <Field label="Bloc / Ap.">
                                        <input
                                            className={inputCls}
                                            type="text"
                                            value={formData.apartment}
                                            onChange={(e) =>
                                                set({
                                                    apartment: e.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                    <Field label="Scară">
                                        <input
                                            className={inputCls}
                                            type="text"
                                            value={formData.staircase}
                                            onChange={(e) =>
                                                set({
                                                    staircase: e.target.value,
                                                })
                                            }
                                        />
                                    </Field>
                                    <Field label="Etaj">
                                        <input
                                            className={inputCls}
                                            type="text"
                                            value={formData.floor}
                                            onChange={(e) =>
                                                set({ floor: e.target.value })
                                            }
                                        />
                                    </Field>
                                </div>
                                <Field label="Localitate *">
                                    <select
                                        className={inputCls}
                                        value={formData.city}
                                        onChange={(e) =>
                                            set({ city: e.target.value })
                                        }
                                    >
                                        <option value="">
                                            Alege localitatea
                                        </option>
                                        {STORE.deliveryCities.map((c) => (
                                            <option key={c} value={c}>
                                                {c}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                            </div>
                        </Section>
                    )}

                    <Section
                        title={
                            isPickup ? "Când vii după ea?" : "Când o livrăm?"
                        }
                    >
                        {days && (
                            <div className="mb-3 space-y-3">
                                {days.map((group) => (
                                    <div key={group.title}>
                                        <p className="mb-1.5 text-sm font-bold text-gray-700">
                                            {group.title}
                                        </p>
                                        <div className="grid grid-cols-3 gap-2">
                                            {group.days.map((d) => {
                                                const on = date === d.value;
                                                return (
                                                    <button
                                                        key={d.value}
                                                        type="button"
                                                        onClick={() =>
                                                            pickDay(d.value)
                                                        }
                                                        aria-pressed={on}
                                                        className={`rounded-2xl border-2 px-2 py-2.5 text-center transition ${on ? "border-[#194039] bg-[#194039] text-white" : "border-gray-200 bg-white text-gray-800 hover:border-gray-300"}`}
                                                    >
                                                        <span
                                                            className={`block text-xs ${on ? "text-white/80" : "text-gray-500"}`}
                                                        >
                                                            {d.weekday}
                                                        </span>
                                                        <span className="block text-lg font-bold leading-tight">
                                                            {d.day}
                                                        </span>
                                                        <span
                                                            className={`block text-xs ${on ? "text-white/80" : "text-gray-500"}`}
                                                        >
                                                            {d.month}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                        {(!days || times) && (
                            <div className="grid grid-cols-2 gap-2">
                                {!days && (
                                    <Field label="Ziua">
                                        <input
                                            type="date"
                                            className={inputCls}
                                            value={date}
                                            min={schedule.minDate}
                                            max={schedule.maxDate}
                                            onChange={(e) =>
                                                e.target.value &&
                                                pickDay(e.target.value)
                                            }
                                        />
                                    </Field>
                                )}
                                {times && (
                                    <Field
                                        label="Ora"
                                        className={days ? "col-span-2" : ""}
                                    >
                                        <select
                                            className={inputCls}
                                            value={formData.scheduledTime}
                                            onChange={(e) =>
                                                set({
                                                    scheduledDate: date,
                                                    scheduledTime:
                                                        e.target.value,
                                                })
                                            }
                                        >
                                            <option value={schedule.asapLabel}>
                                                {schedule.asapLabel}
                                            </option>
                                            {times.map((t) => (
                                                <option key={t} value={t}>
                                                    {t}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                )}
                            </div>
                        )}
                        {schedule.hint && (
                            <p className="mt-2 text-xs text-gray-500">
                                {schedule.hint}
                            </p>
                        )}
                    </Section>

                    <Section title="Plata">
                        <Segmented
                            value={formData.paymentMethod}
                            onChange={(v) => set({ paymentMethod: v })}
                            options={paymentMethods.map(
                                (m) =>
                                    ({
                                        card: {
                                            value: "card",
                                            label: "Card online",
                                            hint: "plătești acum",
                                            icon: ICONS.card,
                                        },
                                        card_pos: {
                                            value: "card_pos",
                                            label: isPickup
                                                ? "Card la ridicare"
                                                : "Card la livrare",
                                            hint: isPickup
                                                ? "plătești la noi"
                                                : "plătești la curier",
                                            icon: ICONS.card,
                                        },
                                        cash: {
                                            value: "cash",
                                            label: cashLabel,
                                            hint: isPickup
                                                ? "plătești cash la ridicare"
                                                : "plătești cash la livrare",
                                            icon: ICONS.cash,
                                        },
                                    })[m],
                            )}
                        />
                    </Section>

                    <Section title="Bacșiș">
                        <TipPicker
                            value={tip}
                            onChange={(v) => set({ tip: v })}
                        />
                    </Section>

                    <Section title="Mențiuni">
                        <textarea
                            rows={2}
                            className={inputCls}
                            placeholder="Interfon, indicații pentru curier… (opțional)"
                            value={formData.notes}
                            onChange={(e) => set({ notes: e.target.value })}
                        />
                        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-gray-700">
                            <input
                                type="checkbox"
                                checked={keepContact}
                                onChange={(e) =>
                                    setKeepContact(e.target.checked)
                                }
                                className="mt-0.5 h-5 w-5 rounded border-gray-300 text-[#194039] focus:ring-[#194039]"
                            />
                            <span>
                                Ține minte numele, telefonul și adresa pe acest
                                dispozitiv, pentru comanda următoare.
                            </span>
                        </label>
                    </Section>

                    <div className="origin-left scale-[0.9]">
                        <ReCAPTCHA
                            ref={captchaRef}
                            sitekey="6LfYzhguAAAAAG6wVUOX6MYNEnCjqUqKslgrlSdm"
                            onChange={onCaptcha}
                        />
                    </div>
                </div>

                {/* ---------- footer: totals + action ---------- */}
                {items.length > 0 && (
                    <footer className="border-t border-black/5 bg-white px-4 pb-4 pt-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)]">
                        <div className="space-y-1">
                            <Row label="Subtotal" value={lei(subtotal)} />
                            {discount > 0 && (
                                <Row
                                    label={`Reducere (${discount}%)`}
                                    value={`−${lei(subtotal - discounted)}`}
                                    accent="text-emerald-700 font-medium"
                                />
                            )}
                            <Row
                                label="Transport"
                                value={
                                    isPickup
                                        ? "Gratuit (ridicare)"
                                        : transportFee > 0
                                          ? lei(transportFee)
                                          : "Gratuit"
                                }
                                accent={
                                    transportFee > 0
                                        ? ""
                                        : "text-emerald-700 font-medium"
                                }
                            />
                            {tip > 0 && (
                                <Row label="Bacșiș" value={lei(tip)} />
                            )}
                            <Row label="Total" value={lei(grandTotal)} strong />
                        </div>

                        {step === "details" && (notice || error) && (
                            <p
                                className={`mt-3 rounded-xl px-3 py-2 text-sm font-medium ${error ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}
                            >
                                {error || notice}
                            </p>
                        )}

                        {paused ? (
                            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
                                {paused}
                            </p>
                        ) : step === "cart" ? (
                            <button
                                type="button"
                                onClick={() => setStep("details")}
                                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[#194039] py-3.5 font-bold text-white transition hover:bg-[#f24738] active:scale-[0.99]"
                            >
                                {allowDelivery
                                    ? "Continuă spre livrare"
                                    : "Continuă spre ridicare"}
                                <Icon
                                    d={ICONS.arrow}
                                    className="h-5 w-5"
                                    strokeWidth={2}
                                />
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={submit}
                                disabled={!canSubmit}
                                className={`mt-3 flex w-full items-center justify-center gap-2 rounded-full py-3.5 font-bold transition active:scale-[0.99] ${
                                    canSubmit
                                        ? "bg-[#f24738] text-white shadow-lg shadow-[#f24738]/25 hover:bg-[#d9352a]"
                                        : "cursor-not-allowed bg-gray-200 text-gray-500"
                                }`}
                            >
                                {submitting ? (
                                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                ) : (
                                    <Icon
                                        d={
                                            formData.paymentMethod === "card"
                                                ? ICONS.lock
                                                : ICONS.check
                                        }
                                        className="h-5 w-5"
                                        strokeWidth={2}
                                    />
                                )}
                                {submitting ? "Se trimite…" : submitLabel}
                            </button>
                        )}
                        {step === "details" && (
                            <p className="mt-2 text-center text-xs leading-relaxed text-gray-500">
                                Prin trimiterea comenzii accepți{" "}
                                <a
                                    href="/termeni-si-conditii"
                                    target="_blank"
                                    rel="noopener"
                                    className="font-medium text-[#194039] underline"
                                >
                                    Termenii și condițiile
                                </a>
                                . Datele tale sunt folosite pentru comandă,
                                conform{" "}
                                <a
                                    href="/politica-de-confidentialitate"
                                    target="_blank"
                                    rel="noopener"
                                    className="font-medium text-[#194039] underline"
                                >
                                    Politicii de confidențialitate
                                </a>
                                .
                            </p>
                        )}
                        {step === "details" && !detailsOk && (
                            <p className="mt-2 text-center text-xs text-gray-500">
                                Completează câmpurile marcate cu * ca să poți
                                trimite comanda.
                            </p>
                        )}
                    </footer>
                )}
            </aside>
        </div>
    );
}
