export type Condition = "not_checked" | "ok" | "minor_wear" | "damage";

/** Checklist areas, in walk-around order. Labels are [fr, en]. */
export const INSPECTION_AREAS: { key: string; label: [string, string]; group: "exterior" | "wheels" | "interior" | "items" }[] = [
  { key: "front_bumper", label: ["Pare-chocs avant", "Front bumper"], group: "exterior" },
  { key: "hood", label: ["Capot", "Hood"], group: "exterior" },
  { key: "windshield", label: ["Pare-brise", "Windshield"], group: "exterior" },
  { key: "headlights", label: ["Phares", "Headlights"], group: "exterior" },
  { key: "roof", label: ["Toit", "Roof"], group: "exterior" },
  { key: "left_front_fender", label: ["Aile avant gauche", "Left front fender"], group: "exterior" },
  { key: "left_doors", label: ["Portière gauche", "Left door"], group: "exterior" },
  { key: "left_mirror", label: ["Rétroviseur gauche", "Left mirror"], group: "exterior" },
  { key: "left_rear_quarter", label: ["Panneau arrière gauche", "Left rear quarter"], group: "exterior" },
  { key: "rear_bumper", label: ["Pare-chocs arrière", "Rear bumper"], group: "exterior" },
  { key: "trunk", label: ["Coffre", "Trunk"], group: "exterior" },
  { key: "taillights", label: ["Feux arrière", "Taillights"], group: "exterior" },
  { key: "right_rear_quarter", label: ["Panneau arrière droit", "Right rear quarter"], group: "exterior" },
  { key: "right_doors", label: ["Portière droite", "Right door"], group: "exterior" },
  { key: "right_mirror", label: ["Rétroviseur droit", "Right mirror"], group: "exterior" },
  { key: "right_front_fender", label: ["Aile avant droite", "Right front fender"], group: "exterior" },
  { key: "wheel_fl", label: ["Jante avant gauche", "Front-left wheel"], group: "wheels" },
  { key: "wheel_fr", label: ["Jante avant droite", "Front-right wheel"], group: "wheels" },
  { key: "wheel_rl", label: ["Jante arrière gauche", "Rear-left wheel"], group: "wheels" },
  { key: "wheel_rr", label: ["Jante arrière droite", "Rear-right wheel"], group: "wheels" },
  { key: "tires", label: ["Pneus", "Tires"], group: "wheels" },
  { key: "front_seats", label: ["Sièges avant", "Front seats"], group: "interior" },
  { key: "rear_seats", label: ["Sièges arrière", "Rear seats"], group: "interior" },
  { key: "dashboard", label: ["Tableau de bord", "Dashboard"], group: "interior" },
  { key: "steering_wheel", label: ["Volant", "Steering wheel"], group: "interior" },
  { key: "infotainment", label: ["Écran et commandes", "Screen and controls"], group: "interior" },
  { key: "carpets", label: ["Tapis", "Carpets and mats"], group: "interior" },
  { key: "headliner", label: ["Pavillon", "Headliner"], group: "interior" },
  { key: "cleanliness", label: ["Propreté", "Cleanliness"], group: "interior" },
  { key: "odour", label: ["Odeur (fumée, animaux)", "Odour (smoke, pets)"], group: "interior" },
  { key: "keys", label: ["Clés", "Keys"], group: "items" },
  { key: "vehicle_documents", label: ["Documents du véhicule", "Vehicle documents"], group: "items" },
  { key: "warning_lights", label: ["Témoins au tableau de bord", "Dashboard warning lights"], group: "items" },
];

export const MIN_INSPECTION_PHOTOS = 8;

const RANK: Record<Condition, number> = { not_checked: -1, ok: 0, minor_wear: 1, damage: 2 };

export interface InspectionSnapshot {
  odometer_km: number | null;
  fuel_eighths: number | null;
  items: { area: string; condition: Condition; notes: string | null }[];
}

export interface Comparison {
  changedAreas: { area: string; from: Condition; to: Condition; notes: string | null }[];
  distanceKm: number | null;
  allowanceKm: number | null;
  excessKm: number | null;
  fuelDeltaEighths: number | null;
}

/**
 * Lists differences between the pickup and return inspections. This is a
 * checklist for staff to review, never a finding of fault: wear, prior
 * unrecorded damage and inspection errors all show up the same way.
 */
export function compareInspections(pickup: InspectionSnapshot, ret: InspectionSnapshot, opts: { kmPerDay: number | null; billableDays: number }): Comparison {
  const before = new Map(pickup.items.map((i) => [i.area, i]));
  const changedAreas = ret.items
    .filter((i) => {
      const b = before.get(i.area);
      if (!b || b.condition === "not_checked" || i.condition === "not_checked") return false;
      return RANK[i.condition] > RANK[b.condition];
    })
    .map((i) => ({ area: i.area, from: before.get(i.area)!.condition, to: i.condition, notes: i.notes }));
  const distanceKm = pickup.odometer_km != null && ret.odometer_km != null ? ret.odometer_km - pickup.odometer_km : null;
  const allowanceKm = opts.kmPerDay != null ? opts.kmPerDay * opts.billableDays : null;
  const excessKm = distanceKm != null && allowanceKm != null ? Math.max(0, distanceKm - allowanceKm) : null;
  const fuelDeltaEighths = pickup.fuel_eighths != null && ret.fuel_eighths != null ? ret.fuel_eighths - pickup.fuel_eighths : null;
  return { changedAreas, distanceKm, allowanceKm, excessKm, fuelDeltaEighths };
}

export function areaLabel(key: string, locale: "fr" | "en") {
  const a = INSPECTION_AREAS.find((x) => x.key === key);
  return a ? a.label[locale === "fr" ? 0 : 1] : key;
}
