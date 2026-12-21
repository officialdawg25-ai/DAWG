// Shopping-bag persistence and reconciliation.
//
// The bag lives in localStorage so it survives refreshes, app switches and
// restarts. That copy is untrusted: it can be corrupted, edited by hand, or
// simply stale (prices change, products are withdrawn). Everything here
// treats stored data defensively, and the live catalogue always wins.
//
// Prices shown in the bag are a display estimate only. Any future checkout
// must recompute the amount on trusted server infrastructure.

export const CART_STORAGE_KEY = "dawg-cart";
export const MAX_LINE_QUANTITY = 99;

type CartProduct = { id: string; status: string; price_cents: number };
type CartVariant = { id: string; product_id: string; price_cents: number | null; available?: boolean };
export type CartLineShape<P extends CartProduct, V extends CartVariant> = { product: P; variant?: V; quantity: number };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isValidLine(v: unknown): boolean {
  if (!isRecord(v)) return false;
  const p = v.product;
  if (!isRecord(p) || typeof p.id !== "string" || typeof p.name !== "string" || typeof p.price_cents !== "number" || !Number.isFinite(p.price_cents)) return false;
  if (v.variant !== undefined && (!isRecord(v.variant) || typeof v.variant.id !== "string")) return false;
  return typeof v.quantity === "number" && Number.isFinite(v.quantity) && v.quantity >= 1;
}

/** Parse a stored bag. Never throws; malformed lines are dropped. */
export function parseCart<L>(raw: string | null): L[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  return data.filter(isValidLine).map(line => {
    const l = line as { quantity: number };
    return { ...l, quantity: Math.min(MAX_LINE_QUANTITY, Math.floor(l.quantity)) } as L;
  });
}

export function loadCart<L>(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): L[] {
  try { return parseCart<L>(storage?.getItem(CART_STORAGE_KEY) ?? null); } catch { return []; }
}

/** Persist the bag. Returns false when storage is full or unavailable (private mode, quota). */
export function saveCart(cart: unknown[], storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): boolean {
  try { storage?.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); return true; } catch { return false; }
}

/**
 * Bring stored lines in line with the live catalogue: current prices and
 * product data replace the stored copies, and lines for products or variants
 * that are no longer on sale are removed. Only call this with a catalogue
 * that loaded successfully — an empty result from a failed request must not
 * empty a customer's bag.
 */
export function reconcileCart<P extends CartProduct & { product_variants?: V[] }, V extends CartVariant>(
  cart: CartLineShape<P, V>[],
  liveProducts: P[],
): { cart: CartLineShape<P, V>[]; removed: number; repriced: number } {
  const byId = new Map(liveProducts.map(p => [p.id, p]));
  let removed = 0;
  let repriced = 0;
  const next: CartLineShape<P, V>[] = [];
  for (const line of cart) {
    const product = byId.get(line.product.id);
    if (!product || product.status !== "active") { removed++; continue; }
    let variant: V | undefined;
    if (line.variant) {
      variant = product.product_variants?.find(v => v.id === line.variant!.id);
      if (!variant || variant.available === false) { removed++; continue; }
    }
    const before = line.variant?.price_cents ?? line.product.price_cents;
    const after = variant?.price_cents ?? product.price_cents;
    if (before !== after) repriced++;
    next.push({ product, variant, quantity: line.quantity });
  }
  return { cart: next, removed, repriced };
}
