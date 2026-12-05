import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  assertCanViewReport,
  canViewReport,
  ReportsService,
} from './reports.service';

// PostgreSQL aggregation/filtering is exercised in reports-production-variance.e2e-spec.ts.
// These fixtures represent its Decimal sums and non-null counts, not a second aggregation algorithm.
const group = (
  id: string,
  expected: string | null,
  actual: string,
  vouchers = 1,
  recorded = vouchers,
) => ({
  ingredientId: id,
  _sum: {
    expectedQuantity: expected === null ? null : new Prisma.Decimal(expected),
    quantity: new Prisma.Decimal(actual),
  },
  _count: { _all: vouchers, expectedQuantity: recorded },
});
const ingredients = [
  { id: 'tomato', name: 'Tomato', unit: 'KG' },
  { id: 'milk', name: 'Milk', unit: 'L' },
];
function make(groups: ReturnType<typeof group>[]) {
  const prisma = {
    productionLine: { groupBy: jest.fn().mockResolvedValue(groups) },
    ingredient: { findMany: jest.fn().mockResolvedValue(ingredients) },
  };
  const svc = new ReportsService(
    prisma as never,
    { tzForBranch: () => Promise.resolve('Asia/Kolkata') } as never,
    {} as never,
  );
  const run = () =>
    svc.run('production-variance', 'b1', '2026-12-01', '2026-12-02');
  return { svc, run };
}

describe('ReportsService production-variance', () => {
  it('computes complete variance and sorts known differences by magnitude', async () => {
    const { run } = make([
      group('milk', '5', '4.5'),
      group('tomato', '18', '20', 2),
    ]);
    expect((await run()).rows).toEqual([
      ['Tomato', 'KG', 18, 20, 2, 11.11, 2, 0],
      ['Milk', 'L', 5, 4.5, -0.5, -10, 1, 0],
    ]);
  });

  it('keeps an unrecorded expectation unknown instead of reporting excess usage', async () => {
    const { run } = make([group('tomato', null, '5', 1, 0)]);
    expect((await run()).rows[0]).toEqual([
      'Tomato',
      'KG',
      null,
      5,
      null,
      null,
      1,
      1,
    ]);
  });

  it('does not compare a partial expected total against all actual consumption', async () => {
    const { run } = make([group('tomato', '10', '15', 2, 1)]);
    expect((await run()).rows[0]).toEqual([
      'Tomato',
      'KG',
      null,
      15,
      null,
      null,
      2,
      1,
    ]);
  });

  it('keeps a recorded zero distinct from unknown, with no defined percentage', async () => {
    const { run } = make([group('tomato', '0', '5')]);
    expect((await run()).rows[0]).toEqual([
      'Tomato',
      'KG',
      0,
      5,
      5,
      null,
      1,
      0,
    ]);
  });

  it('preserves three decimal places for quantities instead of rounding stock to money precision', async () => {
    const { run } = make([group('tomato', '0.003', '0.004')]);
    expect((await run()).rows[0]).toEqual([
      'Tomato',
      'KG',
      0.003,
      0.004,
      0.001,
      33.33,
      1,
      0,
    ]);
  });

  it('keeps an unknown variance separate from zero and after comparable rows', async () => {
    const { run } = make([
      group('milk', null, '50', 1, 0),
      group('tomato', '5', '5'),
    ]);
    const { rows } = await run();
    expect(rows.map((r) => [r[0], r[4]])).toEqual([
      ['Tomato', 0],
      ['Milk', null],
    ]);
  });

  it('does not publish a grand total across unlike stock units', async () => {
    const { run } = make([group('tomato', '2', '2'), group('milk', '3', '3')]);
    expect((await run()).totals).toBeUndefined();
  });

  it('returns an empty report without an invented zero total', async () => {
    const { run } = make([]);
    expect(await run()).toMatchObject({ rows: [] });
    expect((await run()).totals).toBeUndefined();
  });

  it('requires manufacturing report access without adding a sales permission requirement', () => {
    expect(canViewReport(['reports.access'], 'production-variance')).toBe(
      false,
    );
    expect(() =>
      assertCanViewReport(['reports.access'], 'production-variance'),
    ).toThrow(ForbiddenException);
    expect(
      canViewReport(
        ['reports.access', 'production.report'],
        'production-variance',
      ),
    ).toBe(true);
    expect(
      canViewReport(
        ['reports.access', 'inventory.manage'],
        'production-variance',
      ),
    ).toBe(true);
    const { svc } = make([]);
    expect(
      svc
        .catalog(['reports.access'])
        .some((r) => r.key === 'production-variance'),
    ).toBe(false);
    expect(
      svc
        .catalog(['reports.access', 'production.report'])
        .some((r) => r.key === 'production-variance'),
    ).toBe(true);
  });

  it('rejects invalid dates and reversed ranges', async () => {
    const { svc } = make([]);
    await expect(
      svc.run('production-variance', 'b1', 'not-a-date', '2026-12-02'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.run('production-variance', 'b1', '2026-12-02', '2026-12-01'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

// --- sales-variance -------------------------------------------------------
// Theoretical usage comes from paid lines snapshotted with a recipeVersion;
// only lines whose snapped version matches the active recipe are counted.

function makeSales(
  orderItems: unknown[],
  recipes: unknown[],
  movements: unknown[] = [],
) {
  const stockIngredients = [
    { id: 'ing-tomato', name: 'Tomato', unit: 'KG' },
    { id: 'ing-onion', name: 'Onion', unit: 'KG' },
  ];
  const prisma = {
    orderItem: { findMany: jest.fn().mockResolvedValue(orderItems) },
    productRecipe: { findMany: jest.fn().mockResolvedValue(recipes) },
    stockMovement: { findMany: jest.fn().mockResolvedValue(movements) },
    ingredient: { findMany: jest.fn().mockResolvedValue(stockIngredients) },
  };
  const svc = new ReportsService(
    prisma as never,
    { tzForBranch: () => Promise.resolve('Asia/Kolkata') } as never,
    {} as never,
  );
  const run = () => svc.run('sales-variance', 'b1', '2026-12-01', '2026-12-02');
  return { svc, run, prisma };
}

const salesRecipe = {
  id: 'rp-1',
  branchId: 'b1',
  outputIngredientId: 'stock-1',
  version: 1,
  isActive: true,
  name: 'Tomato Sauce',
  baseOutputQty: new Prisma.Decimal(10),
  lines: [
    {
      ingredientId: 'ing-tomato',
      ingredient: { id: 'ing-tomato', name: 'Tomato', unit: 'KG' },
      quantity: new Prisma.Decimal(0.5),
    },
    {
      ingredientId: 'ing-onion',
      ingredient: { id: 'ing-onion', name: 'Onion', unit: 'KG' },
      quantity: new Prisma.Decimal(0.2),
    },
  ],
};

const salesOrderItem = {
  id: 'oi-1',
  quantity: 2,
  portionRatio: new Prisma.Decimal(1),
  recipeVersion: 1,
  menuItem: { stockIngredientId: 'stock-1' },
};

describe('ReportsService sales-variance', () => {
  it('computes theoretical vs actual variance per ingredient', async () => {
    const { run } = makeSales(
      [salesOrderItem],
      [salesRecipe],
      [
        {
          ingredientId: 'ing-tomato',
          quantity: new Prisma.Decimal(1.5),
          type: 'PRODUCTION_USE',
        },
        {
          ingredientId: 'ing-onion',
          quantity: new Prisma.Decimal(0.3),
          type: 'PRODUCTION_USE',
        },
      ],
    );
    expect((await run()).rows).toEqual([
      ['Tomato', 'KG', 1, 1.5, 0.5, 50, 1],
      ['Onion', 'KG', 0.4, 0.3, -0.1, -25, 1],
    ]);
  });

  it('only counts lines whose snapped recipe version is still active', async () => {
    const { run } = makeSales(
      [{ ...salesOrderItem, recipeVersion: 2 }],
      [salesRecipe],
    );
    expect((await run()).rows).toEqual([]);
  });

  it('ignores non-consumption stock movements', async () => {
    const { run } = makeSales(
      [],
      [],
      [
        {
          ingredientId: 'ing-tomato',
          quantity: new Prisma.Decimal(100),
          type: 'RECEIPT',
        },
        {
          ingredientId: 'ing-tomato',
          quantity: new Prisma.Decimal(100),
          type: 'ADJUSTMENT',
        },
      ],
    );
    expect((await run()).rows).toEqual([]);
  });

  it('is a sales report: needs dashboard.sales.view, not just reports.access', () => {
    expect(canViewReport(['reports.access'], 'sales-variance')).toBe(false);
    expect(
      canViewReport(
        ['reports.access', 'dashboard.sales.view'],
        'sales-variance',
      ),
    ).toBe(true);
  });
});
