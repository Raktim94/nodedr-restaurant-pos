"use client";

// Cormier RMS — service zones (Plage, Terrasse, Restaurant, Bar, Chambre…).
// A zone used by any bill is deactivated instead of deleted.
import { useState } from "react";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useBranch } from "@/hooks/use-branch";
import {
  useCreateDefaultServiceZones,
  useCreateServiceZone,
  useDeleteServiceZone,
  useServiceZones,
  useUpdateServiceZone,
  type ServiceZone,
} from "@/hooks/use-service-zones";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import { toast } from "@/lib/toast";

export default function ServiceZonesPage() {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const zones = useServiceZones(branchId, true);
  const create = useCreateServiceZone(branchId);
  const defaults = useCreateDefaultServiceZones(branchId);
  const update = useUpdateServiceZone(branchId);
  const remove = useDeleteServiceZone(branchId);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const fail = (e: unknown) => toast.error(e instanceof ApiError ? e.message : t("Could not do that"));

  const add = () => {
    const n = name.trim();
    if (!n) return;
    const sortOrder = ((zones.data ?? []).reduce((m, z) => Math.max(m, z.sortOrder), 0) || 0) + 10;
    create.mutate(
      { name: n, sortOrder: Math.min(sortOrder, 999), isActive: true },
      { onSuccess: () => { setName(""); toast.success(t("Zone added")); }, onError: fail },
    );
  };
  const saveName = (z: ServiceZone) => {
    const n = editName.trim();
    setEditingId(null);
    if (!n || n === z.name) return;
    update.mutate({ id: z.id, dto: { name: n } }, { onError: fail });
  };
  // Swap places with the neighbour (positions are rewritten 10, 20, 30… so ties never block a move).
  const move = (index: number, dir: -1 | 1) => {
    const list = [...(zones.data ?? [])];
    const j = index + dir;
    if (j < 0 || j >= list.length) return;
    [list[index], list[j]] = [list[j], list[index]];
    list.forEach((z, i) => {
      const sortOrder = (i + 1) * 10;
      if (z.sortOrder !== sortOrder) update.mutate({ id: z.id, dto: { sortOrder } }, { onError: fail });
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground">{t("Settings")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Service zones: where guests are served. A table is never required.")}
        </p>
      </div>
      <SettingsTabs />

      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-foreground">{t("New zone")}</span>
          <Input
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && add()}
            placeholder={t("e.g. Pool, VIP lounge")}
          />
        </label>
        <Button type="button" className="h-10" disabled={!name.trim() || create.isPending} onClick={add}>
          {t("Add zone")}
        </Button>
        {zones.data?.length === 0 && (
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={defaults.isPending}
            onClick={() => defaults.mutate(undefined, { onError: fail })}
          >
            {t("Create the default zones")}
          </Button>
        )}
      </Card>

      <Card className="p-0">
        {zones.isLoading ? (
          <div className="p-4">
            <Skeleton className="h-24" />
          </div>
        ) : (zones.data ?? []).length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{t("No service zones yet.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {(zones.data ?? []).map((z, index) => (
              <li key={z.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="flex items-center gap-2">
                  {editingId === z.id ? (
                    <Input
                      autoFocus
                      className="h-9 w-48"
                      maxLength={40}
                      value={editName}
                      aria-label={t("New name")}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={() => saveName(z)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveName(z);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                    />
                  ) : (
                    <span className="font-medium text-foreground">{z.name}</span>
                  )}
                  {!z.isActive && <Badge variant="outline">{t("Inactive")}</Badge>}
                </span>
                <span className="flex flex-wrap gap-1.5">
                  <Button type="button" size="sm" variant="outline" aria-label={t("Move up")} disabled={index === 0} onClick={() => move(index, -1)}>
                    ↑
                  </Button>
                  <Button type="button" size="sm" variant="outline" aria-label={t("Move down")} disabled={index === (zones.data ?? []).length - 1} onClick={() => move(index, 1)}>
                    ↓
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => { setEditingId(z.id); setEditName(z.name); }}>
                    {t("Rename")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => update.mutate({ id: z.id, dto: { isActive: !z.isActive } }, { onError: fail })}
                  >
                    {z.isActive ? t("Deactivate") : t("Activate")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      remove.mutate(z.id, {
                        onSuccess: (r) =>
                          toast.success(r.deleted ? t("Zone deleted") : t("Zone used by bills: deactivated instead")),
                        onError: fail,
                      })
                    }
                  >
                    {t("Delete")}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
