import {
  departureAlerts,
  folioBalanceUsd,
  htgOf,
  mapStay,
  type AsiStayRow,
} from './asi-folio';

const stay = (over: Partial<AsiStayRow> = {}): AsiStayRow => ({
  room: '19',
  sort: 1,
  statusCode: 'O/C',
  guest: 'Client',
  arrival: '2026-11-23',
  departure: '2026-12-01',
  checkedOut: false,
  occupancy: 920,
  occupancyTax: 92,
  other: 0,
  salesTax: 0,
  discount: 0,
  paid: 0,
  ...over,
});

describe('folioBalanceUsd', () => {
  it('adds room, taxes and other charges, then subtracts discount and payments', () => {
    expect(
      folioBalanceUsd({
        occupancy: 3272.4,
        occupancyTax: 327.6,
        other: 300.84,
        salesTax: 0,
        discount: 0,
        paid: 3972.67,
      }),
    ).toBe(-71.83);
    expect(
      folioBalanceUsd({
        occupancy: 545.4,
        occupancyTax: 54.6,
        other: 0,
        salesTax: 0,
        discount: 0,
        paid: 0,
      }),
    ).toBe(600);
  });
});

describe('mapStay', () => {
  const rate = 132;

  it('marks a same-day departure and converts the open balance', () => {
    const room = mapStay(stay(), '2026-12-01', rate);
    expect(room.st).toBe('dep');
    expect(room.ar).toBe('23/11');
    expect(room.dp).toBe('01/12');
    expect(room.usd).toBe(1012);
    expect(room.htg).toBe(htgOf(1012, rate));
  });

  it('keeps a later departure as occupied', () => {
    expect(mapStay(stay(), '2026-11-30', rate).st).toBe('occ');
  });

  it('does not alert when the folio is paid or in credit', () => {
    const paid = mapStay(stay({ paid: 1012 }), '2026-12-01', rate);
    const credit = mapStay(
      stay({ paid: 1100, room: '9', departure: '2026-12-01' }),
      '2026-12-01',
      rate,
    );
    expect(departureAlerts([paid, credit])).toEqual([]);
  });

  it('alerts once for an unpaid departure, and treats maintenance as out of service', () => {
    const due = mapStay(stay(), '2026-12-01', rate);
    const maint = mapStay(
      stay({
        room: '2',
        statusCode: 'V/M',
        guest: null,
        departure: null,
        arrival: null,
      }),
      '2026-12-01',
      rate,
    );
    expect(maint.st).toBe('ooo');
    expect(maint.usd).toBeNull();
    expect(departureAlerts([due, maint])).toMatchObject([
      {
        id: '19:2026-12-01',
        room: '19',
        usd: 1012,
        to: ['compta', 'floor', 'caissier', 'direction'],
      },
    ]);
  });
});
