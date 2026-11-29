import { ficheTotals } from './cormier-pos.totals';

describe('ficheTotals', () => {
  it('applies 5 % service then 10 % TCA on net + service', () => {
    const t = ficheTotals([
      { hold: false, items: [{ unitPrice: 1000, q: 2 }] },
    ]);
    expect(t).toMatchObject({
      s: 2000,
      sc: 100,
      tx: 210,
      tot: 2310,
      due: 2310,
    });
  });
  it('ignores held rounds and voided lines', () => {
    const t = ficheTotals([
      { hold: true, items: [{ unitPrice: 500, q: 1 }] },
      {
        hold: false,
        items: [
          { unitPrice: 300, q: 1, void: true },
          { unitPrice: 100, q: 3 },
        ],
      },
    ]);
    expect(t.s).toBe(300);
    expect(t.tot).toBe(346.5);
  });
  it('subtracts what was paid', () => {
    expect(
      ficheTotals([{ hold: false, items: [{ unitPrice: 1000, q: 1 }] }], 155)
        .due,
    ).toBe(1000);
  });
});
