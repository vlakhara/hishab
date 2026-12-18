/** A message for the setup screen after a refused sign-in (survives the screen remounting). */
let notice: string | null = null;

export function setAuthNotice(message: string | null) {
  notice = message;
}

export function takeAuthNotice(): string | null {
  const n = notice;
  notice = null;
  return n;
}
