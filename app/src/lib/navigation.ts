/** Where to go after login: only paths inside the app, so a link cannot send Toni elsewhere. */
export function safeNext(next: string | string[] | undefined): string {
  const v = Array.isArray(next) ? next[0] : next;
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}
