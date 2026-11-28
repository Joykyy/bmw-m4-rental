"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestChange } from "@/lib/actions/reservations";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { Notice } from "@/components/ui/misc";

export function ChangeRequest({ id, canWithdraw, labels }: { id: string; canWithdraw: boolean; labels: { requestCancel: string; withdraw: string; requestModify: string; message: string; send: string; sent: string; error: string; confirmWithdraw: string } }) {
  const [mode, setMode] = useState<"cancel" | "modify" | null>(null);
  const [msg, setMsg] = useState("");
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (state === "sent") return <Notice tone="ok">{labels.sent}</Notice>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="sm" variant={mode === "modify" ? "light" : "secondary"} onClick={() => setMode("modify")}>{labels.requestModify}</Button>
        <Button type="button" size="sm" variant={mode === "cancel" ? "danger" : "ghost"} onClick={() => setMode("cancel")}>{canWithdraw ? labels.withdraw : labels.requestCancel}</Button>
      </div>
      {mode && (
        <div className="space-y-3">
          <Textarea rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} aria-label={labels.message} placeholder={labels.message} />
          <Button
            type="button"
            size="sm"
            loading={pending}
            disabled={mode === "modify" && msg.trim().length < 5}
            onClick={() => {
              if (mode === "cancel" && canWithdraw && !confirm(labels.confirmWithdraw)) return;
              start(async () => {
                const r = await requestChange(id, mode, msg);
                setState(r.ok ? "sent" : "error");
                if (r.ok) router.refresh();
              });
            }}
          >
            {labels.send}
          </Button>
          {state === "error" && <Notice tone="danger">{labels.error}</Notice>}
        </div>
      )}
    </div>
  );
}
