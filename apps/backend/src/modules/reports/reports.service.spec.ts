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

/* eslint-disable @typescript-eslint/no-unsafe-assignment -- hand-built Prisma/jest mocks */
function makeSalesReports(o: {
  orderItems?: unknown[];
  usage?: { ingredientId: string; _sum: { quantity: number } }[];
  ingredients?: unknown[];
  recipes?: unknown[];
}) {
  const prisma = {
    orderItem: { findMany: jest.fn().mockResolvedValue(o.orderItems ?? []) },
    stockMovement: { groupBy: jest.fn().mockResolvedValue(o.usage ?? []) },
    ingredient: { findMany: jest.fn().mockResolvedValue(o.ingredients ?? []) },
    productRecipe: { findMany: jest.fn().mockResolvedValue(o.recipes ?? []) },
  };
  const time = { tzForBranch: jest.fn().mockResolvedValue('Asia/Kolkata') };
  const svc = new ReportsService(prisma as never, time as never, {} as never);
  return { svc, prisma };
}

describe('ReportsService sales-variance', () => {
  const orderItem = {
    id: 'oi-1',
    quantity: 2,
    portionRatio: 1,
    recipeVersion: 1,
    menuItem: { stockIngredientId: 'stock-1' },
  };
  // 10 KG of sauce takes 0.5 KG tomato + 0.2 KG onion per `baseOutputQty`.
  const recipe = {
    id: 'rp-1',
    branchId: 'b1',
    outputIngredientId: 'stock-1',
    version: 1,
    isActive: true,
    name: 'Tomato Sauce',
    baseOutputQty: 0.5,
    lines: [
      { ingredientId: 'ing-tomato', quantity: 0.5 },
      { ingredientId: 'ing-onion', quantity: 0.2 },
    ],
  } as any;
  const ingredients = [
    { id: 'ing-tomato', name: 'Tomato', unit: 'KG' },
    { id: 'ing-onion', name: 'Onion', unit: 'KG' },
  ];
  const run = (svc: ReportsService) =>
    svc.run('sales-variance', 'b1', '2026-12-01', '2026-12-02');

  it('computes theoretical vs actual variance per ingredient', async () => {
    const { svc } = makeSalesReports({
      orderItems: [orderItem],
      usage: [
        { ingredientId: 'ing-tomato', _sum: { quantity: -3 } },
        { ingredientId: 'ing-onion', _sum: { quantity: -0.6 } },
      ],
      recipes: [recipe],
      ingredients,
    });
    const rows = (await run(svc)).rows as unknown[][];
    // 2 sold x 0.5 / baseOutputQty 0.5 = 2 KG tomato expected, 3 used.
    expect(rows.find((r) => r[0] === 'Tomato')).toEqual([
      'Tomato',
      'KG',
      2,
      3,
      1,
      50,
      1,
    ]);
    expect(rows.find((r) => r[0] === 'Onion')).toEqual([
      'Onion',
      'KG',
      0.8,
      0.6,
      -0.2,
      -25,
      1,
    ]);
  });

  it('only counts production use, aggregated in the database', async () => {
    const { svc, prisma } = makeSalesReports({ ingredients });
    await run(svc);
    expect(prisma.stockMovement.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ type: 'PRODUCTION_USE' }),
      }),
    );
  });

  it('skips lines sold under a different recipe version', async () => {
    const { svc } = makeSalesReports({
      orderItems: [{ ...orderItem, recipeVersion: 2 }],
      recipes: [recipe],
      ingredients,
    });
    expect(((await run(svc)).rows as unknown[][]).length).toBe(0);
  });

  it('has no cross-unit grand total row', async () => {
    const { svc } = makeSalesReports({
      orderItems: [orderItem],
      recipes: [recipe],
      ingredients,
    });
    expect((await run(svc)).totals).toBeUndefined();
  });

  it('rejects invalid dates', async () => {
    const { svc } = makeSalesReports({});
    await expect(
      svc.run('sales-variance', 'b1', 'not-a-date', '2026-12-02'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.run('sales-variance', 'b1', '2026-12-02', '2026-12-01'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
