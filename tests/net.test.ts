import { describe, expect, it } from "vitest";
import { withTimeout } from "../src/lib/net";

const hanging: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
  init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
});

describe("withTimeout", () => {
  it("aborts a stalled database API request", async () => {
    const f = withTimeout(hanging, 20);
    await expect(f("https://x.supabase.co/rest/v1/products")).rejects.toBeDefined();
  });
  it("does not put a deadline on storage transfers", async () => {
    let signal: AbortSignal | null | undefined = null;
    const spy: typeof fetch = async (_i, init) => { signal = init?.signal; return new Response("ok"); };
    await withTimeout(spy, 20)("https://x.supabase.co/storage/v1/object/product-media/a.jpg");
    expect(signal).toBeUndefined();
  });
  it("still honours the caller's own abort signal", async () => {
    const ctrl = new AbortController();
    const p = withTimeout(hanging, 10_000)("https://x.supabase.co/rest/v1/products", { signal: ctrl.signal });
    ctrl.abort(new Error("cancelled"));
    await expect(p).rejects.toThrow("cancelled");
  });
});
