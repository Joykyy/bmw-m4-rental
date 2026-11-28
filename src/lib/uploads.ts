import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Direct-to-storage uploads. Files never pass through our server (hosting
 * platforms cap request bodies at a few MB): the server issues a one-time
 * signed upload URL for a random path it chooses, the browser uploads to
 * Storage, then the server verifies the stored object (size and magic bytes)
 * before recording it. Anything that fails verification is deleted.
 */

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" };

export type UploadKind = "renter_document" | "inspection_photo" | "incident_evidence" | "vehicle_image";

const IMAGES = ["image/jpeg", "image/png", "image/webp", "image/heic"];
export const UPLOAD_RULES: Record<UploadKind, { bucket: string; maxBytes: number; types: string[]; maxFiles: number }> = {
  renter_document: { bucket: "renter-documents", maxBytes: 15 * 1024 * 1024, types: [...IMAGES, "application/pdf"], maxFiles: 1 },
  inspection_photo: { bucket: "inspection-photos", maxBytes: 15 * 1024 * 1024, types: IMAGES, maxFiles: 30 },
  incident_evidence: { bucket: "incident-evidence", maxBytes: 25 * 1024 * 1024, types: [...IMAGES, "application/pdf"], maxFiles: 20 },
  vehicle_image: { bucket: "vehicle-media", maxBytes: 15 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp"], maxFiles: 20 },
};

export type Ticket = { path: string; token: string };

export async function issueTickets(db: SupabaseClient, kind: UploadKind, prefix: string, files: { size: number; type: string }[]): Promise<{ ok: true; bucket: string; tickets: Ticket[] } | { ok: false; error: string }> {
  const rule = UPLOAD_RULES[kind];
  if (files.length === 0) return { ok: false, error: "no_file" };
  if (files.length > rule.maxFiles) return { ok: false, error: "too_many" };
  for (const f of files) {
    if (!Number.isFinite(f.size) || f.size <= 0) return { ok: false, error: "no_file" };
    if (f.size > rule.maxBytes) return { ok: false, error: "too_large" };
    if (f.type && !rule.types.includes(f.type)) return { ok: false, error: "bad_type" };
  }
  const tickets: Ticket[] = [];
  for (let i = 0; i < files.length; i++) {
    // Extension is provisional: the real type is checked from the bytes after upload.
    const path = `${prefix}/${crypto.randomUUID()}.upload`;
    const { data, error } = await db.storage.from(rule.bucket).createSignedUploadUrl(path);
    if (error || !data) return { ok: false, error: "storage_error" };
    tickets.push({ path: data.path, token: data.token });
  }
  return { ok: true, bucket: rule.bucket, tickets };
}

/** True when the path is one we issued under this prefix. */
export function pathInScope(path: string, prefix: string) {
  const esc = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${esc}/[0-9a-f-]{36}\\.upload$`).test(path);
}

function sniffBytes(b: Uint8Array): string | null {
  const hex = Array.from(b).map((x) => x.toString(16).padStart(2, "0")).join("");
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("89504e47")) return "image/png";
  if (hex.startsWith("25504446")) return "application/pdf";
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57454250") return "image/webp";
  if (hex.slice(8, 16) === "66747970") return "image/heic";
  return null;
}

/**
 * Verifies an uploaded object and moves it to its final name (with the real
 * extension). Returns the final path, type and size, or deletes the object.
 */
export async function verifyAndFinalize(db: SupabaseClient, kind: UploadKind, path: string): Promise<{ ok: true; path: string; mime: string; size: number } | { ok: false; error: string }> {
  const rule = UPLOAD_RULES[kind];
  const bucket = db.storage.from(rule.bucket);
  const fail = async (error: string) => { await bucket.remove([path]); return { ok: false as const, error }; };
  const { data: info, error } = await bucket.info(path);
  if (error || !info) return { ok: false, error: "missing" };
  const size = info.size ?? 0;
  if (size <= 0 || size > rule.maxBytes) return fail("too_large");
  const { data: signed } = await bucket.createSignedUrl(path, 60);
  if (!signed) return fail("storage_error");
  const res = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-15" } });
  if (!res.ok) return fail("storage_error");
  const mime = sniffBytes(new Uint8Array(await res.arrayBuffer()).slice(0, 16));
  if (!mime || !rule.types.includes(mime)) return fail("bad_type");
  const finalPath = path.replace(/\.upload$/, `.${EXT[mime]}`);
  const moved = await bucket.move(path, finalPath);
  if (moved.error) return fail("storage_error");
  return { ok: true, path: finalPath, mime, size };
}
