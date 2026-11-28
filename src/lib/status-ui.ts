import type { ReservationStatus } from "./types";

export const reservationTone: Record<ReservationStatus, "neutral" | "ok" | "warn" | "danger" | "gold" | "info"> = {
  draft: "neutral",
  requested: "info",
  pending_verification: "warn",
  pending_approval: "warn",
  pending_payment: "gold",
  confirmed: "ok",
  active: "ok",
  completed: "neutral",
  cancelled: "neutral",
  rejected: "danger",
  disputed: "danger",
};
