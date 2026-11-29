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
