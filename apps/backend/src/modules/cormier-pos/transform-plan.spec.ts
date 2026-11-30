import { buildTransformPlan, type TrRecipe } from './transform-plan';

// Poisson entier → filets 55 % (clé 85 %) + parures 25 % (clé 15 %), tolérance ± 3 pts.
const fish: TrRecipe = {
  sourceUnit: 'KG',
  tolerance: 3,
  outputs: [
    { id: 'filet', unit: 'KG', yield: 0.55, weight: 0.85 },
    { id: 'parures', unit: 'KG', yield: 0.25, weight: 0.15 },
  ],
};
// Citron vert (u) → jus (L) : 0,03 L par citron, unités différentes.
const lime: TrRecipe = {
  sourceUnit: 'PIECE',
  tolerance: 3,
  outputs: [{ id: 'jus', unit: 'L', yield: 0.03, weight: 1 }],
};

describe('buildTransformPlan (D-025)', () => {
  it('splits the raw cost by cost key, exact total, loss absorbed', () => {
    const p = buildTransformPlan(fish, 10, [5.5, 2.4], 20, 520);
    if ('error' in p) throw new Error(p.error);
    expect(p.total).toBe(5200);
    expect(p.outputs.map((o) => o.value)).toEqual([4420, 780]);
    expect(p.outputs[0].unitCost).toBeCloseTo(803.64, 2);
    expect(p.real).toBeCloseTo(0.79);
    expect(p.standard).toBeCloseTo(0.8);
    expect(p.gap).toBeCloseTo(-1);
    expect(p.outOfTolerance).toBe(false);
    expect(p.loss).toBe(2.1);
  });

  it('flags a yield out of tolerance', () => {
    const p = buildTransformPlan(fish, 10, [4.5, 2], 20, 520);
    if ('error' in p) throw new Error(p.error);
    expect(p.gap).toBeCloseTo(-15);
    expect(p.outOfTolerance).toBe(true);
  });

  it('refuses impossible entries', () => {
    expect(buildTransformPlan(fish, 30, [10, 5], 20, 520)).toEqual({
      error: 'STOCK_SHORT',
    });
    expect(buildTransformPlan(fish, 10, [8, 3], 20, 520)).toEqual({
      error: 'OUTPUT_EXCEEDS_INPUT',
    });
    expect(buildTransformPlan(fish, 10, [0, 0], 20, 520)).toEqual({
      error: 'NOTHING_USABLE',
    });
    expect(buildTransformPlan(fish, 10, [5], 20, 520)).toEqual({
      error: 'INVALID_AMOUNTS',
    });
  });

  it('different units: relative gap, no physical loss', () => {
    const p = buildTransformPlan(lime, 100, [2.7], 200, 10);
    if ('error' in p) throw new Error(p.error);
    expect(p.gapUnit).toBe('%');
    expect(p.gap).toBeCloseTo(-10);
    expect(p.loss).toBeNull();
    expect(p.outputs[0].value).toBe(1000);
  });
});
