import "server-only";

/**
 * The Turnstile site key (public, shown in the page), read when the page is served so it can be
 * set like any other setting, with no rebuild. Null when Turnstile isn't fully set up.
 */
export function turnstileSiteKey() {
  return turnstileEnabled() ? process.env.TURNSTILE_SITE_KEY! : null;
}

/**
 * Turnstile is on only when both keys are set: a page with no widget can't send a token, so
 * checking for one would refuse every submission.
 */
function turnstileEnabled() {
  const enabled = Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
  if (!enabled && (process.env.TURNSTILE_SITE_KEY || process.env.TURNSTILE_SECRET_KEY)) {
    console.warn("Turnstile is off: set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY.");
  }
  return enabled;
}

/** Verifies a Cloudflare Turnstile token. Passes when Turnstile isn't set up (development). */
export async function verifyTurnstile(token: string | null, ip?: string | null) {
  if (!turnstileEnabled()) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
  if (ip) body.set("remoteip", ip);
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  const data = (await res.json()) as { success?: boolean };
  return Boolean(data.success);
}
