import { describe, expect, it } from "vitest";
import { issueTickets, pathInScope } from "@/lib/uploads";

const fakeDb = { storage: { from: () => ({ createSignedUploadUrl: async (path: string) => ({ data: { path, token: "tok" }, error: null }) }) } } as never;

describe("direct uploads", () => {
  it("accepts only paths it issued under the prefix", () => {
    expect(pathInScope("c1/proof_of_insurance/0b6f2c1e-5c1a-4c39-9a35-6b8c2f0d9e11.upload", "c1/proof_of_insurance")).toBe(true);
    expect(pathInScope("c2/proof_of_insurance/0b6f2c1e-5c1a-4c39-9a35-6b8c2f0d9e11.upload", "c1/proof_of_insurance")).toBe(false);
    expect(pathInScope("c1/proof_of_insurance/../x/0b6f2c1e-5c1a-4c39-9a35-6b8c2f0d9e11.upload", "c1/proof_of_insurance")).toBe(false);
    expect(pathInScope("c1/proof_of_insurance/evil.html", "c1/proof_of_insurance")).toBe(false);
  });
  it("enforces size, type and count before issuing URLs", async () => {
    expect(await issueTickets(fakeDb, "renter_document", "c1/x", [{ size: 16 * 1024 * 1024, type: "application/pdf" }])).toMatchObject({ ok: false, error: "too_large" });
    expect(await issueTickets(fakeDb, "renter_document", "c1/x", [{ size: 10, type: "text/html" }])).toMatchObject({ ok: false, error: "bad_type" });
    expect(await issueTickets(fakeDb, "renter_document", "c1/x", [{ size: 10, type: "image/png" }, { size: 10, type: "image/png" }])).toMatchObject({ ok: false, error: "too_many" });
    const ok = await issueTickets(fakeDb, "inspection_photo", "r1/pickup", [{ size: 10, type: "image/jpeg" }]);
    expect(ok.ok && pathInScope(ok.tickets[0].path, "r1/pickup")).toBe(true);
  });
});
