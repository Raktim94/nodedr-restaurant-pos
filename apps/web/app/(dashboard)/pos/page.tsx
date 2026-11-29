"use client";

import { useStaffFormat } from "@/hooks/use-staff-format";
import { ChevronLeft, MonitorSmartphone, ReceiptText, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { StatusNote, useNoteToast } from "@/components/ui/status-note";
import { publishDisplay } from "@/lib/customer-display";
import { BranchNotice } from "@/components/layout/branch-notice";
import { CartPanel, type DeliveryDetails, type PosOrderType } from "@/components/pos/cart-panel";
import { cartLineKey, cartLineName, type CartLine, type Portion } from "@/components/pos/cart-line";
import { clearDraft, switchTableDraft, type Drafts } from "@/lib/pos-drafts";
import { CheckoutPanel } from "@/components/pos/checkout-panel";
import { KitchenProgressWidget } from "@/components/pos/kitchen-progress-widget";
import { ModifierPickerDialog } from "@/components/pos/modifier-picker-dialog";
import { PosTablePicker } from "@/components/pos/pos-table-picker";
import { GuestZonePicker } from "@/components/pos/guest-zone-picker";
import { OrderZoneSelect } from "@/components/pos/order-zone-select";
import { useCurrentUser } from "@/hooks/use-auth";
import type { Customer } from "@/hooks/use-customers";
import { useServiceZones } from "@/hooks/use-service-zones";
import { ProductGrid } from "@/components/pos/product-grid";
import { Card } from "@/components/ui/card";
import { useBranch } from "@/hooks/use-branch";
import { useDisplaySettings } from "@/hooks/use-settings";
import { useMenuItems, type MenuItem } from "@/hooks/use-menu";
import { toInclusivePrice } from "@/lib/pricing-preview";
import { findItemByCode, pushKey, SCAN_MAX_GAP_MS, type ScanBuffer } from "@/lib/pos-scan";
import { useMenuPauseLabels } from "@/hooks/use-menu-pauses";
import { withReportedPauses } from "@/lib/menu-pauses";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n/context";
import {
  useAddOrderItems,
  useCreateOrder,
  useOpenOrdersForCustomer,
  useOpenOrdersForTable,
  useOrder,
  useUpdateOrder,
  type CreatedOrder,
  type OpenOrder,
} from "@/hooks/use-orders";
import { useFloors, type RestaurantTable } from "@/hooks/use-tables";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function PosPage() {
  return (
    <Suspense fallback={null}>
      <PosPageInner />
    </Suspense>
  );
}

function PosPageInner() {
  const fmt = useStaffFormat();
  const { branchId, isLoading: branchLoading } = useBranch();
  const menu = useMenuItems(branchId);
  const queryClient = useQueryClient();
  const { t: translate, t } = useI18n();
  const allItems = menu.data;
  const { data: settings } = useDisplaySettings(branchId);
  const pauseLabels = useMenuPauseLabels(allItems, settings?.restaurant.timezone);
  const taxMode = settings?.branch.taxMode ?? "INCLUSIVE";
  const { note, clear: clearNote, toast } = useNoteToast();
  const floorsQuery = useFloors(branchId);
  const floors = floorsQuery.data;
  const tables = floors?.flatMap((f) => f.tables) ?? [];
  const searchParams = useSearchParams();
  const preselectedTableId = searchParams.get("tableId") ?? "";
  // Cormier: /pos?orderId=... reopens an open bill (from the cashier's fiches) to add items.
  const preselectedOrderId = searchParams.get("orderId") ?? "";
  const router = useRouter();
  const { data: me } = useCurrentUser();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [orderType, setOrderType] = useState<PosOrderType>(preselectedTableId ? "DINE_IN" : "TAKEAWAY");
  const [delivery, setDelivery] = useState<DeliveryDetails>({ address: "", pincode: "", phone: "" });
  const [scheduledFor, setScheduledFor] = useState("");
  const [tableId, setTableIdRaw] = useState(preselectedTableId);
  // Unsent cart per table, so switching tables never moves or loses items.
  const [drafts, setDrafts] = useState<Drafts<CartLine>>({});
  const setTableId = (next: string) => {
    if (next === tableId) return;
    const r = switchTableDraft(drafts, tableId, next, lines);
    setDrafts(r.drafts);
    setLines(r.lines);
    setSelectedBillId(null);
    setTableIdRaw(next);
  };
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  // Cormier: customer-centric dine-in. The guest and the service zone replace the
  // table as the way to find the bill; picking a table stays possible.
  const [guestCustomer, setGuestCustomer] = useState<Customer | null>(null);
  const [serviceZoneId, setServiceZoneId] = useState("");
  const [guestReady, setGuestReady] = useState(false);
  const [pickTable, setPickTable] = useState(false);
  const [pinnedBill, setPinnedBill] = useState<OpenOrder | null>(null);
  const zonesQuery = useServiceZones(branchId);
  const zoneName = zonesQuery.data?.find((z) => z.id === serviceZoneId)?.name ?? "";
  const [pickerItem, setPickerItem] = useState<MenuItem | null>(null);
  const [activeOrder, setActiveOrder] = useState<CreatedOrder | null>(null);
  const [activeCustomer, setActiveCustomer] = useState<OpenOrder["customer"]>(null);
  // True right after "Send to kitchen" so the return actions can say what just happened.
  const [justSent, setJustSent] = useState(false);
  // /pos?tableId=... can change while this page stays mounted.
  const [seenPreselected, setSeenPreselected] = useState(preselectedTableId);
  if (preselectedTableId !== seenPreselected) {
    setSeenPreselected(preselectedTableId);
    if (preselectedTableId && !activeOrder) {
      setOrderType("DINE_IN");
      setTableId(preselectedTableId);
    }
  }
  // Cormier: the cashier starts from the open fiches, not the menu (?menu=1 opens the menu).
  const isCashier = me?.user.roleName === "CASHIER";
  const wantsMenu = searchParams.get("menu") === "1";
  useEffect(() => {
    if (isCashier && !preselectedTableId && !preselectedOrderId && !wantsMenu) {
      router.replace("/pos/fiches");
    }
  }, [isCashier, preselectedTableId, preselectedOrderId, wantsMenu, router]);
  const preselectedOrder = useOrder(branchId, preselectedOrderId || null);
  const [seenOrderId, setSeenOrderId] = useState("");
  if (preselectedOrder.data && preselectedOrder.data.id !== seenOrderId && !activeOrder) {
    const o = preselectedOrder.data;
    setSeenOrderId(o.id);
    if (o.status === "OPEN") {
      setOrderType("DINE_IN");
      if (o.tableId) {
        setTableIdRaw(o.tableId);
      } else {
        setGuestCustomer(o.customer);
        setServiceZoneId(o.serviceZoneId ?? "");
        setGuestReady(true);
        setPinnedBill(o as unknown as OpenOrder);
      }
      setSelectedBillId(o.id);
    }
  }
  // Phones show the menu full-screen and the cart/checkout as an overlay; from
  // lg up both sit side by side and this flag is ignored.
  const [cartOpen, setCartOpen] = useState(false);

  // Mirror the cart to the customer-facing display (/customer-display).
  useEffect(() => {
    if (activeOrder) return;
    publishDisplay(
      lines.length === 0
        ? { kind: "idle" }
        : {
            kind: "cart",
            lines: lines.map((l) => ({
              name: l.modifierLabel ? `${cartLineName(l)} (${l.modifierLabel})` : cartLineName(l),
              quantity: l.quantity,
              total: l.unitPrice * l.quantity,
            })),
            subtotal: lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0),
          },
    );
  }, [lines, activeOrder]);

  const createOrder = useCreateOrder(branchId);
  const updateOrder = useUpdateOrder(branchId);
  const addOrderItems = useAddOrderItems(branchId);
  const openBillsQuery = useOpenOrdersForTable(
    branchId,
    orderType === "DINE_IN" ? tableId || null : null,
  );
  // Cormier: without a table, the guest's open bills play the same role.
  const guestMode = orderType === "DINE_IN" && !tableId && guestReady;
  const guestBillsEnabled = guestMode && !!guestCustomer;
  const guestBillsQuery = useOpenOrdersForCustomer(
    branchId,
    guestBillsEnabled ? guestCustomer.id : null,
  );
  const existingOrders = guestMode
    ? guestBillsEnabled
      ? guestBillsQuery.data
      : pinnedBill
        ? [pinnedBill]
        : []
    : openBillsQuery.data;
  // A table can carry several open bills; the user picks which one gets the
  // new items (default: the newest). Until the table's bills are loaded we do
  // not know whether this is a new bill or a new round, so submitting waits.
  const checkingTable =
    (orderType === "DINE_IN" && !!tableId && (openBillsQuery.isPending || openBillsQuery.isFetching)) ||
    (guestBillsEnabled && (guestBillsQuery.isPending || guestBillsQuery.isFetching));
  const existingOrder =
    existingOrders?.find((o) => o.id === selectedBillId) ?? existingOrders?.[0];

  const addLine = (
    menuItemId: string,
    name: string,
    unitPrice: number,
    modifierIds: string[],
    modifierLabel: string,
    portion?: Portion,
  ) => {
    const key = cartLineKey(menuItemId, modifierIds, portion);
    setLines((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        return prev.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { key, menuItemId, name, unitPrice, quantity: 1, modifierIds, modifierLabel, portion }];
    });
  };

  const handleSelect = (item: MenuItem) => {
    const pause = pauseLabels.get(item.id);
    if (pause) {
      toast.warning(`${item.name} · ${pause}`);
      return;
    }
    if (item.modifierGroups.length > 0 || item.halfPrice != null) {
      setPickerItem(item);
      return;
    }
    addLine(
      item.id,
      item.name,
      toInclusivePrice(Number(item.price), Number(item.taxRatePercent ?? 0), taxMode),
      [],
      "",
    );
  };

  // Keyboard-wedge barcode scanner: it types the code as a fast burst + Enter. Listen anywhere on the page except
  // inside a text field (the search box handles its own Enter), look the code up across all categories and add it.
  const scanRef = useRef({ buf: { text: "", last: 0 } as ScanBuffer, items: allItems, select: handleSelect, toast });
  useEffect(() => {
    scanRef.current.items = allItems;
    scanRef.current.select = handleSelect;
    scanRef.current.toast = toast;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const r = scanRef.current;
      // While a scanner burst is in progress, swallow printable keys (including
      // space). Otherwise each space in a code like "COLA 500" activates the
      // focused menu tile before the scanned item is added.
      const inBurst =
        r.buf.last !== 0 &&
        e.timeStamp - r.buf.last <= SCAN_MAX_GAP_MS &&
        e.key.length === 1;
      const { buf, code } = pushKey(r.buf, e.key, e.timeStamp);
      r.buf = buf;
      if (inBurst) e.preventDefault();
      if (!code) return;
      e.preventDefault();
      const item = findItemByCode(r.items, code);
      if (item) r.select(item);
      else r.toast.error(translate("No menu item with barcode {code}. Add the barcode to the item or its stock ingredient.", { code }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [translate]);

  const handleModifierConfirm = (modifierIds: string[], modifierLabel: string, portion?: Portion) => {
    if (!pickerItem || pauseLabels.has(pickerItem.id)) return;
    const modifierTotal = modifierIds.reduce((sum, id) => {
      const mod = pickerItem.modifierGroups
        .flatMap((g) => g.modifierGroup.modifiers)
        .find((m) => m.id === id);
      return sum + (mod ? Number(mod.priceAdjustment) : 0);
    }, 0);
    const base =
      portion?.customPrice ??
      (portion?.kind === "HALF" ? Number(pickerItem.halfPrice) : Number(pickerItem.price));
    addLine(
      pickerItem.id,
      pickerItem.name,
      toInclusivePrice(
        base + modifierTotal,
        Number(pickerItem.taxRatePercent ?? 0),
        taxMode,
      ),
      modifierIds,
      modifierLabel,
      portion,
    );
  };

  const updateQuantity = (key: string, delta: number) => {
    setLines((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const handleOrderError = (err: unknown, fallback: string) => {
    if (err instanceof ApiError && err.code === "ITEM_UNAVAILABLE") {
      if (err.pausedItems.length) {
        queryClient.setQueriesData<MenuItem[]>({ queryKey: ["menu", "items", branchId] },
          (items) => items && withReportedPauses(items, err.pausedItems));
        void menu.refetch();
        toast.warning(t("menu.removePaused"));
        return;
      }
      void menu.refetch();
    }
    toast.error(err instanceof ApiError ? err.message : fallback);
  };

  const handleSubmit = () => {
    if (checkingTable || lines.some((line) => pauseLabels.has(line.menuItemId))) return;
    const sentTableId = tableId;
    const items = lines.map((l) => ({
      menuItemId: l.menuItemId,
      quantity: l.quantity,
      modifierIds: l.modifierIds,
      ...(l.portion
        ? {
            portion: l.portion.kind,
            customPrice: l.portion.customPrice,
            ...(l.portion.kind === "CUSTOM" ? { customLabel: l.portion.customLabel } : {}),
          }
        : {}),
    }));

    if (existingOrder) {
      addOrderItems.mutate(
        { orderId: existingOrder.id, dto: { items } },
        {
          onSuccess: (order) => {
            setDrafts((d) => clearDraft(d, sentTableId));
            // Cormier: the guest is now served in the zone picked for this round.
            if (guestMode && serviceZoneId && existingOrder.serviceZoneId !== serviceZoneId) {
              updateOrder.mutate({ orderId: existingOrder.id, dto: { serviceZoneId } });
            }
            setActiveCustomer(existingOrder.customer);
            setActiveOrder(order);
            setJustSent(true);
            setCartOpen(true);
            toast.success(translate("Added to order #{orderNumber} — sent to kitchen", { orderNumber: order.orderNumber }));
          },
          onError: (err) => handleOrderError(err, translate("Could not add items")),
        },
      );
      return;
    }

    createOrder.mutate(
      {
        type: orderType,
        tableId: orderType === "DINE_IN" ? tableId || undefined : undefined,
        ...(orderType === "DINE_IN" && guestCustomer ? { customerId: guestCustomer.id } : {}),
        ...(orderType === "DINE_IN" && serviceZoneId ? { serviceZoneId } : {}),
        ...(orderType === "DELIVERY" ? { delivery } : {}),
        ...(orderType !== "DINE_IN" && scheduledFor
          ? { scheduledFor: new Date(scheduledFor).toISOString() }
          : {}),
        items,
      },
      {
        onSuccess: (order) => {
          setDrafts((d) => clearDraft(d, sentTableId));
          setActiveCustomer(orderType === "DINE_IN" ? guestCustomer : null);
          setActiveOrder(order);
          setJustSent(true);
          setCartOpen(true);
          toast.success(translate("Order #{orderNumber} sent to kitchen", { orderNumber: order.orderNumber }));
        },
        onError: (err) => handleOrderError(err, translate("Could not create order")),
      },
    );
  };

  const viewExistingOrder = () => {
    if (existingOrder) {
      setActiveCustomer(existingOrder.customer);
      setActiveOrder(existingOrder);
      setJustSent(false);
      setCartOpen(true);
    }
  };

  // "Back to this table": leave the payment view but stay on the same table and
  // the same bill, so staff can add another round now or take payment later.
  // The sent items are already on the bill; unsent drafts of other tables stay.
  const backToTable = () => {
    if (!activeOrder || orderType !== "DINE_IN" || !(tableId || guestReady)) return;
    const billId = activeOrder.id;
    setActiveOrder(null);
    setActiveCustomer(null);
    setJustSent(false);
    setLines([]);
    setCartOpen(false);
    setSelectedBillId(billId);
  };

  const resetForNewOrder = () => {
    setJustSent(false);
    setActiveOrder(null);
    setCartOpen(false);
    // The sent cart is gone; other tables' unsent drafts stay.
    setLines([]);
    setSelectedBillId(null);
    setTableIdRaw("");
    setActiveCustomer(null);
    setGuestCustomer(null);
    setServiceZoneId("");
    setGuestReady(false);
    setPickTable(false);
    setPinnedBill(null);
    setDelivery({ address: "", pincode: "", phone: "" });
    setScheduledFor("");
  };

  const handleTablePick = (table: RestaurantTable) => {
    setPickTable(false);
    setTableId(table.id);
  };

  // Counter-first: new tickets default to Takeaway so the menu shows at once;
  // the table grid only appears when the cashier picks Dine-in (or arrives
  // via ?tableId=...).
  // Click-to-order: for a fresh dine-in ticket, land on a visual table grid
  // first — the rest of the flow (menu, cart, bill-or-add-more) is
  // unchanged once a table's picked. Takeaway orders and orders already
  // mid-flow (tableId set, or viewing/paying an order) skip straight past
  // it, same as arriving here from the Tables page's own "New order" link
  // (?tableId=... pre-fills this and never shows the picker).
  const tableLabel = (() => {
    const t = tables.find((x) => x.id === tableId);
    return t ? (t.name ?? translate("Table {number}", { number: t.number })) : "";
  })();
  const activeDetail = useOrder(branchId, activeOrder?.id ?? null);
  const showTablePicker = orderType === "DINE_IN" && !tableId && !activeOrder && !guestReady;
  const guestLabel = guestCustomer?.name ?? guestCustomer?.phone ?? "";

  return (
    <div className="flex h-[calc(100dvh-10rem)] flex-col gap-4 lg:h-[calc(100dvh-8rem)]">
      <StatusNote note={note} onClear={clearNote} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <KitchenProgressWidget branchId={branchId} />
        </div>
        <Link
          href="/pos/fiches"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <ReceiptText className="h-3.5 w-3.5" />
          {translate("Open fiches")}
        </Link>
        <a
          href="/customer-display"
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          title={translate("Opens the customer-facing screen in a new window — drag it to the second monitor")}
        >
          <MonitorSmartphone className="h-3.5 w-3.5" />
          {translate("Customer display")}
        </a>
      </div>

      <BranchNotice />

      {showTablePicker && !pickTable ? (
        <Card className="flex-1 overflow-y-auto p-5">
          <GuestZonePicker
            branchId={branchId}
            customer={guestCustomer}
            onCustomerChange={setGuestCustomer}
            serviceZoneId={serviceZoneId}
            onZoneChange={setServiceZoneId}
            onStart={() => setGuestReady(true)}
            onPickTable={() => setPickTable(true)}
          />
        </Card>
      ) : showTablePicker ? (
        <Card className="flex-1 overflow-hidden p-5">
          <Button type="button" variant="outline" className="mb-3" onClick={() => setPickTable(false)}>
            {translate("Back to guest and zone")}
          </Button>
          <PosTablePicker
            floors={floors ?? []}
            onSelect={handleTablePick}
            isLoading={floorsQuery.isLoading || branchLoading}
            error={floorsQuery.isError ? floorsQuery.error : null}
            onRetry={() => void floorsQuery.refetch()}
            retrying={floorsQuery.isFetching}
          />
        </Card>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-hidden lg:grid-cols-[1fr_360px]">
          <div className="flex min-h-0 flex-col gap-3">
            <Card className="min-h-0 flex-1 overflow-hidden p-3 sm:p-5">
              <ProductGrid
                branchId={branchId}
                onSelect={handleSelect}
                menu={menu}
                pauseLabels={pauseLabels}
                taxMode={taxMode}
              />
            </Card>
          </div>

          <Card
            className={cn(
              "min-h-0 overflow-hidden p-5",
              cartOpen
                ? "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:rounded-none max-lg:p-4 max-lg:pt-[max(1rem,env(safe-area-inset-top))] max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
                : "max-lg:hidden",
            )}
          >
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="mb-3 -ml-1 flex items-center gap-1 text-sm font-medium text-muted-foreground lg:hidden"
            >
              <ChevronLeft className="h-4 w-4" />
              {translate("Back to menu")}
            </button>
            {activeOrder && (
              <div
                role="status"
                className="mb-3 flex flex-col gap-2 rounded-xl border border-success/30 bg-success/10 p-3"
              >
                <p className="text-sm font-medium text-foreground">
                  {justSent ? translate("Order #{orderNumber} sent to kitchen", { orderNumber: activeOrder.orderNumber }) : translate("Bill #{orderNumber}", { orderNumber: activeOrder.orderNumber })}
                  {orderType === "DINE_IN" && tableId && (
                    <span className="font-normal text-muted-foreground"> · {tableLabel}</span>
                  )}
                  {guestMode && guestLabel && (
                    <span className="font-normal text-muted-foreground"> · {guestLabel}</span>
                  )}
                </p>
                {orderType === "DINE_IN" && (
                  <OrderZoneSelect
                    branchId={branchId}
                    orderId={activeOrder.id}
                    value={activeDetail.data ? (activeDetail.data.serviceZoneId ?? "") : serviceZoneId}
                    onChanged={(id, name) => {
                      setServiceZoneId(id);
                      toast.success(translate("Moved to {zone}", { zone: name }));
                    }}
                    onError={(m) => toast.error(m)}
                  />
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {orderType === "DINE_IN" && (tableId || guestMode) && (
                    <Button type="button" variant="outline" className="h-11" onClick={backToTable}>
                      {tableId ? translate("Back to this table") : translate("Back to this guest")}
                    </Button>
                  )}
                  <Button
                    type="button"
                    className={cn("h-11", !(orderType === "DINE_IN" && (tableId || guestMode)) && "sm:col-span-2")}
                    onClick={resetForNewOrder}
                  >
                    {translate("Back to POS menu")}
                  </Button>
                </div>
              </div>
            )}
            {!activeOrder && guestMode && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-3 py-2 text-sm">
                <span className="min-w-0 truncate">
                  <span className="font-medium text-foreground">{guestLabel || translate("Walk-in guest")}</span>
                  {zoneName && <span className="text-muted-foreground"> · {zoneName}</span>}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={() => setGuestReady(false)}>
                  {translate("Change")}
                </Button>
              </div>
            )}
            {activeOrder ? (
              <CheckoutPanel
                order={activeOrder}
                branchId={branchId}
                initialCustomer={activeCustomer}
                onDone={resetForNewOrder}
              />
            ) : (
              <CartPanel
                lines={lines}
                pauseLabels={pauseLabels}
                orderType={orderType}
                onOrderTypeChange={setOrderType}
                tables={tables}
                tableId={tableId}
                onTableChange={setTableId}
                guestMode={guestMode}
                onIncrement={(key) => updateQuantity(key, 1)}
                onDecrement={(key) => updateQuantity(key, -1)}
                onRemove={removeLine}
                onSubmit={handleSubmit}
                isSubmitting={createOrder.isPending || addOrderItems.isPending}
                existingOrderNumber={existingOrder?.orderNumber}
                onViewExistingOrder={existingOrder ? viewExistingOrder : undefined}
                openBills={existingOrders?.map((o) => ({ id: o.id, orderNumber: o.orderNumber }))}
                selectedBillId={existingOrder?.id ?? null}
                onSelectBill={setSelectedBillId}
                checkingTable={checkingTable}
                delivery={delivery}
                onDeliveryChange={setDelivery}
                scheduledFor={scheduledFor}
                onScheduledForChange={setScheduledFor}
                branchId={branchId}
                taxMode={taxMode}
              />
            )}
          </Card>
        </div>
      )}

      {!showTablePicker && !cartOpen && (lines.length > 0 || activeOrder || existingOrder) && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex h-14 items-center justify-between rounded-2xl bg-primary px-4 text-primary-foreground shadow-lg active:scale-[0.98] lg:hidden"
          style={{ backgroundImage: "var(--gradient-primary)" }}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <ShoppingCart className="h-5 w-5" />
            {activeOrder
              ? translate("Order #{orderNumber} — pay", { orderNumber: activeOrder.orderNumber })
              : lines.length > 0
                ? translate("View cart · {reduce} items", { reduce: lines.reduce((n, l) => n + l.quantity, 0) })
                : translate("Open bill #{orderNumber} — view", { orderNumber: (existingOrder?.orderNumber) ?? "" })}
          </span>
          {!activeOrder && lines.length > 0 && (
            <span className="text-sm font-semibold tabular-nums">
              {fmt.currency(lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0))}
            </span>
          )}
        </button>
      )}

      <ModifierPickerDialog
        item={pickerItem}
        pauseLabel={pickerItem ? pauseLabels.get(pickerItem.id) : undefined}
        open={!!pickerItem}
        onOpenChange={(open) => !open && setPickerItem(null)}
        onConfirm={handleModifierConfirm}
        allowCustom
      />
    </div>
  );
}
