import { beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";

// In-memory stand-in for the stripe_events table and row lookups.
const events = new Map<string, { processed_at: string | null }>();
const syncRentalPayment = vi.fn(async () => "succeeded");
const syncDeposit = vi.fn(async () => "authorized");
const syncRefunds = vi.fn(async () => undefined);

function table(name: string) {
  let filterId = "";
  const api = {
    select: () => api,
    eq: (_c: string, v: string) => { filterId = v; return api; },
    maybeSingle: async () => {
      if (name === "stripe_events") return { data: events.get(filterId) ?? null };
      return { data: null };
    },
    single: async () => ({ data: null }),
    insert: async (row: { id: string }) => { if (name === "stripe_events") events.set(row.id, { processed_at: null }); return { error: null }; },
    update: (patch: { processed_at?: string }) => ({ eq: async (_c: string, v: string) => { if (name === "stripe_events" && patch.processed_at) events.set(v, { processed_at: patch.processed_at }); return { error: null }; } }),
  };
  return api;
}

vi.mock("@/lib/supabase/server", () => ({ createSupabaseAdmin: () => ({ from: table }) }));
vi.mock("@/lib/stripe-sync", () => ({ syncRentalPayment, syncDeposit, syncRefunds }));

const SECRET = "whsec_test_secret";
process.env.STRIPE_SECRET_KEY = "sk_test_dummy";
process.env.STRIPE_WEBHOOK_SECRET = SECRET;
const stripe = new Stripe("sk_test_dummy");

async function post(payload: object, signature?: string) {
  const { POST } = await import("@/app/api/stripe/webhook/route");
  const body = JSON.stringify(payload);
  const sig = signature ?? stripe.webhooks.generateTestHeaderString({ payload: body, secret: SECRET });
  const req = new Request("http://localhost/api/stripe/webhook", { method: "POST", body, headers: { "stripe-signature": sig } });
  return POST(req as never);
}

const PAYMENT_ID = "11111111-2222-4333-8444-555555555555";
const event = (id: string) => ({
  id, object: "event", type: "checkout.session.completed", livemode: false, created: 1, api_version: "2026-11-18",
  data: { object: { id: "cs_test", object: "checkout.session", payment_intent: "pi_test", metadata: { kind: "rental", payment_id: PAYMENT_ID } } },
});

describe("Stripe webhook", () => {
  beforeEach(() => { events.clear(); vi.clearAllMocks(); });

  it("rejects an invalid signature", async () => {
    const res = await post(event("evt_1"), "t=1,v1=bad");
    expect(res.status).toBe(400);
    expect(syncRentalPayment).not.toHaveBeenCalled();
  });

  it("reconciles the payment from Stripe and records the event", async () => {
    const res = await post(event("evt_2"));
    expect(res.status).toBe(200);
    expect(syncRentalPayment).toHaveBeenCalledWith(expect.anything(), PAYMENT_ID);
    expect(events.get("evt_2")?.processed_at).toBeTruthy();
  });

  it("ignores a duplicate delivery of a processed event", async () => {
    await post(event("evt_3"));
    const res = await post(event("evt_3"));
    expect(await res.json()).toMatchObject({ duplicate: true });
    expect(syncRentalPayment).toHaveBeenCalledTimes(1);
  });

  it("returns 500 so Stripe retries when processing fails", async () => {
    syncRentalPayment.mockRejectedValueOnce(new Error("db down"));
    const res = await post(event("evt_4"));
    expect(res.status).toBe(500);
    expect(events.get("evt_4")?.processed_at).toBeNull();
  });
});
