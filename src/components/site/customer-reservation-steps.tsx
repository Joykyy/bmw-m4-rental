import type { Locale } from "@/lib/i18n/config";
import type { ReservationStatus } from "@/lib/types";

/* Phase 4/5: agreement signing, rental payment and deposit authorization actions. */
export function CustomerReservationSteps(_: { reservationId: string; status: ReservationStatus; locale: Locale; rentalPaid: boolean; agreement: { id: string; status: string } | null; deposit: { status: string } | null }) {
  return null;
}
