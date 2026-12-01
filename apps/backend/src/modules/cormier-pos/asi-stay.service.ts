import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import {
  departureAlerts,
  mapStay,
  type AsiRoom,
  type AsiStayRow,
} from './asi-folio';

const SYNC_MS = 3 * 60 * 1000;

/** Read-only. The hotel clock (GETDATE) decides "today", not the Cormier server. */
const SNAPSHOT_SQL = `
SELECT
  CONVERT(varchar(10), GETDATE(), 23) AS today,
  u.unitName AS room,
  u.orderID AS sort,
  s.statusName AS statusCode,
  NULLIF(LTRIM(RTRIM(ISNULL(i.firstName, '') + ' ' + ISNULL(i.lastName, ''))), '') AS guest,
  CONVERT(varchar(10), i.dateIn, 23) AS arrival,
  CONVERT(varchar(10), i.dateOut, 23) AS departure,
  ISNULL(i.isCheckOut, 0) AS checkedOut,
  ISNULL(i.totalOccupancyCharges, 0) AS occupancy,
  ISNULL(i.totalOccupancyTax, 0) AS occupancyTax,
  ISNULL(i.totalOtherCharges, 0) AS other,
  ISNULL(i.totalSalesTax, 0) AS salesTax,
  ISNULL(i.discountAmount, 0) AS discount,
  ISNULL(i.totalAmountPaid, 0) AS paid
FROM dbo.fDayStatusUnit d
INNER JOIN dbo.cUnit u ON u.unitID = d.unitID
LEFT JOIN dbo.cUnitStatus s ON s.statusID = d.statusID
LEFT JOIN dbo.fCheckInInfo i
  ON i.checkInID = d.checkInID AND ISNULL(d.checkInID, 0) <> 0
WHERE d.todayDate >= DATEADD(day, DATEDIFF(day, 0, GETDATE()), 0)
  AND d.todayDate < DATEADD(day, DATEDIFF(day, 0, GETDATE()) + 1, 0)
  AND ISNULL(u.isDeleted, 0) = 0
`;

type AsiEnv = {
  server: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

type Cache = { today: string; rows: AsiStayRow[]; syncedAt: string };

/** mssql 9 ships no types. The pool is the only surface this reader uses. */
type AsiPool = {
  close(): Promise<void>;
  request(): {
    query(q: string): Promise<{ recordset: Record<string, unknown>[] }>;
  };
};

type AsiSql = {
  default: {
    ConnectionPool: new (config: {
      server: string;
      port: number;
      user: string;
      password: string;
      database: string;
      connectionTimeout: number;
      requestTimeout: number;
      options: {
        encrypt: boolean;
        trustServerCertificate: boolean;
        enableArithAbort: boolean;
      };
    }) => { connect(): Promise<AsiPool> };
  };
};

/**
 * One background reader for ASI FrontDesk. Cashiers never open SQL Server:
 * they read this cache through the Cormier API. Nothing is written to ASI.
 */
@Injectable()
export class AsiStayService implements OnModuleInit {
  private readonly log = new Logger(AsiStayService.name);
  private pool: AsiPool | null = null;
  private refreshing: Promise<void> | null = null;
  private cache: Cache | null = null;
  private lastError: string | null = null;

  async onModuleInit() {
    if (this.env()) await this.refresh();
  }

  @Interval(SYNC_MS)
  async tick() {
    if (this.env()) await this.refresh();
  }

  configured(): boolean {
    return !!this.env();
  }

  refresh(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = this.read().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  view(usdRate: number): {
    configured: boolean;
    syncedAt: string | null;
    error: string | null;
    currency: 'USD';
    rate: number;
    rooms: AsiRoom[];
    alerts: ReturnType<typeof departureAlerts>;
  } {
    const rooms = (this.cache?.rows ?? []).map((row) =>
      mapStay(row, this.cache?.today ?? '', usdRate),
    );
    return {
      configured: this.configured(),
      syncedAt: this.cache?.syncedAt ?? null,
      error: this.lastError,
      currency: 'USD',
      rate: usdRate,
      rooms,
      alerts: departureAlerts(rooms),
    };
  }

  private env(): AsiEnv | null {
    const server = process.env.ASI_HOST?.trim();
    const user = process.env.ASI_USER?.trim();
    const password = process.env.ASI_PASSWORD ?? '';
    if (!server || !user || !password) return null;
    const port = Number(process.env.ASI_PORT || 50827);
    return {
      server,
      port: Number.isFinite(port) && port > 0 ? port : 50827,
      user,
      password,
      database: process.env.ASI_DATABASE?.trim() || 'ASIFD600',
    };
  }

  private async read() {
    const cfg = this.env();
    if (!cfg) return;
    try {
      const sql = (await import('mssql')) as AsiSql;
      if (!this.pool) {
        this.pool = await new sql.default.ConnectionPool({
          server: cfg.server,
          port: cfg.port,
          user: cfg.user,
          password: cfg.password,
          database: cfg.database,
          connectionTimeout: 8000,
          requestTimeout: 20000,
          options: {
            encrypt: false,
            trustServerCertificate: true,
            enableArithAbort: true,
          },
        }).connect();
      }
      const pool = this.pool;
      if (!pool) throw new Error('Connexion ASI absente');
      const result = await pool.request().query(SNAPSHOT_SQL);
      const rows = dedupe(result.recordset.map(toRow));
      const today = str(result.recordset[0]?.today) ?? '';
      this.cache = { today, rows, syncedAt: new Date().toISOString() };
      this.lastError = null;
      this.log.log(`ASI read ${rows.length} rooms`);
    } catch (e) {
      this.lastError =
        e instanceof Error ? e.message : 'Lecture ASI impossible';
      this.log.warn(`ASI read failed: ${this.lastError}`);
      if (this.pool) {
        await this.pool.close().catch(() => undefined);
        this.pool = null;
      }
    }
  }
}

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function str(v: unknown): string | null {
  if (typeof v === 'string') return v.trim() || null;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString();
  }
  return null;
}

function dedupe(rows: AsiStayRow[]): AsiStayRow[] {
  const byRoom = new Map<string, AsiStayRow>();
  for (const row of rows) {
    const prev = byRoom.get(row.room);
    if (!prev || (!prev.guest && row.guest)) byRoom.set(row.room, row);
  }
  return [...byRoom.values()].sort(
    (a, b) => a.sort - b.sort || a.room.localeCompare(b.room),
  );
}

function toRow(raw: Record<string, unknown>): AsiStayRow {
  return {
    room: str(raw.room) ?? '',
    sort: num(raw.sort),
    statusCode: str(raw.statusCode),
    guest: str(raw.guest),
    arrival: str(raw.arrival),
    departure: str(raw.departure),
    checkedOut: raw.checkedOut === true || raw.checkedOut === 1,
    occupancy: num(raw.occupancy),
    occupancyTax: num(raw.occupancyTax),
    other: num(raw.other),
    salesTax: num(raw.salesTax),
    discount: num(raw.discount),
    paid: num(raw.paid),
  };
}
