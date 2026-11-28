"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";

type Result = { ok: true; message?: string } | { ok: false; error: string };

/**
 * Button + confirmation dialog for consequential actions. Optionally requires
 * a written reason and an explicit acknowledgement checkbox before running.
 */
export function ConfirmAction({
  label,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  reasonLabel,
  reasonMin = 3,
  acknowledge,
  variant = "secondary",
  size = "sm",
  action,
  errorMessages = {},
  disabled,
}: {
  label: string;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  reasonLabel?: string;
  reasonMin?: number;
  acknowledge?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  action: (reason: string) => Promise<Result>;
  errorMessages?: Record<string, string>;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const canConfirm = (!reasonLabel || reason.trim().length >= reasonMin) && (!acknowledge || ack);

  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={disabled} onClick={() => { setError(null); ref.current?.showModal(); }}>{label}</Button>
      <dialog ref={ref} className="m-auto w-[min(32rem,92vw)] rounded-sm border border-line bg-graphite p-0 text-paper backdrop:bg-ink/80" aria-labelledby="dlg-title">
        <div className="p-6">
          <h2 id="dlg-title" className="text-lg font-light">{title}</h2>
          {description && <div className="mt-3 text-sm leading-relaxed text-silver">{description}</div>}
          {reasonLabel && (
            <Field label={reasonLabel} htmlFor="dlg-reason" className="mt-5">
              <Textarea id="dlg-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
          )}
          {acknowledge && <Checkbox className="mt-5" checked={ack} onChange={(e) => setAck(e.target.checked)} label={acknowledge} />}
          {error && <Notice tone="danger" className="mt-5">{errorMessages[error] ?? error}</Notice>}
          <div className="mt-6 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>{cancelLabel}</Button>
            <Button
              type="button"
              variant={variant === "danger" ? "danger" : "primary"}
              disabled={!canConfirm}
              loading={pending}
              onClick={() =>
                start(async () => {
                  const res = await action(reason);
                  if (res.ok) {
                    ref.current?.close();
                    setReason("");
                    setAck(false);
                    router.refresh();
                  } else setError(res.error);
                })
              }
            >
              {confirmLabel}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
