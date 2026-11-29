// Cormier RMS — fiche totals, computed on the server only (CLAUDE.md).
// Same rules as the V15.7 interface: discount on the subtotal, service charge
// on the net, TCA on net + service, then the tip. Voided lines and held rounds
// are not billed. Removing TCA or service is a manual, audited act (D-004).

export const CORMIER_SERVICE_RATE = 0.05;
export const CORMIER_TCA_RATE = 0.1;
/** A balance under half a gourde counts as settled (cash rounding). */
export const CORMIER_SETTLED_EPSILON = 0.5;

export type TotalsLine = { unitPrice: number; q: number; void?: boolean };
export type TotalsRound = { hold: boolean; items: TotalsLine[] };
export type TotalsAdjust = {
  disc?: { type: 'pct' | 'amt'; value: number } | null;
  exemptTca?: boolean;
  exemptSc?: boolean;
  tip?: number;
  paid?: number;
};

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function ficheTotals(
  rounds: TotalsRound[],
  adj: TotalsAdjust | number = {},
) {
  const a: TotalsAdjust = typeof adj === 'number' ? { paid: adj } : adj;
  const lines = rounds.filter((r) => !r.hold).flatMap((r) => r.items);
  const s = round2(
    lines.reduce((x, l) => x + (l.void ? 0 : l.unitPrice * l.q), 0),
  );
  const disc = a.disc
    ? round2(
        Math.min(
          s,
          a.disc.type === 'pct'
            ? (s * Math.min(100, a.disc.value)) / 100
            : a.disc.value,
        ),
      )
    : 0;
  const net = round2(s - disc);
  const sc = a.exemptSc ? 0 : round2(net * CORMIER_SERVICE_RATE);
  const tx = a.exemptTca ? 0 : round2((net + sc) * CORMIER_TCA_RATE);
  const tip = round2(a.tip ?? 0);
  const tot = round2(net + sc + tx + tip);
  const paid = round2(a.paid ?? 0);
  return {
    s,
    comp: 0,
    disc,
    net,
    sc,
    tx,
    tip,
    tot,
    paid,
    due: round2(tot - paid),
  };
}
