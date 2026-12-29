// Where to go after sign-in. Only paths on this site are allowed, so a link like
// /login?next=https://evil.example cannot bounce a user to another website.
export const DEFAULT_AFTER_LOGIN = "/proposals";

export function safeNextPath(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_AFTER_LOGIN;
  const next = value.trim();
  if (!next.startsWith("/")) return DEFAULT_AFTER_LOGIN;
  // "//host" and "/\host" are treated by browsers as links to another site.
  if (next.startsWith("//") || next.startsWith("/\\")) return DEFAULT_AFTER_LOGIN;
  // Control characters (tabs, new lines) can be stripped by browsers and change the meaning.
  if (/[\u0000-\u001f\u007f]/.test(next)) return DEFAULT_AFTER_LOGIN;
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/login/")) return DEFAULT_AFTER_LOGIN;
  return next;
}
