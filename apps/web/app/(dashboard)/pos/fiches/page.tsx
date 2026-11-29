"use client";

// Cormier RMS — the cashier's screen: open fiches first, the menu only on demand.
// Pick a fiche to see every line of the bill, then the options below it
// (zone, add items, discount, payment) through the existing checkout panel.
import { ChevronLeft, MapPin, Plus, Search, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BranchNotice } from "@/components/layout/branch-notice";
import { CheckoutPanel } from "@/components/pos/checkout-panel";
import { OrderZoneSelect } from "@/components/pos/order-zone-select";
import { ElapsedTimer } from "@/components/tables/elapsed-timer";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusNote, useNoteToast } from "@/components/ui/status-note";
import { useBranch } from "@/hooks/use-branch";
import { useOpenOrders, useOrder, type OpenOrder } from "@/hooks/use-orders";
import { useStaffFormat } from "@/hooks/use-staff-format";
import { useI18n } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

export default function FichesPage() {
  const { t } = useI18n();
  const fmt = useStaffFormat();
  const { branchId } = useBranch();
  const open = useOpenOrders(branchId);
  const { note, clear: clearNote, toast } = useNoteToast();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const title = (o: OpenOrder) =>
    o.customer?.name ??
    o.guestName ??
    (o.table ? (o.table.name ?? t("Table {number}", { number: o.table.number })) : null) ??
    t("Bill #{orderNumber}", { orderNumber: o.orderNumber });

  const fiches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (open.data ?? [])
      .filter((o) =>
        !q ||
        [o.customer?.name, o.customer?.phone, o.guestName, o.orderNumber, o.serviceZone?.name, o.table?.number, o.table?.name]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q)),
      )
      .sort((a, b) => Number(b.totalAmount) - Number(a.totalAmount));
  }, [open.data, search]);
  const selected = open.data?.find((o) => o.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <StatusNote note={note} onClear={clearNote} />
      <BranchNotice />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{t("Open fiches")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("{count} open accounts · tap a fiche to see the order and take payment", { count: open.data?.length ?? 0 })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button render={<Link href="/pos?menu=1" />} nativeButton={false} variant="outline" className="h-10">
            <UtensilsCrossed className="mr-1.5 h-4 w-4" />
            {t("Menu")}
          </Button>
          <Button render={<Link href="/pos?menu=1" />} nativeButton={false} className="h-10">
            <Plus className="mr-1.5 h-4 w-4" />
            {t("New order")}
          </Button>
        </div>
      </div>

      <label className="relative max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="h-11 pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("Name, phone, room, bill number")}
          aria-label={t("Search open fiches")}
        />
      </label>

      <div className={cn("grid gap-4", selected && "lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]")}>
        <div className={cn(selected && "max-lg:hidden")}>
          {open.isError && !open.data ? (
            <QueryError error={open.error} what={t("the open bills")} onRetry={() => void open.refetch()} retrying={open.isFetching} />
          ) : open.isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-36 rounded-2xl" />
              ))}
            </div>
          ) : fiches.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("No open fiches.")}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {fiches.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  aria-pressed={o.id === selectedId}
                  className={cn(
                    "flex min-h-36 flex-col gap-2 rounded-2xl border bg-card p-4 text-left transition-colors hover:border-primary",
                    o.id === selectedId ? "border-primary ring-2 ring-primary/20" : "border-border",
                  )}
                >
                  <span className="truncate text-base font-semibold text-foreground">{title(o)}</span>
                  <span className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>#{o.orderNumber}</span>
                    {o.serviceZone && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {o.serviceZone.name}
                      </span>
                    )}
                    {o.table && <span>{o.table.name ?? t("Table {number}", { number: o.table.number })}</span>}
                    {o.items && <span>{t("Lines: {count}", { count: o.items.length })}</span>}
                  </span>
                  {o.createdAt && <ElapsedTimer since={o.createdAt} className="text-xs text-muted-foreground" />}
                  <span className="mt-auto flex items-baseline justify-between">
                    <span className="text-xs text-muted-foreground">{t("Total")}</span>
                    <span className="text-xl font-semibold text-primary tabular-nums">{fmt.currency(o.totalAmount)}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {selected && (
          <Card className="flex flex-col gap-4 p-4 sm:p-5">
            <FicheDetail
              key={selected.id}
              branchId={branchId}
              order={selected}
              title={title(selected)}
              onClose={() => setSelectedId(null)}
              onZoneChanged={(name) => toast.success(t("Moved to {zone}", { zone: name }))}
              onError={(m) => toast.error(m)}
            />
          </Card>
        )}
      </div>
    </div>
  );
}

function FicheDetail({
  branchId,
  order,
  title,
  onClose,
  onZoneChanged,
  onError,
}: {
  branchId: string | null;
  order: OpenOrder;
  title: string;
  onClose: () => void;
  onZoneChanged: (name: string) => void;
  onError: (message: string) => void;
}) {
  const { t } = useI18n();
  const fmt = useStaffFormat();
  const detail = useOrder(branchId, order.id);
  const d = detail.data;

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button type="button" onClick={onClose} className="mb-1 flex items-center gap-1 text-sm text-muted-foreground lg:hidden">
            <ChevronLeft className="h-4 w-4" />
            {t("Open fiches")}
          </button>
          <h2 className="truncate text-lg font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">
            {t("Bill #{orderNumber}", { orderNumber: order.orderNumber })}
            {order.customer?.phone ? ` · ${order.customer.phone}` : ""}
          </p>
        </div>
        <Button render={<Link href={`/pos?orderId=${order.id}`} />} nativeButton={false} variant="outline" className="h-10 shrink-0">
          <Plus className="mr-1.5 h-4 w-4" />
          {t("Add items")}
        </Button>
      </div>

      <OrderZoneSelect
        branchId={branchId}
        orderId={order.id}
        value={d?.serviceZoneId ?? order.serviceZoneId}
        onChanged={(_, name) => onZoneChanged(name)}
        onError={onError}
      />

      <section aria-label={t("Order lines")} className="rounded-xl border border-border">
        {!d ? (
          <div className="p-3">
            <Skeleton className="h-20" />
          </div>
        ) : d.items.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">{t("Nothing ordered yet.")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {d.items.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium text-foreground">{i.quantity}× {i.nameSnapshot}</span>
                  {i.modifiers.length > 0 && (
                    <span className="block text-xs text-muted-foreground">
                      {i.modifiers.map((m) => m.nameSnapshot).join(", ")}
                    </span>
                  )}
                  {i.kitchenNote && <span className="block text-xs text-warning">{i.kitchenNote}</span>}
                </span>
                <span className="shrink-0 tabular-nums text-foreground">{fmt.currency(i.lineTotal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CheckoutPanel order={order} branchId={branchId} initialCustomer={order.customer} onDone={onClose} />
    </>
  );
}
