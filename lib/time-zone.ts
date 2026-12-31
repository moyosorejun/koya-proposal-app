// Dates and greetings are shown in the viewer's own time zone. The browser reports it once
// (components/shell/time-zone-sync.tsx) in a plain cookie; the server reads it to format times.
// No cookie yet, or a value Intl does not know: London, where Koya Talent is based.

export const TZ_COOKIE = "koya_tz";
export const DEFAULT_TIME_ZONE = "Europe/London";

/** The given IANA zone if Intl accepts it, otherwise London. Never throws. */
export function safeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 64 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}
