import { describe, expect, it } from "vitest";
import { MAX_LINE_QUANTITY, loadCart, parseCart, reconcileCart, saveCart } from "../src/lib/cart";

const product = (over: Record<string, unknown> = {}) => ({ id: "p1", name: "GRIT Hoodie", status: "active", price_cents: 89900, product_variants: [{ id: "v1", product_id: "p1", price_cents: null, available: true }], ...over });
const line = (over: Record<string, unknown> = {}) => ({ product: product(), variant: { id: "v1", product_id: "p1", price_cents: null }, quantity: 1, ...over });

describe("parseCart", () => {
  it("returns an empty bag for missing, corrupt or non-array data", () => {
    for (const raw of [null, "", "{", "null", "42", '"x"', '{"a":1}']) expect(parseCart(raw)).toEqual([]);
  });
  it("drops malformed lines and keeps valid ones", () => {
    const raw = JSON.stringify([line(), { product: null, quantity: 1 }, { product: { id: "p2" }, quantity: 1 }, line({ quantity: 0 }), line({ quantity: "2" })]);
    expect(parseCart(raw)).toHaveLength(1);
  });
  it("clamps quantity to a whole number within the line limit", () => {
    const [l] = parseCart<{ quantity: number }>(JSON.stringify([line({ quantity: 1e6 + 0.5 })]));
    expect(l.quantity).toBe(MAX_LINE_QUANTITY);
  });
});

describe("loadCart / saveCart", () => {
  it("survives storage that throws (private mode, quota exceeded)", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(loadCart(broken)).toEqual([]);
    expect(saveCart([line()], broken)).toBe(false);
  });
  it("round-trips through storage", () => {
    const store = new Map<string, string>();
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(saveCart([line({ quantity: 3 })], s)).toBe(true);
    expect(loadCart<{ quantity: number }>(s)[0].quantity).toBe(3);
  });
});

describe("reconcileCart", () => {
  it("replaces a stale stored price with the live catalogue price", () => {
    const stale = line({ product: product({ price_cents: 1 }) });
    const { cart, repriced, removed } = reconcileCart([stale] as never[], [product()] as never[]);
    expect(removed).toBe(0);
    expect(repriced).toBe(1);
    expect((cart[0] as { product: { price_cents: number } }).product.price_cents).toBe(89900);
  });
  it("removes withdrawn products and sold-out or deleted variants", () => {
    const live = [product({ id: "p1", status: "draft" }), product({ id: "p2", product_variants: [{ id: "v2", product_id: "p2", price_cents: null, available: false }] }), product({ id: "p3", product_variants: [] })];
    const bag = [line(), line({ product: product({ id: "p2" }), variant: { id: "v2", product_id: "p2", price_cents: null } }), line({ product: product({ id: "p3" }), variant: { id: "v3", product_id: "p3", price_cents: null } }), line({ product: product({ id: "gone" }) })];
    const { cart, removed } = reconcileCart(bag as never[], live as never[]);
    expect(cart).toHaveLength(0);
    expect(removed).toBe(4);
  });
  it("keeps quantities for lines that are still on sale", () => {
    const { cart } = reconcileCart([line({ quantity: 4 })] as never[], [product()] as never[]);
    expect((cart[0] as { quantity: number }).quantity).toBe(4);
  });
});
