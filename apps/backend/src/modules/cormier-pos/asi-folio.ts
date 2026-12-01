/** One in-house or vacant room read from ASI FrontDesk. Amounts are USD. */
export type AsiStayRow = {
  room: string;
  sort: number;
  statusCode: string | null;
  guest: string | null;
  arrival: string | null;
  departure: string | null;
  checkedOut: boolean;
  occupancy: number;
  occupancyTax: number;
  other: number;
  salesTax: number;
  discount: number;
  paid: number;
};

export type AsiRoom = {
  no: string;
  st: 'occ' | 'dep' | 'free' | 'ooo';
  g: string;
  ar: string;
  dp: string;
  arrival: string;
  departure: string;
  usd: number | null;
  htg: number | null;
};

export type AsiAlert = {
  id: string;
  room: string;
  guest: string;
  usd: number;
  htg: number;
  to: string[];
};

/** Comptable, floor manager (réception du restaurant), caisse, direction. */
export const ASI_ALERT_ROLES = ['compta', 'floor', 'caissier', 'direction'];

/** Nuitées + taxes + autres postes − remise − déjà payé. */
export function folioBalanceUsd(
  row: Pick<
    AsiStayRow,
    'occupancy' | 'occupancyTax' | 'other' | 'salesTax' | 'discount' | 'paid'
  >,
): number {
  const n =
    row.occupancy +
    row.occupancyTax +
    row.other +
    row.salesTax -
    row.discount -
    row.paid;
  return Math.round(n * 100) / 100;
}

export function htgOf(usd: number, rate: number): number {
  return Math.round(usd * rate * 100) / 100;
}

export function shortDate(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}`;
}

export function stayStatus(row: AsiStayRow, today: string): AsiRoom['st'] {
  const code = (row.statusCode ?? '').trim().toUpperCase();
  if (code.startsWith('V/M')) return 'ooo';
  const guest = (row.guest ?? '').trim();
  const inHouse = !!guest && !row.checkedOut;
  if (!inHouse) return code.startsWith('O/') ? 'occ' : 'free';
  if (row.departure && row.departure.slice(0, 10) === today) return 'dep';
  return 'occ';
}

export function mapStay(
  row: AsiStayRow,
  today: string,
  usdRate: number,
): AsiRoom {
  const st = stayStatus(row, today);
  const named = st === 'occ' || st === 'dep';
  const usd = named ? folioBalanceUsd(row) : null;
  return {
    no: row.room.trim(),
    st,
    g: named ? (row.guest ?? '').trim() : '',
    ar: named ? shortDate(row.arrival) : '',
    dp: named ? shortDate(row.departure) : '',
    arrival: named ? (row.arrival ?? '').slice(0, 10) : '',
    departure: named ? (row.departure ?? '').slice(0, 10) : '',
    usd,
    htg: usd == null ? null : htgOf(usd, usdRate),
  };
}

export function departureAlerts(rooms: AsiRoom[]): AsiAlert[] {
  return rooms
    .filter((r) => r.st === 'dep' && (r.usd ?? 0) > 0)
    .map((r) => ({
      id: `${r.no}:${r.departure}`,
      room: r.no,
      guest: r.g,
      usd: r.usd ?? 0,
      htg: r.htg ?? 0,
      to: ASI_ALERT_ROLES,
    }));
}
