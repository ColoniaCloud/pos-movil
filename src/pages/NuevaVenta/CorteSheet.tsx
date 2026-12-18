import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Minus, Plus, Scissors, X } from "lucide-react";
import { ApiError, getProductRolls, openProductRoll } from "@/lib/api";
import {
  errorDeMetros,
  leerMetros,
  metrosDisponibles,
  nuevoIdDeLinea,
  precioDelCorte,
} from "@/lib/cortes";
import { formatMoney } from "@/lib/money";
import type { CartItem, Corte, Product } from "@/lib/types";

/**
 * Hoja para vender por metro: de qué rollo abierto se corta, cuántos metros y
 * lo que sale. Los metros se validan contra lo que le queda al rollo menos lo
 * que ya hay en el carrito; el CRM vuelve a controlarlo al confirmar.
 */
export function CorteSheet({
  product,
  cart,
  editing,
  onSave,
  onClose,
}: {
  product: Product;
  cart: CartItem[];
  /** La línea que se está editando, si no es un corte nuevo. */
  editing?: Corte;
  onSave: (corte: Corte) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const meterPrice = product.meterPrice ?? 0;
  const [rollId, setRollId] = useState<string | null>(editing?.rollId ?? null);
  const [texto, setTexto] = useState(editing ? String(editing.meters) : "1");

  const queryKey = ["product-rolls", product.id];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => getProductRolls(product.id),
    // El saldo de un rollo cambia con cada venta: nunca mostrar uno viejo.
    staleTime: 0,
    gcTime: 0,
  });

  const abrir = useMutation({
    mutationFn: () => openProductRoll(product.id),
    onSuccess: async (r) => {
      await queryClient.invalidateQueries({ queryKey });
      setRollId(r.rollId);
    },
  });

  const rollos = (data?.abiertos ?? []).map((r) => ({
    ...r,
    disponibles: metrosDisponibles(r.quedanM, cart, r.id, editing?.lineId),
  }));
  // Sin elección todavía: el primero que tenga con qué cortar.
  const elegido = rollos.find((r) => r.id === rollId) ?? rollos.find((r) => r.disponibles > 0) ?? null;

  const metros = leerMetros(texto);
  const problema = elegido ? errorDeMetros(metros, elegido.disponibles) : null;
  const valido = elegido !== null && problema === null;
  const total = valido ? precioDelCorte(meterPrice, metros) : 0;

  const cambiarMetros = (delta: number) => {
    const actual = Number.isFinite(metros) ? metros : 0;
    const tope = elegido?.disponibles ?? 1;
    setTexto(String(Math.max(1, Math.min(tope, actual + delta))));
  };

  function agregar() {
    if (!elegido || !valido) return;
    onSave({
      lineId: editing?.lineId ?? nuevoIdDeLinea(),
      meters: metros,
      rollId: elegido.id,
      rollCode: elegido.fullRollCode,
    });
    onClose();
  }

  const sinRollos = !isLoading && !error && rollos.every((r) => r.disponibles <= 0);

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full space-y-4 overflow-y-auto rounded-t-2xl bg-white p-4 pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-white"
            style={{ background: "#e4622c" }}
          >
            <Scissors className="h-5 w-5" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-neutral-900">{product.name}</p>
            <p className="text-sm text-neutral-500">
              Por metro · {formatMoney(meterPrice)} el metro
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-500" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        {isLoading && (
          <p className="flex items-center justify-center gap-2 py-6 text-neutral-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Buscando rollos abiertos...
          </p>
        )}

        {error && (
          <div className="space-y-2 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            <p>{error instanceof ApiError ? error.message : "No se pudieron leer los rollos."}</p>
            <button onClick={() => refetch()} className="font-semibold underline">
              Reintentar
            </button>
          </div>
        )}

        {sinRollos && data && (
          <div className="space-y-3">
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              {rollos.length > 0
                ? "A los rollos abiertos no les queda nada para cortar en esta venta."
                : "No hay ningún rollo abierto de este producto."}
              {!data.puedeAbrir &&
                (data.cerrados > 0
                  ? ` Hay ${data.cerrados} rollo${data.cerrados === 1 ? "" : "s"} entero${data.cerrados === 1 ? "" : "s"} en stock: pedile a un administrador que abra uno.`
                  : " Tampoco hay rollos enteros en stock.")}
            </p>
            {data.puedeAbrir && data.cerrados > 0 && <OpenRollButton data={data} abrir={abrir} />}
            {data.puedeAbrir && data.cerrados === 0 && (
              <p className="text-sm text-neutral-500">Tampoco hay rollos enteros en stock para abrir.</p>
            )}
          </div>
        )}

        {data && !sinRollos && elegido && (
          <>
            {rollos.length > 1 && (
              <div>
                <p className="mb-2 text-sm font-medium text-neutral-700">¿De qué rollo se corta?</p>
                <div className="space-y-2">
                  {rollos.map((r) => (
                    <button
                      key={r.id}
                      disabled={r.disponibles <= 0}
                      onClick={() => setRollId(r.id)}
                      aria-pressed={r.id === elegido.id}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm disabled:opacity-40 ${
                        r.id === elegido.id ? "border-orange-500 bg-orange-50" : "border-neutral-300"
                      }`}
                    >
                      <span className="font-medium text-neutral-900">{r.fullRollCode}</span>
                      <span className="text-neutral-600">quedan {r.disponibles} m</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-medium text-neutral-700">¿Cuántos metros?</p>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => cambiarMetros(-1)}
                  disabled={!(metros > 1)}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-200 active:bg-neutral-300 disabled:opacity-40"
                  aria-label="Restar un metro"
                >
                  <Minus className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value.replace(/\D/g, ""))}
                  onFocus={(e) => e.target.select()}
                  aria-label="Metros del corte"
                  className="h-12 min-w-0 flex-1 rounded-xl border border-neutral-300 text-center text-xl font-semibold"
                />
                <button
                  onClick={() => cambiarMetros(1)}
                  disabled={Number.isFinite(metros) && metros >= elegido.disponibles}
                  className="flex h-12 w-12 items-center justify-center rounded-xl bg-neutral-200 active:bg-neutral-300 disabled:opacity-40"
                  aria-label="Sumar un metro"
                >
                  <Plus className="h-5 w-5" strokeWidth={2.5} />
                </button>
              </div>
              <p className={`mt-2 text-xs ${problema ? "text-red-600" : "text-neutral-500"}`}>
                {problema ?? `Metros enteros · quedan ${elegido.disponibles} m en el rollo ${elegido.fullRollCode}`}
              </p>
            </div>

            <dl className="space-y-1 rounded-xl bg-neutral-50 p-3 text-sm">
              <div className="flex justify-between text-neutral-500">
                <dt>Precio por metro</dt>
                <dd>{formatMoney(meterPrice)}</dd>
              </div>
              <div className="flex justify-between text-base font-semibold text-neutral-900">
                <dt>{valido ? `${metros} m` : "Total"}</dt>
                <dd>{formatMoney(total)}</dd>
              </div>
              <p className="pt-1 text-xs text-neutral-500">
                Con IVA incluido. El corte lleva su propia garantía.
              </p>
            </dl>

            <button
              onClick={agregar}
              disabled={!valido}
              className="w-full rounded-xl py-3 font-semibold text-white disabled:opacity-40"
              style={{ background: "#e4622c" }}
            >
              {editing ? "Guardar cambios" : "Agregar a la venta"}
              {valido && ` · ${formatMoney(total)}`}
            </button>

            {data.puedeAbrir && data.cerrados > 0 && <OpenRollButton data={data} abrir={abrir} secondary />}
          </>
        )}
      </div>
    </div>
  );
}

function OpenRollButton({
  data,
  abrir,
  secondary,
}: {
  data: { cerrados: number; largoRolloM: number | null };
  abrir: { mutate: () => void; isPending: boolean; error: unknown };
  secondary?: boolean;
}) {
  return (
    <div className="space-y-1">
      <button
        onClick={() => abrir.mutate()}
        disabled={abrir.isPending}
        className={
          secondary
            ? "w-full rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 active:bg-neutral-100 disabled:opacity-50"
            : "w-full rounded-xl py-3 font-semibold text-white disabled:opacity-50"
        }
        style={secondary ? undefined : { background: "#e4622c" }}
      >
        {abrir.isPending
          ? "Abriendo..."
          : `Abrir otro rollo${data.largoRolloM ? ` (${data.largoRolloM} m)` : ""} · ${data.cerrados} en stock`}
      </button>
      <p className="text-xs text-neutral-500">
        Abrir un rollo lo saca del stock de rollos enteros: ya no se puede vender entero.
      </p>
      {abrir.error != null && (
        <p className="text-sm text-red-600">
          {abrir.error instanceof ApiError ? abrir.error.message : "No se pudo abrir el rollo."}
        </p>
      )}
    </div>
  );
}
