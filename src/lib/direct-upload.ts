"use client";

import { requestUploads, completeUploads, type CompleteExtra, type UploadScope } from "@/lib/actions/uploads";
import { createSupabaseBrowser } from "@/lib/supabase/browser";

type Kind = Parameters<typeof requestUploads>[0];

/**
 * Uploads files straight to Supabase Storage with one-time signed URLs issued
 * by the server, then asks the server to verify and record them.
 */
export async function directUpload(kind: Kind, scope: UploadScope, files: File[], extra: CompleteExtra = {}): Promise<{ ok: true; accepted: number; rejected: number } | { ok: false; error: string }> {
  const sb = createSupabaseBrowser();
  if (!sb) return { ok: false, error: "not_configured" };
  if (files.length === 0) return { ok: false, error: "no_file" };
  const issued = await requestUploads(kind, scope, files.map((f) => ({ size: f.size, type: f.type })));
  if (!issued.ok) return issued;
  const done: { path: string; name: string }[] = [];
  await Promise.all(
    issued.tickets.map(async (tk, i) => {
      const f = files[i];
      const { error } = await sb.storage.from(issued.bucket).uploadToSignedUrl(tk.path, tk.token, f, { contentType: f.type || "application/octet-stream" });
      if (!error) done.push({ path: tk.path, name: f.name });
    }),
  );
  if (done.length === 0) return { ok: false, error: "upload_failed" };
  const res = await completeUploads(kind, scope, done, extra);
  if (res.ok) return { ...res, rejected: res.rejected + (files.length - done.length) };
  return res;
}
