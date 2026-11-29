"use client";

// Cormier RMS — move an open bill to another service zone. Lines and payments
// stay as they are; the change is audit-logged by the backend.
import { MapPin } from "lucide-react";
import { useUpdateOrder } from "@/hooks/use-orders";
import { useServiceZones } from "@/hooks/use-service-zones";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";

export function OrderZoneSelect({
  branchId,
  orderId,
  value,
  onChanged,
  onError,
}: {
  branchId: string | null;
  orderId: string;
  value: string | null | undefined;
  onChanged?: (zoneId: string, zoneName: string) => void;
  onError?: (message: string) => void;
}) {
  const { t } = useI18n();
  const zones = useServiceZones(branchId);
  const update = useUpdateOrder(branchId);
  if (!zones.data?.length) return null;
  return (
    <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <MapPin className="h-4 w-4" />
      <span className="sr-only">{t("Service zone")}</span>
      <select
        className="h-9 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
        value={value ?? ""}
        disabled={update.isPending}
        aria-label={t("Service zone")}
        onChange={(e) => {
          const next = e.target.value || null;
          update.mutate(
            { orderId, dto: { serviceZoneId: next } },
            {
              onSuccess: () =>
                onChanged?.(next ?? "", zones.data?.find((z) => z.id === next)?.name ?? t("No zone")),
              onError: (err) =>
                onError?.(err instanceof ApiError ? err.message : t("Could not change the zone")),
            },
          );
        }}
      >
        <option value="">{t("No zone")}</option>
        {zones.data.map((z) => (
          <option key={z.id} value={z.id}>
            {z.name}
          </option>
        ))}
      </select>
    </label>
  );
}
