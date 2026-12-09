// Security headers for the web app, shared by the Cloudflare Worker and the self-hosted Node server.
//
// CSP notes:
// - scripts: only files from this origin ('self'); no inline scripts, no eval.
// - styles: 'unsafe-inline' is needed for React `style` attributes and the inline SVG charts; it cannot run code.
// - connect-src https: lets a user point the app at their own (https) sync server.
// - frame-ancestors 'none': the app can never be embedded (clickjacking).
const CSP_BASE = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https:",
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'"
];
/** CSP for an https deployment (the public Worker). */
export const CSP = [...CSP_BASE, 'upgrade-insecure-requests'].join('; ');
/** CSP for a self-hosted server that may be reached over plain http on a home network. */
export const CSP_PLAIN_HTTP = CSP_BASE.join('; ');

const COMMON: Record<string, string> = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), browsing-topics=()',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'x-permitted-cross-domain-policies': 'none'
};

/** Headers for the public https site (Cloudflare Worker): adds HSTS. */
export const SITE_SECURITY_HEADERS: Record<string, string> = {
  ...COMMON,
  'content-security-policy': CSP,
  'strict-transport-security': 'max-age=31536000; includeSubDomains'
};

/** Headers for the self-hosted Node server (may run on http://192.168.x.x, so no HSTS / upgrade). */
export const SELF_HOSTED_SITE_HEADERS: Record<string, string> = {
  ...COMMON,
  'content-security-policy': CSP_PLAIN_HTTP
};
