import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Generate a cryptographically secure random nonce
function generateNonce(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Buffer.from(array).toString("base64");
}

// CSP directives that work with Next.js hydration
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'nonce-{NONCE}' 'strict-dynamic'",
  "style-src 'self' 'unsafe-inline'", // Next.js uses inline styles for hydration
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "upgrade-insecure-requests",
];

export function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const csp = CSP_DIRECTIVES.map((d) => d.replace("{NONCE}", nonce)).join("; ");

  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Content-Security-Policy", csp); // Legacy header for older browsers

  // Make nonce available to components via response header
  response.headers.set("x-csp-nonce", nonce);

  return response;
}

export const config = {
  // Apply to all routes except static assets and API routes
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder files
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$|.*\\.jpg$|.*\\.svg$|.*\\.ico$|.*\\.woff2?$).*)",
  ],
};