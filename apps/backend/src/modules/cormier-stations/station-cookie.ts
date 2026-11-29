import type { Request, Response } from 'express';

// The station secret lives only in this HttpOnly cookie on the enrolled browser.
export const STATION_COOKIE = 'cormier_station';
const FIVE_YEARS_MS = 5 * 365 * 24 * 60 * 60 * 1000;

export function setStationCookie(res: Response, token: string) {
  res.cookie(STATION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE === 'true',
    maxAge: FIVE_YEARS_MS,
    path: '/',
  });
}

export function stationToken(req: Request): string | undefined {
  const v = (req.cookies as Record<string, unknown> | undefined)?.[
    STATION_COOKIE
  ];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}
