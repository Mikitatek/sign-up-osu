import Modal from "@/Components/Modal";
import AuthenticatedLayout from "@/Layouts/AuthenticatedLayout";
import { Head, Link, router, usePage } from "@inertiajs/react";
import { useEffect, useMemo, useRef, useState } from "react";

const REFRESH_MS = 30000;

const lei = (bani) => `${(bani / 100).toFixed(2)} RON`;

const time = (iso) =>
    iso
        ? new Date(iso).toLocaleString("ro-RO", {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
          })
        : "";

// "2026-12-22" → „marți, 22 dec.”
const day = (date) =>
    date
        ? new Date(`${date}T00:00:00`).toLocaleDateString("ro-RO", {
              weekday: "long",
              day: "numeric",
              month: "short",
          })
        : "Fără zi aleasă";

const COLUMNS = [
    { status: "placed", title: "De acceptat", tone: "border-red-300 bg-red-50" },
    { status: "accepted", title: "Acceptate", tone: "border-amber-200 bg-amber-50" },
    { status: "preparing", title: "În preparare", tone: "border-amber-200 bg-amber-50" },
    { status: "ready", title: "Gata", tone: "border-sky-200 bg-sky-50" },
    { status: "out_for_delivery", title: "În livrare", tone: "border-sky-200 bg-sky-50" },
    { status: "completed", title: "Finalizate", tone: "border-emerald-200 bg-emerald-50" },
    { status: "cancelled", title: "Anulate", tone: "border-gray-200 bg-gray-100" },
];

const TITLES = Object.fromEntries(COLUMNS.map((c) => [c.status, c.title]));

const FINISHED = ["completed", "cancelled"];

const canDrop = (order, status) =>
    status === "cancelled"
        ? order.can_cancel
        : order.allowed_moves.includes(status);

function Tabs({ tab, counts }) {
    const tabs = [
        { key: "site", label: "Osu" },
        { key: "cozonaci", label: "Cozonaci" },
    ];

    return (
        <div className="flex gap-2 border-b border-gray-200">
            {tabs.map(({ key, label }) => {
                const active = key === tab;
                const { waiting, open } = counts[key];
                return (
                    <Link
                        key={key}
                        href={route("dashboard.orders", { tab: key })}
                        preserveScroll
                        className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 font-semibold ${
                            active
                                ? "border-emerald-800 text-emerald-900"
                                : "border-transparent text-gray-500 hover:text-gray-800"
                        }`}
                    >
                        {label}
                        {waiting > 0 && (
                            <span
                                className="rounded-full bg-red-600 px-2 text-xs text-white"
                                title="De acceptat"
                            >
                                {waiting}
                            </span>
                        )}
                        <span
                            className="rounded-full bg-gray-200 px-2 text-xs text-gray-700"
                            title="Comenzi deschise"
                        >
                            {open}
                        </span>
                    </Link>
                );
            })}
        </div>
    );
}

function Production({ production }) {
    if (production.length === 0) {
        return null;
    }

    return (
        <section className="rounded-lg border border-amber-200 bg-white p-4 shadow-sm">
            <h3 className="font-bold">De copt</h3>
            <p className="text-sm text-gray-500">
                Comenzile încă nemarcate „Gata”, pe ziua în care pleacă sau
                sunt ridicate.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {production.map((group) => (
                    <div
                        key={group.date ?? "none"}
                        className="rounded border border-gray-200 p-3"
                    >
                        <p className="font-semibold capitalize">
                            {day(group.date)}
                        </p>
                        <p className="text-xs text-gray-500">
                            {group.orders}{" "}
                            {group.orders === 1 ? "comandă" : "comenzi"}
                        </p>
                        <ul className="mt-2 text-sm">
                            {group.items.map((item) => (
                                <li
                                    key={item.name}
                                    className="flex justify-between gap-2"
                                >
                                    <span>{item.name}</span>
                                    <span className="font-bold">
                                        {item.quantity}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </section>
    );
}

function OrderCard({ order, busy, onMove, onAdvance, onCancel, onDragStart, onDragEnd }) {
    const finished = FINISHED.includes(order.status);
    const [open, setOpen] = useState(!finished);

    useEffect(() => setOpen(!finished), [finished]);

    const moveTo = (event) => {
        const to = event.target.value;
        event.target.value = "";
        if (to === "cancelled") {
            onCancel(order);
        } else if (to) {
            onMove(order, to);
        }
    };

    const menu = order.allowed_moves.length > 0 || order.can_cancel;

    return (
        <div
            draggable={menu && !busy}
            onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(order.id));
                onDragStart(order);
            }}
            onDragEnd={onDragEnd}
            className={`rounded-lg border border-gray-200 bg-white p-3 shadow-sm ${
                menu ? "cursor-grab active:cursor-grabbing" : ""
            } ${busy ? "opacity-60" : ""}`}
        >
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="flex w-full items-start justify-between gap-2 text-left"
            >
                <span>
                    <span className="block font-bold">{order.number}</span>
                    <span className="block text-xs text-gray-500">
                        Plasată la {time(order.placed_at)}
                    </span>
                </span>
                <span className="text-right text-sm font-semibold">
                    {lei(order.total)}
                </span>
            </button>

            {order.is_cozonac && (
                <p className="mt-2 rounded bg-amber-100 px-2 py-1 text-sm font-semibold capitalize text-amber-900">
                    {order.delivery_type === "ridicare" ? "Ridicare" : "Livrare"}
                    {" · "}
                    {day(order.scheduled_date)}
                </p>
            )}

            <ul className="mt-2 space-y-1 text-sm">
                {order.items.map((item, index) => (
                    <li key={index}>
                        <div className="flex justify-between gap-2">
                            <span>
                                <span className="font-semibold">
                                    {item.quantity} ×
                                </span>{" "}
                                {item.name}
                                {item.option && item.option !== "-"
                                    ? ` (${item.option})`
                                    : ""}
                            </span>
                            {item.unit_amount != null && (
                                <span className="shrink-0 font-semibold">
                                    {lei(item.unit_amount * item.quantity)}
                                </span>
                            )}
                        </div>
                        {item.unit_amount != null && item.quantity > 1 && (
                            <p className="text-right text-xs text-gray-500">
                                {lei(item.unit_amount)} / buc.
                            </p>
                        )}
                    </li>
                ))}
                {order.discount_percent > 0 && (
                    <li className="flex justify-between gap-2 text-gray-600">
                        <span>Reducere</span>
                        <span>−{order.discount_percent}%</span>
                    </li>
                )}
                {order.tip > 0 && (
                    <li className="flex justify-between gap-2 text-emerald-800">
                        <span>Bacșiș</span>
                        <span className="font-semibold">{lei(order.tip)}</span>
                    </li>
                )}
                {order.transport_fee > 0 && (
                    <li className="flex justify-between gap-2 text-gray-600">
                        <span>Transport</span>
                        <span>{lei(order.transport_fee)}</span>
                    </li>
                )}
            </ul>

            {open && (
                <div className="mt-2 space-y-0.5 border-t border-gray-100 pt-2 text-sm text-gray-700">
                    <p>
                        {order.contact_name} ·{" "}
                        <a
                            href={`tel:${order.contact_phone}`}
                            className="text-emerald-800 underline"
                        >
                            {order.contact_phone}
                        </a>
                    </p>
                    <p>
                        {order.delivery_type === "ridicare"
                            ? "Ridicare personală"
                            : `Livrare: ${order.address}`}
                    </p>
                    {!order.is_cozonac && <p>Când: {order.schedule}</p>}
                    <p>{order.payment_label}</p>
                    {order.notes && (
                        <p className="rounded bg-yellow-50 px-1">
                            Observații: {order.notes}
                        </p>
                    )}
                    {order.status === "cancelled" && (
                        <>
                            <p>Motiv: {order.cancellation_reason}</p>
                            {order.refunded && (
                                <p>Plata a fost returnată pe card.</p>
                            )}
                        </>
                    )}
                    {order.finished_at && (
                        <p className="text-gray-500">
                            {order.status_label} la {time(order.finished_at)}
                        </p>
                    )}
                </div>
            )}

            {order.next_action && (
                <button
                    type="button"
                    onClick={() => onAdvance(order)}
                    disabled={busy}
                    className="mt-3 w-full rounded bg-emerald-800 py-2 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                    {busy ? "Se salvează..." : order.next_action}
                </button>
            )}

            {menu && (
                <select
                    defaultValue=""
                    onChange={moveTo}
                    disabled={busy}
                    aria-label={`Schimbă statusul comenzii ${order.number}`}
                    className="mt-2 w-full rounded border-gray-300 py-1.5 text-sm text-gray-700"
                >
                    <option value="" disabled>
                        Mută în…
                    </option>
                    {order.allowed_moves.map((status) => (
                        <option key={status} value={status}>
                            {TITLES[status]}
                        </option>
                    ))}
                    {order.can_cancel && (
                        <option value="cancelled">
                            {order.status === "placed"
                                ? "Refuză comanda…"
                                : "Anulează comanda…"}
                        </option>
                    )}
                </select>
            )}
        </div>
    );
}

function CancelModal({ order, onClose }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        setReason("");
        setError("");
    }, [order?.id]);

    const declining = order?.status === "placed";

    const confirm = () => {
        if (!reason.trim()) {
            setError("Scrie motivul, clientul îl primește pe email.");
            return;
        }
        router.post(
            route("dashboard.orders.cancel", order.id),
            { reason: reason.trim() },
            {
                preserveScroll: true,
                preserveState: true,
                onBefore: () => setBusy(true),
                onFinish: () => setBusy(false),
                onSuccess: onClose,
                onError: (errors) => setError(errors.reason || ""),
            },
        );
    };

    return (
        <Modal show={order !== null} onClose={busy ? () => {} : onClose} maxWidth="md">
            {order && (
                <div className="p-5">
                    <h3 className="text-lg font-bold">
                        {declining ? "Refuzi" : "Anulezi"} comanda{" "}
                        {order.number}?
                    </h3>
                    <label className="mt-3 block text-sm font-semibold text-gray-800">
                        {declining ? "Motivul refuzului" : "Motivul anulării"}
                    </label>
                    <textarea
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        disabled={busy}
                        autoFocus
                        className="mt-1 w-full rounded border-gray-300 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-600">
                        Clientul primește motivul pe email.
                        {order.payment_method === "card" &&
                            " Plata cu cardul i se returnează automat."}
                    </p>
                    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
                    <div className="mt-4 flex gap-2">
                        <button
                            type="button"
                            onClick={confirm}
                            disabled={busy}
                            className="flex-1 rounded bg-red-600 py-2 font-bold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            {declining ? "Confirmă refuzul" : "Confirmă anularea"}
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={busy}
                            className="flex-1 rounded border border-gray-300 bg-white py-2 font-semibold text-gray-700"
                        >
                            Renunță
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}

/** Stops the shop's online orders, or only the deliveries, with an optional reason. */
function OrderingSwitch({ pause }) {
    const [editing, setEditing] = useState(false);
    const [reason, setReason] = useState("");
    const [allowsPickup, setAllowsPickup] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const edit = () => {
        setAllowsPickup(pause?.allows_pickup ?? false);
        setReason(pause?.reason ?? "");
        setError("");
        setEditing(true);
    };

    const send = (name, data = {}) =>
        router.post(route(name), data, {
            preserveScroll: true,
            preserveState: true,
            onBefore: () => setBusy(true),
            onFinish: () => setBusy(false),
            onSuccess: () => setEditing(false),
            onError: (errors) => setError(errors.reason || ""),
        });

    return (
        <>
            {pause ? (
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 p-4">
                    <div>
                        <p className="font-bold text-red-800">
                            {pause.allows_pickup
                                ? "Livrările sunt oprite, comenzile cu ridicare merg, din"
                                : "Comenzile online sunt oprite din"}{" "}
                            {time(pause.created_at)}
                        </p>
                        <p className="whitespace-pre-line text-sm text-gray-700">
                            {pause.reason
                                ? `Clienții văd: „${pause.reason}”`
                                : "Fără motiv afișat clienților."}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            onClick={edit}
                            disabled={busy}
                            className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50"
                        >
                            Modifică
                        </button>
                        <button
                            type="button"
                            onClick={() => send("dashboard.orders.resume")}
                            disabled={busy}
                            className="rounded bg-emerald-800 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                        >
                            {pause.allows_pickup
                                ? "Pornește livrările"
                                : "Pornește comenzile"}
                        </button>
                    </div>
                </section>
            ) : (
                <button
                    type="button"
                    onClick={edit}
                    className="rounded bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
                >
                    Oprește comenzile
                </button>
            )}

            <Modal
                show={editing}
                onClose={busy ? () => {} : () => setEditing(false)}
                maxWidth="md"
            >
                <div className="p-5">
                    <h3 className="text-lg font-bold">
                        {pause ? "Ce e oprit acum" : "Oprești comenzile online?"}
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                        Rămân oprite până le pornești din nou. Comenzile deja
                        primite rămân aici.
                    </p>
                    <fieldset className="mt-3 space-y-2" disabled={busy}>
                        <legend className="text-sm font-semibold text-gray-800">
                            Ce oprești
                        </legend>
                        {[
                            [false, "Toate comenzile", "nici livrare, nici ridicare"],
                            [true, "Doar livrările", "se poate comanda cu ridicare"],
                        ].map(([value, label, hint]) => (
                            <label
                                key={label}
                                className="flex items-center gap-2 text-sm"
                            >
                                <input
                                    type="radio"
                                    name="allows_pickup"
                                    checked={allowsPickup === value}
                                    onChange={() => setAllowsPickup(value)}
                                    className="text-emerald-800 focus:ring-emerald-800"
                                />
                                <span>
                                    <span className="font-semibold">{label}</span>{" "}
                                    <span className="text-gray-600">({hint})</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                    <label
                        htmlFor="pause-reason"
                        className="mt-3 block text-sm font-semibold text-gray-800"
                    >
                        Motiv (opțional)
                    </label>
                    <textarea
                        id="pause-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        disabled={busy}
                        autoFocus
                        className="mt-1 w-full rounded border-gray-300 text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-600">
                        Clienții îl văd în magazin și în coș.
                    </p>
                    {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
                    <div className="mt-4 flex gap-2">
                        <button
                            type="button"
                            onClick={() =>
                                send("dashboard.orders.pause", {
                                    reason: reason.trim(),
                                    allows_pickup: allowsPickup,
                                })
                            }
                            disabled={busy}
                            className="flex-1 rounded bg-red-600 py-2 font-bold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            {pause
                                ? "Salvează"
                                : allowsPickup
                                  ? "Oprește livrările"
                                  : "Oprește comenzile"}
                        </button>
                        <button
                            type="button"
                            onClick={() => setEditing(false)}
                            disabled={busy}
                            className="flex-1 rounded border border-gray-300 bg-white py-2 font-semibold text-gray-700"
                        >
                            Renunță
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
}

export default function Orders({ tab, orders, counts, production, pause }) {
    const { auth, flash } = usePage().props;
    const cozonaci = tab === "cozonaci";

    const [dragged, setDragged] = useState(null);
    const [over, setOver] = useState(null);
    const [cancelling, setCancelling] = useState(null);
    // id → status: the card shows in its new column while the server saves it
    const [pending, setPending] = useState({});
    const [dayFilter, setDayFilter] = useState("");
    const columnRefs = useRef({});

    const jumpTo = (status) =>
        columnRefs.current[status]?.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
            inline: "start",
        });

    const quiet = useRef(false);
    quiet.current = dragged !== null || cancelling !== null || Object.keys(pending).length > 0;

    // Pagina rămâne deschisă în locație, deci comenzile noi apar singure.
    useEffect(() => {
        const timer = setInterval(() => {
            if (!quiet.current) {
                router.reload({ only: ["orders", "counts", "production", "pause"] });
            }
        }, REFRESH_MS);

        return () => clearInterval(timer);
    }, []);

    useEffect(() => setDayFilter(""), [tab]);

    const send = (order, name, data) =>
        router.post(route(name, order.id), data, {
            preserveScroll: true,
            preserveState: true,
            onBefore: () =>
                setPending((p) => ({ ...p, [order.id]: data.to ?? order.status })),
            onFinish: () =>
                setPending((p) => {
                    const { [order.id]: _, ...rest } = p;
                    return rest;
                }),
        });

    const move = (order, to) =>
        send(order, "dashboard.orders.move", { from: order.status, to });

    const advance = (order) =>
        send(order, "dashboard.orders.advance", { from: order.status });

    const days = useMemo(
        () =>
            [...new Set(
                orders
                    .filter((o) => !FINISHED.includes(o.status))
                    .map((o) => o.scheduled_date || ""),
            )].sort(),
        [orders],
    );

    const shown = orders.filter(
        (o) => !cozonaci || !dayFilter || (o.scheduled_date || "") === dayFilter,
    );

    const byColumn = Object.fromEntries(COLUMNS.map((c) => [c.status, []]));
    shown.forEach((order) => {
        const status = pending[order.id] ?? order.status;
        byColumn[status]?.push(order);
    });

    const drop = (status) => {
        const order = dragged;
        setDragged(null);
        setOver(null);
        if (!order || !canDrop(order, status)) {
            return;
        }
        if (status === "cancelled") {
            setCancelling(order);
        } else {
            move(order, status);
        }
    };

    return (
        <AuthenticatedLayout
            header={
                <h2 className="text-xl font-semibold leading-tight text-gray-800">
                    Comenzi
                </h2>
            }
        >
            <Head title={cozonaci ? "Comenzi cozonaci" : "Comenzi Osu"} />

            <div className="space-y-5 px-4 py-6 sm:px-6 lg:px-8">
                <Tabs tab={tab} counts={counts} />

                {flash?.error && (
                    <div className="rounded border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-700">
                        {flash.error}
                    </div>
                )}

                {!cozonaci && <OrderingSwitch pause={pause} />}

                {cozonaci && auth.user?.is_admin && (
                    <a
                        href={route("dashboard.orders.export-cozonaci")}
                        className="inline-block rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800"
                    >
                        Descarcă Excel
                    </a>
                )}

                {cozonaci && <Production production={production} />}

                {cozonaci && days.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                        {["", ...days].map((d) => (
                            <button
                                key={d || "all"}
                                type="button"
                                onClick={() => setDayFilter(d)}
                                className={`rounded-full border px-3 py-1 text-sm font-semibold capitalize ${
                                    dayFilter === d
                                        ? "border-emerald-800 bg-emerald-800 text-white"
                                        : "border-gray-300 bg-white text-gray-700"
                                }`}
                            >
                                {d ? day(d) : "Toate zilele"}
                            </button>
                        ))}
                    </div>
                )}

                <div className="sticky top-0 z-10 -mx-4 flex gap-2 overflow-x-auto bg-gray-100/95 px-4 py-2 backdrop-blur sm:mx-0 sm:px-0">
                    {COLUMNS.map((column) => {
                        const count = byColumn[column.status].length;
                        const urgent = column.status === "placed" && count > 0;
                        return (
                            <button
                                key={column.status}
                                type="button"
                                onClick={() => jumpTo(column.status)}
                                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold ${
                                    urgent
                                        ? "border-red-600 bg-red-600 text-white"
                                        : count > 0
                                          ? "border-gray-300 bg-white text-gray-800"
                                          : "border-gray-200 bg-white text-gray-400"
                                }`}
                            >
                                {column.title}
                                <span className="font-bold">{count}</span>
                            </button>
                        );
                    })}
                </div>

                <p className="hidden text-sm text-gray-500 sm:block">
                    Trage o comandă în altă coloană sau alege din „Mută în…”.
                </p>

                <div className="flex snap-x gap-3 overflow-x-auto pb-4">
                    {COLUMNS.map((column) => {
                        const list = byColumn[column.status];
                        const allowed = dragged && canDrop(dragged, column.status);
                        return (
                            <section
                                key={column.status}
                                ref={(el) => (columnRefs.current[column.status] = el)}
                                onDragOver={(event) => {
                                    if (allowed) {
                                        event.preventDefault();
                                        setOver(column.status);
                                    }
                                }}
                                onDragLeave={() =>
                                    setOver((o) => (o === column.status ? null : o))
                                }
                                onDrop={(event) => {
                                    event.preventDefault();
                                    drop(column.status);
                                }}
                                className={`flex w-[85vw] max-w-sm shrink-0 snap-start scroll-ml-4 sm:w-72 flex-col rounded-lg border p-2 transition ${column.tone} ${
                                    dragged && !allowed ? "opacity-40" : ""
                                } ${over === column.status ? "ring-2 ring-emerald-700" : ""}`}
                            >
                                <h3 className="mb-2 flex items-center justify-between px-1 font-bold">
                                    {column.title}
                                    <span className="rounded-full bg-white px-2 text-sm text-gray-700">
                                        {list.length}
                                    </span>
                                </h3>
                                <div className="flex min-h-24 flex-col gap-2">
                                    {list.map((order) => (
                                        <OrderCard
                                            key={order.id}
                                            order={order}
                                            busy={order.id in pending}
                                            onMove={move}
                                            onAdvance={advance}
                                            onCancel={setCancelling}
                                            onDragStart={setDragged}
                                            onDragEnd={() => {
                                                setDragged(null);
                                                setOver(null);
                                            }}
                                        />
                                    ))}
                                    {list.length === 0 && (
                                        <p className="px-1 text-sm text-gray-400">
                                            Nicio comandă.
                                        </p>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </div>

            <CancelModal order={cancelling} onClose={() => setCancelling(null)} />
        </AuthenticatedLayout>
    );
}
