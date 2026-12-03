import { BadRequestException } from '@nestjs/common';
import { ReportsService } from './reports.service';

type ProdLine = {
  role: string;
  ingredientId: string;
  ingredient: { name: string; unit: string };
  expectedQuantity: number | null;
  quantity: number;
};

type ProdEntry = {
  id: string;
  entryNo: string;
  status: string;
  producedAt: Date;
  branchId: string;
  lines: ProdLine[];
};

function make(productionEntries: ProdEntry[]) {
  const findMany = jest.fn().mockResolvedValue(productionEntries);
  const prisma = { productionEntry: { findMany } } as never;
  const time = {
    tzForBranch: jest.fn().mockResolvedValue('Asia/Kolkata'),
  } as never;
  const accounting = {} as never;
  const svc = new ReportsService(prisma, time, accounting);
  return { svc, findMany, time };
}

const tomatoLine: ProdLine = {
  role: 'INPUT',
  ingredientId: 'ing-1',
  ingredient: { name: 'Tomato', unit: 'KG' },
  expectedQuantity: 10,
  quantity: 12,
};
const onionLine: ProdLine = {
  role: 'INPUT',
  ingredientId: 'ing-2',
  ingredient: { name: 'Onion', unit: 'KG' },
  expectedQuantity: 5,
  quantity: 4.5,
};

const postedInputEntry: ProdEntry = {
  id: 'e1',
  entryNo: 'BATCH-001',
  status: 'POSTED',
  producedAt: new Date('2026-12-01T10:00:00Z'),
  branchId: 'b1',
  lines: [tomatoLine, onionLine],
};

describe('ReportsService production-variance', () => {
  it('computes expected vs actual variance per ingredient', async () => {
    const { svc, findMany } = make([
      postedInputEntry,
      {
        ...postedInputEntry,
        id: 'e2',
        lines: [{ ...tomatoLine, expectedQuantity: 8, quantity: 8 }],
      },
    ]);
    const result = await svc.run(
      'production-variance',
      'b1',
      '2026-12-01',
      '2026-12-02',
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          branchId: 'b1',
          status: 'POSTED',
          producedAt: expect.any(Object) as unknown,
        },
        include: {
          lines: expect.objectContaining({
            where: { role: 'INPUT' },
          }) as unknown,
        },
      }),
    );
    const rows = result.rows as unknown[][];
    const tomato = rows.find((r) => r[0] === 'Tomato');
    expect(tomato).toEqual(['Tomato', 'KG', 18, 20, 2, 11.11, 2]);
    const onion = rows.find((r) => r[0] === 'Onion');
    expect(onion).toEqual(['Onion', 'KG', 5, 4.5, -0.5, -10, 1]);
  });

  it('queries only POSTED entries and INPUT lines', async () => {
    const { svc, findMany } = make([postedInputEntry]);
    await svc.run('production-variance', 'b1', '2026-12-01', '2026-12-02');
    const call = (findMany.mock.calls[0] as unknown[])[0] as {
      where: { status: string; producedAt: unknown };
      include: { lines: { where: { role: string } } };
    };
    expect(call.where.status).toBe('POSTED');
    expect(call.include.lines.where.role).toBe('INPUT');
    const result = await svc.run(
      'production-variance',
      'b1',
      '2026-12-01',
      '2026-12-02',
    );
    const rows = result.rows as unknown[][];
    expect(rows.find((r) => r[0] === 'Sauce')).toBeUndefined();
    const tomato = rows.find((r) => r[0] === 'Tomato');
    expect(tomato).toEqual(['Tomato', 'KG', 10, 12, 2, 20, 1]);
  });

  it('treats a null expectedQuantity as zero', async () => {
    const { svc } = make([
      {
        ...postedInputEntry,
        id: 'e2',
        lines: [{ ...tomatoLine, expectedQuantity: null, quantity: 5 }],
      },
    ]);
    const result = await svc.run(
      'production-variance',
      'b1',
      '2026-12-01',
      '2026-12-02',
    );
    const rows = result.rows as unknown[][];
    expect(rows[0]).toEqual(['Tomato', 'KG', 0, 5, 5, 0, 1]);
  });

  it('sorts by largest absolute variance first', async () => {
    const { svc } = make([
      {
        ...postedInputEntry,
        id: 'e2',
        lines: [
          {
            role: 'INPUT',
            ingredientId: 'a',
            ingredient: { name: 'Small', unit: 'KG' },
            expectedQuantity: 10,
            quantity: 11,
          },
          {
            role: 'INPUT',
            ingredientId: 'b',
            ingredient: { name: 'Big', unit: 'KG' },
            expectedQuantity: 100,
            quantity: 60,
          },
        ],
      },
    ]);
    const result = await svc.run(
      'production-variance',
      'b1',
      '2026-12-01',
      '2026-12-02',
    );
    const rows = result.rows as unknown[][];
    expect(rows[0][0]).toBe('Big');
    expect(rows[1][0]).toBe('Small');
  });

  it('rejects invalid dates', async () => {
    const { svc } = make([]);
    await expect(
      svc.run('production-variance', 'b1', 'not-a-date', '2026-12-02'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.run('production-variance', 'b1', '2026-12-02', '2026-12-01'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
