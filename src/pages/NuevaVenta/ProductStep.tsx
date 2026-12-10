import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, ArrowRight, Minus, Plus, Package, X } from "lucide-react";
import { QrScanner } from "@/components/QrScanner";
import { findProductBySku, searchProducts } from "@/lib/api";
import { ScanQuantityDialog } from "./ScanQuantityDialog";
import { describeTag } from "@/lib/money";
import type { CartItem, Client, Product } from "@/lib/types";

export function ProductStep({
  client,
  cart,
  onChangeQty,
  onContinue,
  onChangeClient,
}: {
  /**
   * El cliente ya elegido en el paso anterior. Su id va en la búsqueda para que
   * cada producto vuelva con la etiqueta de descuento pactada con él — sin eso,
   * el paso de facturación no puede mostrar el desglose por ítem.
   */
  client: Client;
  cart: CartItem[];
  onChangeQty: (product: Product, quantity: number) => void;
  onContinue: () => void;
  /** La X del chip: el padre decide si hay que avisar (carrito con productos) y vuelve a elegir cliente. */
  onChangeClient: () => void;
}) {
  const contactId = client.id;
  const clientName = client.company || `${client.firstName} ${client.lastName}`.trim();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  // El producto recién escaneado, con lo que ya había en la venta en ese
  // momento: el diálogo calcula el disponible contra ese número, no contra el
  // carrito que él mismo va a modificar.
  const [scanned, setScanned] = useState<{ product: Product; inCart: number } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data: products, isFetching } = useQuery({
    // `contactId` en la key: el mismo producto tiene distinto descuento segun el
    // cliente, asi que la cache no se puede compartir entre ventas.
    queryKey: ["products-search", contactId, debounced],
    queryFn: () => searchProducts(debounced, contactId),
  });

  const qtyInCart = (productId: string) => cart.find((c) => c.product.id === productId)?.quantity ?? 0;
  const subtotal = cart.reduce((sum, c) => sum + c.product.price * c.quantity, 0);
  const itemCount = cart.reduce((sum, c) => sum + c.quantity, 0);

  async function handleScan(sku: string) {
    setScanning(false);
    setScanError(null);
    try {
      const product = await findProductBySku(sku, contactId);
      if (!product) {
        setScanError(`No se encontró ningún producto con SKU "${sku}"`);
        return;
      }
      setScanned({ product, inCart: qtyInCart(product.id) });
    } catch {
      setScanError("No se pudo buscar el producto escaneado");
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="space-y-2 p-4 pb-2">
        <div className="flex">
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-orange-200 bg-orange-50 py-1 pl-3.5 pr-1">
            <span className="truncate text-sm font-semibold text-neutral-900">{clientName}</span>
            <button
              onClick={onChangeClient}
              aria-label={`Quitar a ${clientName} y elegir otro cliente`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-neutral-600 active:bg-orange-100"
            >
              <X className="h-4 w-4" strokeWidth={2.5} />
            </button>
          </span>
        </div>
        {client.discountTag && (
          <p className="text-sm font-medium" style={{ color: "#e4622c" }}>
            {describeTag(client.discountTag)}: se aplica solo
          </p>
        )}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar producto por nombre o SKU..."
          className="w-full rounded-xl border border-neutral-300 px-4 py-3 text-base"
        />
        <button
          onClick={() => setScanning(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 py-3 text-sm font-semibold text-neutral-700 active:bg-neutral-100"
        >
          <Camera className="h-4 w-4" strokeWidth={2} />
          Escanear QR / código
        </button>
        {scanError && <p className="text-sm text-red-600">{scanError}</p>}
      </div>

      <div className="flex-1 divide-y divide-neutral-200 overflow-y-auto px-4">
        {isFetching && <p className="py-4 text-center text-neutral-500">Buscando...</p>}
        {!isFetching && products?.length === 0 && (
          <p className="py-4 text-center text-neutral-500">Sin resultados</p>
        )}
        {products?.map((product) => {
          const qty = qtyInCart(product.id);
          return (
            <div key={product.id} className="flex items-center gap-3 py-3">
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                {product.imageUrl ? (
                  <img src={product.imageUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-neutral-400">
                    <Package className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-neutral-900">{product.name}</p>
                <p className="text-sm text-neutral-500">
                  {product.sku ?? "sin SKU"} · ${product.price.toLocaleString("es-AR")}
                </p>
              </div>
              {qty === 0 ? (
                <button
                  onClick={() => onChangeQty(product, 1)}
                  disabled={product.stock <= 0}
                  className="shrink-0 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:bg-neutral-300"
                  style={{ background: product.stock > 0 ? "#e4622c" : undefined }}
                >
                  {product.stock > 0 ? "Agregar" : "Sin stock"}
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => onChangeQty(product, qty - 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-200 active:bg-neutral-300"
                  >
                    <Minus className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                  <span className="w-5 text-center font-semibold">{qty}</span>
                  <button
                    onClick={() => onChangeQty(product, qty + 1)}
                    disabled={qty >= product.stock}
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-neutral-200 active:bg-neutral-300 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2.5} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="border-t border-neutral-200 bg-white p-4">
        <button
          onClick={onContinue}
          disabled={itemCount === 0}
          className="flex w-full items-center justify-between rounded-xl px-4 py-3 font-semibold text-white disabled:opacity-40"
          style={{ background: "#e4622c" }}
        >
          <span>{itemCount} producto{itemCount === 1 ? "" : "s"}</span>
          <span className="flex items-center gap-1">
            ${subtotal.toLocaleString("es-AR")} · Continuar <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      </div>

      {scanned && (
        <ScanQuantityDialog
          product={scanned.product}
          inCart={scanned.inCart}
          onAdd={(quantity) => onChangeQty(scanned.product, scanned.inCart + quantity)}
          onScanAnother={() => {
            setScanned(null);
            setScanning(true);
          }}
          onContinue={() => {
            setScanned(null);
            onContinue();
          }}
          onClose={() => setScanned(null)}
        />
      )}

      {scanning && <QrScanner onScan={handleScan} onClose={() => setScanning(false)} />}
    </div>
  );
}
