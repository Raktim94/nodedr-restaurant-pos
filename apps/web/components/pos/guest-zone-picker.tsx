"use client";

// Cormier RMS — customer-centric dine-in: pick the guest and where they are
// served (beach, terrace, bar, room…). The table stays optional.
import { MapPin, Table2 } from "lucide-react";
import { CustomerPicker } from "@/components/pos/customer-picker";
import { Button } from "@/components/ui/button";
import { hasPermission, useCurrentUser } from "@/hooks/use-auth";
import type { Customer } from "@/hooks/use-customers";
import { useCreateDefaultServiceZones, useServiceZones } from "@/hooks/use-service-zones";
import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

export function GuestZonePicker({
  branchId,
  customer,
  onCustomerChange,
  serviceZoneId,
  onZoneChange,
  onStart,
  onPickTable,
}: {
  branchId: string | null;
  customer: Customer | null;
  onCustomerChange: (c: Customer | null) => void;
  serviceZoneId: string;
  onZoneChange: (id: string) => void;
  onStart: () => void;
  onPickTable: () => void;
}) {
  const { t } = useI18n();
  const { data: me } = useCurrentUser();
  const zones = useServiceZones(branchId);
  const createDefaults = useCreateDefaultServiceZones(branchId);
  const canManage = hasPermission(me?.user, "tables.manage");
  const ready = !!customer || !!serviceZoneId;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{t("Guest and service zone")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("The order follows the guest. A table is optional.")}
        </p>
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="zone-heading">
        <h3 id="zone-heading" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <MapPin className="h-4 w-4" />
          {t("Service zone")}
        </h3>
        {zones.data && zones.data.length > 0 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("Service zone")}>
            {zones.data.map((z) => (
              <button
                key={z.id}
                type="button"
                aria-pressed={serviceZoneId === z.id}
                onClick={() => onZoneChange(serviceZoneId === z.id ? "" : z.id)}
                className={cn(
                  "h-11 rounded-xl border px-4 text-sm font-medium transition-colors",
                  serviceZoneId === z.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-secondary",
                )}
              >
                {z.name}
              </button>
            ))}
          </div>
        ) : zones.isLoading ? null : (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <span>{t("No service zones yet.")}</span>
            {canManage && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={createDefaults.isPending}
                onClick={() => createDefaults.mutate()}
              >
                {t("Create the default zones")}
              </Button>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium text-foreground">{t("Guest")}</h3>
        <CustomerPicker branchId={branchId} customer={customer} onSelect={onCustomerChange} />
      </section>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
        <Button type="button" className="h-12" disabled={!ready} onClick={onStart}>
          {t("Start the order")}
        </Button>
        <Button type="button" variant="outline" className="h-12" onClick={onPickTable}>
          <Table2 className="mr-1.5 h-4 w-4" />
          {t("Pick a table instead")}
        </Button>
      </div>
    </div>
  );
}
