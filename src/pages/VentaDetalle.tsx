import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { Wallet, StickyNote, Undo2, AlertCircle, FileSignature, CheckCircle2 } from "lucide-react";
import { Screen } from "@/components/Screen";
import { PaymentForm } from "@/components/PaymentForm";
import { RemitoFirma } from "@/components/RemitoFirma";
import { RemitoLink } from "@/components/RemitoLink";
import { ApiError, addSaleNote, getSale } from "@/lib/api";
import type { SaleDetail } from "@/lib/types";

export function VentaDetalle() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<"none" | "pago" | "nota" | "firma">("none");
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);

  const {
    data: sale,
    isLoading,
    isError,
    error: loadError,
    refetch,
  } = useQuery({
    queryKey: ["sale", id],
    queryFn: () => getSale(id!),
    enabled: !!id,
  });

  const noteMutation = useMutation({
    mutationFn: () => addSaleNote(id!, note),
    onSuccess: () => {
      setNote("");
      setPanel("none");
      queryClient.invalidateQueries({ queryKey: ["sale", id] });
    },
    onError: (err) => setNoteError(err instanceof ApiError ? err.message : "No se pudo agregar la nota"),
  });

  function handleNoteSubmit(e: FormEvent) {
    e.preventDefault();
    setNoteError(null);
    noteMutation.mutate();
  }

  if (isLoading) {
    return (
      <Screen title="Venta">
        <p className="p-4 text-neutral-500">Cargando...</p>
      </Screen>
    );
  }

  // Antes esta pantalla caía en "Cargando..." para siempre ante un 404 o un
  // corte de señal: la query exponía el error y nadie lo miraba. En la ruta,
  // con cobertura intermitente, ese cuelgue era rutina.
  if (isError || !sale) {
    return (
      <Screen title="Venta">
        <div className="flex flex-col items-center gap-3 p-10 text-center">
          <AlertCircle className="h-12 w-12 text-neutral-400" strokeWidth={1.5} />
          <p className="text-lg font-semibold text-neutral-900">No se pudo cargar la venta</p>
          <p className="text-neutral-500">
            {loadError instanceof ApiError ? loadError.message : "Revisá la conexión y reintentá."}
          </p>
          <button
            onClick={() => refetch()}
            className="mt-2 rounded-xl px-6 py-3 font-semibold text-white active:opacity-90"
            style={{ background: "#e4622c" }}
          >
            Reintentar
          </button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen title={`Venta #${sale.number}`}>
      <div className="space-y-4 p-4">
        {sale.status === "CANCELLED" && (
          <div className="flex items-center gap-2 rounded-xl bg-neutral-200 px-4 py-3 text-sm font-medium text-neutral-700">
            <AlertCircle className="h-5 w-5 shrink-0" strokeWidth={1.5} />
            Esta venta está anulada. No se le pueden registrar pagos.
          </div>
        )}

        <div className="rounded-xl bg-white p-4 shadow-sm">
          <p className="font-semibold text-neutral-900">
            {sale.contact.company || `${sale.contact.firstName} ${sale.contact.lastName}`}
          </p>
          <p className="text-sm text-neutral-500">
            {new Date(sale.createdAt).toLocaleString("es-AR")}
          </p>
        </div>

        <div className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="mb-2 font-semibold text-neutral-900">Productos</h2>
          <ul className="divide-y divide-neutral-100">
            {sale.items.map((item) => (
              <li key={item.id} className="py-2 text-sm">
                <div className="flex justify-between">
                  <span>
                    {item.quantity}x {item.productName}
                  </span>
                  <span className="font-medium">${item.total.toLocaleString("es-AR")}</span>
                </div>
                {item.discountTagLabel && (
                  <div className="flex justify-between text-xs" style={{ color: "#e4622c" }}>
                    <span>{item.discountTagLabel}</span>
                    {(item.tagDiscount ?? 0) > 0 && <span>−${item.tagDiscount!.toLocaleString("es-AR")}</span>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-2 space-y-1 border-t border-neutral-100 pt-2 text-sm">
            <div className="flex justify-between text-neutral-500">
              <span>Subtotal</span>
              <span>${sale.subtotal.toLocaleString("es-AR")}</span>
            </div>
            {sale.tagDiscount > 0 && (
              <div className="flex justify-between font-medium" style={{ color: "#e4622c" }}>
                <span>{sale.discountTagLabel ?? "Descuentos por ítem"}</span>
                <span>−${sale.tagDiscount.toLocaleString("es-AR")}</span>
              </div>
            )}
            {sale.manualDiscount > 0 && (
              <div className="flex justify-between text-neutral-500">
                <span>Descuento a mano</span>
                <span>−${sale.manualDiscount.toLocaleString("es-AR")}</span>
              </div>
            )}
            {sale.tax > 0 && (
              <div className="flex justify-between text-neutral-500">
                <span>Impuesto</span>
                <span>${sale.tax.toLocaleString("es-AR")}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold text-neutral-900">
              <span>Total</span>
              <span>${sale.total.toLocaleString("es-AR")}</span>
            </div>
            <div className="flex justify-between text-neutral-500">
              <span>Pagado</span>
              <span>${sale.totalPaid.toLocaleString("es-AR")}</span>
            </div>
            <div className="flex justify-between font-medium text-amber-700">
              <span>Saldo</span>
              <span>${sale.remaining.toLocaleString("es-AR")}</span>
            </div>
          </div>
        </div>

        {sale.remito && <RemitoCard sale={sale} onSign={() => setPanel(panel === "firma" ? "none" : "firma")} />}

        {panel === "firma" && sale.remito && (
          <div className="rounded-xl bg-white shadow-sm">
            <RemitoFirma
              saleId={sale.id}
              remitoNumber={sale.remito.number}
              contactEmail={sale.contact.email || null}
              onSigned={() => {
                setPanel("none");
                queryClient.invalidateQueries({ queryKey: ["sale", id] });
              }}
            />
          </div>
        )}

        {sale.notes && (
          <div className="rounded-xl bg-white p-4 shadow-sm">
            <h2 className="mb-1 font-semibold text-neutral-900">Notas</h2>
            <p className="whitespace-pre-line text-sm text-neutral-600">{sale.notes}</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setPanel(panel === "pago" ? "none" : "pago")}
            disabled={sale.remaining <= 0 || sale.status === "CANCELLED"}
            className="flex flex-col items-center gap-1 rounded-xl bg-white py-3 text-sm font-semibold text-neutral-900 shadow-sm disabled:opacity-40"
          >
            <Wallet className="h-5 w-5" strokeWidth={1.5} />
            Pago
          </button>
          <button
            onClick={() => setPanel(panel === "nota" ? "none" : "nota")}
            className="flex flex-col items-center gap-1 rounded-xl bg-white py-3 text-sm font-semibold text-neutral-900 shadow-sm"
          >
            <StickyNote className="h-5 w-5" strokeWidth={1.5} />
            Nota
          </button>
          <button
            onClick={() => navigate(`/devolucion?venta=${sale.id}`)}
            disabled={sale.status !== "CONFIRMED" && sale.status !== "DELIVERED"}
            title={
              sale.status === "CONFIRMED" || sale.status === "DELIVERED"
                ? undefined
                : "Solo se puede devolver una venta entregada"
            }
            className="flex flex-col items-center gap-1 rounded-xl bg-white py-3 text-sm font-semibold text-neutral-900 shadow-sm disabled:text-neutral-400 disabled:opacity-40"
          >
            <Undo2 className="h-5 w-5" strokeWidth={1.5} />
            Devolución
          </button>
        </div>

        {panel === "pago" && (
          <PaymentForm
            saleId={sale.id}
            remaining={sale.remaining}
            onSuccess={() => {
              setPanel("none");
              queryClient.invalidateQueries({ queryKey: ["sale", id] });
            }}
          />
        )}

        {panel === "nota" && (
          <form onSubmit={handleNoteSubmit} className="space-y-3 rounded-xl bg-neutral-50 p-4">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required
              rows={3}
              placeholder="Escribí una nota sobre esta venta..."
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 text-base"
            />
            {noteError && <p className="text-sm text-red-600">{noteError}</p>}
            <button
              type="submit"
              disabled={noteMutation.isPending}
              className="w-full rounded-lg py-2.5 font-semibold text-white active:opacity-90 disabled:opacity-60"
              style={{ background: "#e4622c" }}
            >
              {noteMutation.isPending ? "Guardando..." : "Agregar nota"}
            </button>
          </form>
        )}
      </div>
    </Screen>
  );
}

const VIA: Record<string, string> = {
  ONLINE: "online",
  POS: "en el punto de venta",
  PAPER: "en papel",
};

/** El remito: firmado, o los dos caminos para firmarlo (ahora o con el link). */
function RemitoCard({ sale, onSign }: { sale: SaleDetail; onSign: () => void }) {
  const remito = sale.remito!;
  if (remito.signedAt) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-white p-4 shadow-sm">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" strokeWidth={1.5} />
        <div className="text-sm">
          <p className="font-semibold text-neutral-900">Remito N° {remito.number} firmado</p>
          <p className="text-neutral-500">
            {VIA[remito.signedVia ?? "PAPER"] ?? ""} · {new Date(remito.signedAt).toLocaleString("es-AR")}
          </p>
        </div>
      </div>
    );
  }
  if (sale.status === "CANCELLED") return null;
  return (
    <div className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
      <div>
        <p className="font-semibold text-neutral-900">Remito N° {remito.number} sin firmar</p>
        <p className="text-sm text-neutral-500">Al firmarlo, la venta queda entregada.</p>
      </div>
      <button
        onClick={onSign}
        className="flex w-full items-center justify-center gap-2 rounded-xl py-3 font-semibold text-white active:opacity-90"
        style={{ background: "#e4622c" }}
      >
        <FileSignature className="h-5 w-5" strokeWidth={1.5} />
        Firmar ahora
      </button>
      <RemitoLink saleId={sale.id} />
    </div>
  );
}
