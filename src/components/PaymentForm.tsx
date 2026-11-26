import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError, createPayment } from "@/lib/api";
import type { PaymentMethod } from "@/lib/types";

/**
 * Clave de este intento de cobro. Se genera una vez por formulario y viaja en
 * cada reintento: si sin señal el pago llegó al CRM pero la respuesta no, el
 * segundo toque devuelve el mismo pago en vez de cobrar dos veces.
 */
function nuevaClave(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "CASH", label: "Efectivo" },
  { value: "TRANSFER", label: "Transferencia" },
  { value: "CARD", label: "Tarjeta" },
  { value: "CHECK", label: "Cheque" },
  { value: "OTHER", label: "Otro" },
];

export function PaymentForm({
  saleId,
  remaining,
  onSuccess,
}: {
  saleId: string;
  remaining: number;
  onSuccess: () => void;
}) {
  const queryClient = useQueryClient();
  // Redondeado a centavos: el saldo llega como número y puede traer ruido de
  // punto flotante (1234.5600000001) que se veía tal cual en el campo.
  const [amount, setAmount] = useState(String(Math.round(remaining * 100) / 100));
  const [clientRequestId] = useState(nuevaClave);
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Ni el form ni el endpoint validaban el techo, así que cobrar de más dejaba
  // la venta con saldo negativo. En la ruta, tipeando el monto a mano sobre el
  // teléfono, el error de tipeo es fácil.
  const typedAmount = Number(amount);
  const amountIsValid = Number.isFinite(typedAmount) && typedAmount > 0;
  const exceedsRemaining = amountIsValid && typedAmount > remaining;

  const mutation = useMutation({
    mutationFn: () =>
      createPayment({
        saleId,
        amount: typedAmount,
        method,
        reference: reference || undefined,
        clientRequestId,
      }),
    onSuccess: () => {
      // Las dos pantallas que muestran el saldo de esta venta: la lista de
      // "Registrar pago" y el detalle. Cobrar desde una dejaba la otra vieja.
      queryClient.invalidateQueries({ queryKey: ["payments-pending"] });
      queryClient.invalidateQueries({ queryKey: ["sale", saleId] });
      onSuccess();
    },
    onError: (err) =>
      setError(
        err instanceof ApiError
          ? err.message
          : // Sin respuesta no sabemos si el pago entró. Volver a tocar es seguro:
            // viaja la misma clave y el CRM no lo duplica.
            "Sin conexión: no sabemos si el pago se registró. Volvé a tocar \"Registrar pago\" — si ya había entrado, no se cobra dos veces."
      ),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!amountIsValid || exceedsRemaining) return;
    mutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl bg-neutral-50 p-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-700">Monto</label>
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          max={remaining}
          step="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base"
        />
        {exceedsRemaining && (
          <p className="mt-1 text-sm text-amber-700">
            El saldo de esta venta es ${remaining.toLocaleString("es-AR")}. No se puede cobrar de
            más.
          </p>
        )}
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-700">Método</label>
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as PaymentMethod)}
          className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base"
        >
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-neutral-700">
          Referencia (opcional)
        </label>
        <input
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          placeholder="N° de operación, cheque, etc."
          className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base"
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={mutation.isPending || !amountIsValid || exceedsRemaining}
        className="w-full rounded-lg py-2.5 font-semibold text-white active:opacity-90 disabled:opacity-60"
        style={{ background: "#e4622c" }}
      >
        {mutation.isPending ? "Registrando..." : "Registrar pago"}
      </button>
    </form>
  );
}
