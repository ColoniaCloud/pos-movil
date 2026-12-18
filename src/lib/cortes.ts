import type { CartItem } from "./types";

/**
 * Venta por metro: la cuenta de un corte y la de los metros que quedan.
 *
 * Espeja lo que hace el CRM —`precioDelCorteArs()` en crm-polarizados/src/lib/
 * corte-precio.ts y `metrosQueQuedan()` / `cortarParaLinea()` en rollo-cortes.ts—
 * pero solo para poder mostrar el precio y avisar ANTES de confirmar. El que
 * decide es el CRM: recalcula el precio y controla el saldo del rollo con el
 * rollo bloqueado, y rechaza la venta si no coinciden.
 *
 * **Si cambia la cuenta del lado del CRM, tiene que cambiar acá.**
 *
 * Los precios son pesos con el IVA incluido (nunca se suma). El POS manda el
 * corte como UNA línea: `quantity` 1, `meters` los metros y `unitPrice` el precio
 * de ese corte. La unidad mínima es 1 metro entero.
 */

export const METROS_MAXIMOS_POR_CORTE = 1000;

/** El precio de un corte: los pesos por metro (ya redondeados por el CRM) por los metros. */
export function precioDelCorte(meterPrice: number, meters: number): number {
  return Math.round(meterPrice) * meters;
}

/**
 * Lo que vale UNA unidad de la línea: el corte entero si es por metro, o el
 * precio del rollo. `quantity` de un corte es siempre 1.
 */
export function precioDeLinea(item: CartItem): number {
  return item.corte ? precioDelCorte(item.product.meterPrice ?? 0, item.corte.meters) : item.product.price;
}

/** Los metros que el carrito ya le tiene reservados a un rollo, sin contar una línea. */
export function metrosEnCarrito(cart: CartItem[], rollId: string, sinLaLinea?: string): number {
  return cart.reduce((suma, c) => {
    const corte = c.corte;
    if (!corte || corte.rollId !== rollId || corte.lineId === sinLaLinea) return suma;
    return suma + corte.meters * c.quantity;
  }, 0);
}

/**
 * Lo que se puede cortar todavía de un rollo abierto: lo que le queda menos lo
 * que ya hay en el carrito. Nunca negativo.
 */
export function metrosDisponibles(
  quedanM: number,
  cart: CartItem[],
  rollId: string,
  sinLaLinea?: string
): number {
  return Math.max(0, quedanM - metrosEnCarrito(cart, rollId, sinLaLinea));
}

/** El texto de error de unos metros, o null si se pueden cortar. */
export function errorDeMetros(meters: number, disponibles: number): string | null {
  if (!Number.isInteger(meters) || meters < 1) return "Cargá los metros: mínimo 1, enteros.";
  if (meters > METROS_MAXIMOS_POR_CORTE) return `Un corte no puede pasar de ${METROS_MAXIMOS_POR_CORTE} m.`;
  if (meters > disponibles) {
    return disponibles > 0
      ? `Al rollo le quedan ${disponibles} m para cortar.`
      : "A ese rollo no le queda nada para cortar.";
  }
  return null;
}

/** Los metros que escribió el vendedor: solo dígitos, entero. NaN si está vacío o es basura. */
export function leerMetros(texto: string): number {
  const limpio = texto.trim();
  if (!/^\d+$/.test(limpio)) return NaN;
  return Number(limpio);
}

/** «Kore 15 · 3 m», como lo arma el CRM en la venta (nombreConMetros). */
export function nombreConMetros(nombre: string, meters: number | null | undefined): string {
  return meters ? `${nombre} · ${meters} m` : nombre;
}

let contador = 0;
/** Un id para la línea de un corte: el carrito puede tener varios cortes del mismo producto. */
export function nuevoIdDeLinea(): string {
  contador += 1;
  return `corte-${Date.now().toString(36)}-${contador}`;
}
