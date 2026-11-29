// Cormier RMS — fiche totals, computed on the server only (CLAUDE.md).
// Same rules as the V15.7 interface: service charge on the net, TCA on
// net + service, voided lines count for nothing, held rounds are not billed.

export const CORMIER_SERVICE_RATE = 0.05;
export const CORMIER_TCA_RATE = 0.1;

export type TotalsLine = { unitPrice: number; q: number; void?: boolean };
export type TotalsRound = { hold: boolean; items: TotalsLine[] };

const round2 = (n: number) => Math.round(n * 100) / 100;

export function ficheTotals(rounds: TotalsRound[], paid = 0) {
  const lines = rounds.filter((r) => !r.hold).flatMap((r) => r.items);
  const s = round2(
    lines.reduce((x, l) => x + (l.void ? 0 : l.unitPrice * l.q), 0),
  );
  const net = s;
  const sc = round2(net * CORMIER_SERVICE_RATE);
  const tx = round2((net + sc) * CORMIER_TCA_RATE);
  const tot = round2(net + sc + tx);
  return {
    s,
    comp: 0,
    disc: 0,
    net,
    sc,
    tx,
    tip: 0,
    tot,
    paid,
    due: round2(tot - paid),
  };
}
