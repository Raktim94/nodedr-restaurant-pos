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

describe('ficheTotals with adjustments', () => {
  const r = [{ hold: false, items: [{ unitPrice: 1000, q: 4 }] }];
  it('applies a percent discount before service and TCA', () => {
    expect(ficheTotals(r, { disc: { type: 'pct', value: 10 } })).toMatchObject({
      s: 4000,
      disc: 400,
      net: 3600,
      sc: 180,
      tx: 378,
      tot: 4158,
    });
  });
  it('caps an amount discount at the subtotal', () => {
    expect(
      ficheTotals(r, { disc: { type: 'amt', value: 9999 } }),
    ).toMatchObject({ disc: 4000, tot: 0 });
  });
  it('removes only what was exempted, adds the tip after taxes', () => {
    expect(ficheTotals(r, { exemptTca: true, tip: 100 })).toMatchObject({
      sc: 200,
      tx: 0,
      tot: 4300,
    });
    expect(ficheTotals(r, { exemptSc: true })).toMatchObject({
      sc: 0,
      tx: 400,
      tot: 4400,
    });
  });
});
