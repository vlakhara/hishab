/**
 * Google sign-in comes back to the app as shophisaab://auth?code=…
 * The sign-in screen already reads that code, so the link itself just opens Home
 * (without this, the router shows a "screen not found" page).
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try {
    if (/^\/?auth\b/.test(path.replace(/^[a-z]+:\/\/\/?/i, ''))) return '/';
  } catch {
    return '/';
  }
  return path;
}
