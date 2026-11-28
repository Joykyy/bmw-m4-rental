import type { Bilingual } from "./settings-schema";

export type VehicleStatus = "available" | "reserved" | "rented" | "maintenance" | "unavailable";

export interface VehicleSpec {
  label: Bilingual;
  value: Bilingual;
}

export interface VehicleImage {
  id: string;
  url: string;
  alt: Bilingual;
  category: "exterior" | "interior" | "dashboard" | "seats" | "wheels" | "rear" | "front" | "side" | "performance" | "other";
  sortOrder: number;
}

export interface Vehicle {
  id: string;
  slug: string;
  make: string;
  model: string;
  trim: string;
  year: number | null;
  transmission: Bilingual;
  seats: number | null;
  fuelType: Bilingual;
  mileageAllowanceKmPerDay: number | null;
  dailyRateCents: number;
  weeklyRateCents: number | null;
  monthlyRateCents: number | null;
  depositCents: number;
  minDays: number;
  status: VehicleStatus;
  headline: Bilingual;
  description: Bilingual;
  specs: VehicleSpec[];
  features: Bilingual[];
  images: VehicleImage[];
  isPublished: boolean;
}

export type ReservationStatus =
  | "draft"
  | "requested"
  | "pending_verification"
  | "pending_approval"
  | "pending_payment"
  | "confirmed"
  | "active"
  | "completed"
  | "cancelled"
  | "rejected"
  | "disputed";

/** Statuses that occupy the vehicle's calendar (mirrors the DB exclusion constraint). */
export const BLOCKING_STATUSES: ReservationStatus[] = [
  "requested",
  "pending_verification",
  "pending_approval",
  "pending_payment",
  "confirmed",
  "active",
];

export type DepositStatus =
  | "not_required"
  | "pending_authorization"
  | "authorized"
  | "authorization_failed"
  | "partially_captured"
  | "fully_captured"
  | "released"
  | "expired"
  | "under_review";

export type DocumentStatus = "not_submitted" | "submitted" | "under_review" | "approved" | "rejected" | "expired";

export type IncidentStatus =
  | "reported"
  | "under_review"
  | "awaiting_renter_response"
  | "approved_for_charge"
  | "charge_submitted"
  | "charge_successful"
  | "charge_failed"
  | "disputed"
  | "resolved";

export type IncidentType = "damage" | "excess_mileage" | "late_return" | "cleaning" | "lost_key" | "fuel" | "other";

export type Role = "owner" | "admin" | "customer";
