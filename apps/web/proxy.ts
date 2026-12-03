import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Generate a cryptographically secure random nonce per request. Next.js reads
// the nonce from the REQUEST's Content-Security-Policy header (via headers()
// in the root layout), so it must be written there — not just on the response.
function generateNonce(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Buffer.from(array).toString("base64");
}

// Report-Only rollout: the browser reports violations but does not block, so
// plain-HTTP LAN installs and every app surface keep working while we measure.
// Enforcement can be switched on later once a browser test confirms hydration.
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'nonce-{NONCE}' 'strict-dynamic'",
  // Next.js uses inline styles for hydration; keep them until a nonce-based
  // style strategy is in place.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // Same-origin proxy plus the Socket.IO gateway (ws/wss) and any explicitly
  // configured external API origin. No upgrade-insecure-requests: restaurant
  // POS installs on a plain-HTTP LAN are supported.
  "connect-src 'self' ws: wss:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

export function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = CSP_DIRECTIVES.map((d) => d.replace("{NONCE}", nonce)).join("; ");

  // Pass the nonce to Next.js on the REQUEST so Next.js can inject it into its
  // own scripts automatically (it extracts the nonce from the request's CSP
  // header). We also expose it as x-csp-nonce for any future <script nonce>
  // usage; reading headers() in the root layout makes every page dynamic,
  // which is fine for our standalone server but should be noted.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  requestHeaders.set("x-csp-nonce", nonce);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  // Report-Only on the response: violations are reported, not enforced.
  response.headers.set("Content-Security-Policy-Report-Only", csp);
  return response;
}

export const config = {
  // Apply to all routes except static assets and API routes (the API is a
  // proxy; the backend sets its own security headers).
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$|.*\\.svg$|.*\\.ico$|.*\\.woff2?$).*)",
  ],
};
