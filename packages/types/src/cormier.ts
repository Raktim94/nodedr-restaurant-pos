// Cormier RMS — schemas specific to the Cormier Plage Resort fork.
// Kept in their own file so upstream NodeDR updates merge cleanly.
import { z } from "zod";

// Service zones: where a guest is served (Plage, Terrasse, Restaurant, Bar, Chambre…).
export const serviceZoneSchema = z.object({
  name: z.string().trim().min(1).max(40),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});
export type ServiceZoneDto = z.infer<typeof serviceZoneSchema>;

export const serviceZoneUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    sortOrder: z.coerce.number().int().min(0).max(999),
    isActive: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type ServiceZoneUpdateDto = z.infer<typeof serviceZoneUpdateSchema>;

// Zones created by "Créer les zones par défaut" when a branch has none yet.
export const CORMIER_DEFAULT_SERVICE_ZONES = ["Plage", "Terrasse", "Restaurant", "Bar", "Chambre"] as const;

// Shared stations (tablets, till PCs) enrolled for PIN sign-in (D-007).
export const stationEnrollSchema = z.object({
  branchId: z.string().min(1),
  name: z.string().trim().min(1).max(60),
  serial: z.string().trim().min(3).max(60).transform((s) => s.toUpperCase()),
  model: z.string().trim().max(60).optional(),
  location: z.string().trim().max(60).optional(),
});
export type StationEnrollDto = z.infer<typeof stationEnrollSchema>;

export const stationPinLoginSchema = z.object({
  userId: z.string().min(1),
  pin: z.string().regex(/^\d{4,8}$/, "4 to 8 digits"),
});
export type StationPinLoginDto = z.infer<typeof stationPinLoginSchema>;

export const staffPinSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, "4 to 8 digits"),
});
export type StaffPinDto = z.infer<typeof staffPinSchema>;

export const ownPinSchema = staffPinSchema.extend({
  currentPassword: z.string().min(1),
});
export type OwnPinDto = z.infer<typeof ownPinSchema>;
