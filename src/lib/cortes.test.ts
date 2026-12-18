import { describe, expect, it } from "vitest";
import {
  errorDeMetros,
  leerMetros,
  metrosDisponibles,
  metrosEnCarrito,
  nombreConMetros,
  precioDeLinea,
  precioDelCorte,
} from "./cortes";
import { calcSaleTotals } from "./money";
import type { CartItem, Product } from "./types";

const producto = (extra: Partial<Product> = {}): Product => ({
  id: "p1",
  name: "Kore 15",
  sku: "K15",
  price: 300000,
  stock: 4,
  imageUrl: null,
  category: "AUTOMOTIVE",
  meterPrice: 15425,
  ...extra,
});

const corte = (lineId: string, meters: number, rollId = "r1"): CartItem => ({
  product: producto(),
  quantity: 1,
  corte: { lineId, meters, rollId, rollCode: "LOT-R001" },
});

describe("precio de un corte", () => {
  it("son los pesos por metro por los metros", () => {
    expect(precioDelCorte(15425, 3)).toBe(46275);
    expect(precioDelCorte(15425, 1)).toBe(15425);
  });
  it("redondea el metro antes de multiplicar, como el CRM", () => {
    expect(precioDelCorte(10310.4, 4)).toBe(41240);
  });
});

describe("precio de una línea del carrito", () => {
  it("un rollo entero vale el precio del producto", () => {
    expect(precioDeLinea({ product: producto(), quantity: 2 })).toBe(300000);
  });
  it("un corte vale sus metros por el precio del metro", () => {
    expect(precioDeLinea(corte("a", 5))).toBe(77125);
  });
  it("un producto sin precio por metro no tiene precio de corte", () => {
    const item = { ...corte("a", 5), product: producto({ meterPrice: null }) };
    expect(precioDeLinea(item)).toBe(0);
  });
});

describe("metros que quedan", () => {
  const cart = [
    corte("a", 3),
    corte("b", 2),
    corte("c", 4, "r2"),
    { product: producto(), quantity: 1 },
  ];
  it("suma lo que el carrito ya tiene cortado de ese rollo", () => {
    expect(metrosEnCarrito(cart, "r1")).toBe(5);
    expect(metrosEnCarrito(cart, "r2")).toBe(4);
    expect(metrosEnCarrito(cart, "r3")).toBe(0);
  });
  it("al editar una línea no se cuenta a sí misma", () => {
    expect(metrosEnCarrito(cart, "r1", "a")).toBe(2);
  });
  it("lo disponible es lo que le queda al rollo menos el carrito, sin bajar de cero", () => {
    expect(metrosDisponibles(20, cart, "r1")).toBe(15);
    expect(metrosDisponibles(4, cart, "r1")).toBe(0);
  });
});

describe("validación de metros", () => {
  it("acepta de 1 metro hasta lo disponible", () => {
    expect(errorDeMetros(1, 10)).toBeNull();
    expect(errorDeMetros(10, 10)).toBeNull();
  });
  it("rechaza vacío, cero, decimales y negativos", () => {
    expect(errorDeMetros(NaN, 10)).toMatch(/mínimo 1/);
    expect(errorDeMetros(0, 10)).toMatch(/mínimo 1/);
    expect(errorDeMetros(2.5, 10)).toMatch(/mínimo 1/);
    expect(errorDeMetros(-1, 10)).toMatch(/mínimo 1/);
  });
  it("rechaza pasarse del saldo y dice cuánto queda", () => {
    expect(errorDeMetros(11, 10)).toBe("Al rollo le quedan 10 m para cortar.");
    expect(errorDeMetros(1, 0)).toMatch(/no le queda nada/);
  });
  it("rechaza pasar el máximo por corte del CRM", () => {
    expect(errorDeMetros(1001, 5000)).toMatch(/1000/);
  });
});

describe("lectura del campo de metros", () => {
  it("lee enteros", () => {
    expect(leerMetros("12")).toBe(12);
    expect(leerMetros(" 7 ")).toBe(7);
  });
  it("lo que no es un entero es NaN", () => {
    expect(leerMetros("")).toBeNaN();
    expect(leerMetros("2,5")).toBeNaN();
    expect(leerMetros("-3")).toBeNaN();
    expect(leerMetros("abc")).toBeNaN();
  });
});

describe("nombre del corte", () => {
  it("lleva los metros, como en el CRM", () => {
    expect(nombreConMetros("Kore 15", 3)).toBe("Kore 15 · 3 m");
    expect(nombreConMetros("Kore 15", null)).toBe("Kore 15");
  });
});

describe("el total de una venta con cortes", () => {
  it("suma el corte sin escalafón y el rollo entero con el suyo", () => {
    const lines = [
      { total: 300000, tag: { code: "B", name: "Bronce", type: "PERCENTAGE", value: 10 } },
      { total: precioDeLinea(corte("a", 4)), tag: null },
    ];
    const t = calcSaleTotals({ lines, discount: 0 });
    expect(t.subtotal).toBe(361700);
    expect(t.tagDiscount).toBe(30000);
    expect(t.total).toBe(331700);
  });
});
