"use client";

import { useI18n } from "@/lib/i18n/context";
import { toast } from "@/lib/toast";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useUpdateBranchSettings, type BranchSettings } from "@/hooks/use-settings";

export function KitchenTicketsCard({
  branchId,
  branch,
}: {
  branchId: string | null;
  branch: BranchSettings;
}) {
  const { t } = useI18n();
  const update = useUpdateBranchSettings(branchId);
  const save = (dto: { ticketMode?: "KDS" | "BILL_ONLY" }) =>
    update.mutate(dto, {
      onSuccess: () => toast.success(t("Saved")),
      onError: (err) => toast.error(err instanceof Error ? err.message : t("Could not save")),
    });

  return (
    <Card className="flex flex-col gap-4 p-6">
      <div>
        <h2 className="text-[18px] font-medium text-foreground">{t("Kitchen tickets")}</h2>
        <p className="text-sm text-muted-foreground">
          {t("Counter-service branches that prepare food at the counter can turn off kitchen tickets. Orders become bills only — no KOT is created and nothing is sent to the Kitchen Display. QR, kiosk and online orders still reach the kitchen.")}
        </p>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="ticket-mode">{t("Generate kitchen tickets")}</Label>
          <p className="text-xs text-muted-foreground">
            {t("On = every order creates a kitchen ticket (default). Off = counter service: orders are bills only, nothing goes to the Kitchen Display.")}
          </p>
        </div>
        <Switch
          id="ticket-mode"
          checked={branch.ticketMode === "KDS"}
          disabled={update.isPending}
          onCheckedChange={(v) => save({ ticketMode: v ? "KDS" : "BILL_ONLY" })}
        />
      </div>
    </Card>
  );
}