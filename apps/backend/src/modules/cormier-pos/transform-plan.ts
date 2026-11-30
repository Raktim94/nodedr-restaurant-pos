// Cormier RMS étape 4e (D-025) — yield and cost split of a transformation,
// same rules as the V15.7 interface (buildTrPlan). Pure and unit-tested.
//
// Yield is measured on the outputs in the unit of the raw item (kg of fillets
// per kg of whole fish). Gap: in points when such outputs exist, otherwise in
// % relative to the standard. The raw cost is split over the outputs by their
// cost key; rounding goes to the last output so the total is exact.

export interface TrOutputDef {
  id: string;
  unit: string;
  yield: number; // standard quantity per unit of raw
  weight: number; // cost key
  name?: string;
}
export interface TrRecipe {
  sourceUnit: string;
  outputs: TrOutputDef[];
  tolerance: number;
}
export interface TrPlanOutput {
  id: string;
  q: number;
  standard: number;
  weight: number;
  share: number;
  value: number;
  unitCost: number;
}
export type TrPlan =
  | { error: string }
  | {
      outputs: TrPlanOutput[];
      total: number;
      real: number;
      standard: number;
      gap: number;
      gapUnit: 'pts' | '%';
      outOfTolerance: boolean;
      loss: number | null;
    };

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const q6 = (n: number) => Math.round(n * 1e6) / 1e6;

export const sameUnit = (r: TrRecipe) =>
  r.outputs.filter((o) => o.unit === r.sourceUnit);
export const homogeneous = (r: TrRecipe) =>
  sameUnit(r).length === r.outputs.length;
export const standardYield = (r: TrRecipe) => {
  const l = sameUnit(r);
  return l.length ? l.reduce((a, o) => a + o.yield, 0) : r.outputs[0].yield;
};
export const realYield = (r: TrRecipe, q: number, am: number[]) => {
  if (!q) return 0;
  const idx = r.outputs
    .map((o, k) => (o.unit === r.sourceUnit ? k : -1))
    .filter((k) => k >= 0);
  return (
    (idx.length ? idx.reduce((a, k) => a + (am[k] || 0), 0) : am[0] || 0) / q
  );
};
export const yieldGap = (r: TrRecipe, real: number) =>
  sameUnit(r).length
    ? (real - standardYield(r)) * 100
    : (real / standardYield(r) - 1) * 100;

export function buildTransformPlan(
  r: TrRecipe,
  q: number,
  am: number[],
  available: number,
  sourceCost: number,
): TrPlan {
  const error = (e: string) => ({ error: e });
  if (!Number.isFinite(q) || q <= 0) return error('INVALID_QUANTITY');
  if (!Number.isFinite(available) || q > available + 1e-8)
    return error('STOCK_SHORT');
  if (
    am.length !== r.outputs.length ||
    am.some((v) => !Number.isFinite(v) || v < 0)
  )
    return error('INVALID_AMOUNTS');
  const sum = am.reduce((a, v) => a + v, 0);
  if (sum <= 0) return error('NOTHING_USABLE');
  if (homogeneous(r) && sum > q + 1e-8) return error('OUTPUT_EXCEEDS_INPUT');
  const active = r.outputs
    .map((o, i) => ({
      id: o.id,
      q: am[i],
      weight: o.weight,
      standard: q * o.yield,
    }))
    .filter((o) => o.q > 0);
  const weight = active.reduce((a, o) => a + o.weight, 0);
  if (weight <= 0) return error('NO_COST_KEY');
  const total = money(q * sourceCost);
  let remaining = total;
  const outputs = active.map((o, i) => {
    const value =
      i === active.length - 1
        ? remaining
        : Math.min(remaining, money((total * o.weight) / weight));
    remaining = money(remaining - value);
    return { ...o, share: o.weight / weight, value, unitCost: value / o.q };
  });
  const real = realYield(r, q, am);
  const standard = standardYield(r);
  const gap = yieldGap(r, real);
  return {
    outputs,
    total,
    real,
    standard,
    gap,
    gapUnit: sameUnit(r).length ? 'pts' : '%',
    outOfTolerance: Math.abs(gap) > r.tolerance,
    loss: homogeneous(r) ? q6(Math.max(0, q - sum)) : null,
  };
}
