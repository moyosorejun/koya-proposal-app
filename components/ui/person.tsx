import { cn } from "@/lib/cn";

/** "Jordan Ellis" becomes "JE". Falls back to "?" for an empty name. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** A small round initials badge. Approvers are lilac, salespeople teal, so roles read at a glance (with the role in text too). */
export function Initials({ name, role, size = "md", className }: { name: string; role?: "salesperson" | "approver" | "admin" | null; size?: "sm" | "md"; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full border font-bold",
        size === "sm" ? "size-6 text-[10px]" : "size-7 text-[11px]",
        role === "approver" ? "border-[#E0DAF2] bg-v-lilac text-v-lilac-ink" : role === "salesperson" ? "border-[#D3E5E7] bg-[#EAF3F4] text-primary" : "border-line-strong bg-hover text-soft",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Name with the role right beside it (D41: every name shows its role). */
export function Person({ name, roleLabel, role }: { name: string; roleLabel?: string | null; role?: "salesperson" | "approver" | "admin" | null }) {
  return (
    <span className="flex items-center gap-2.5 leading-tight whitespace-nowrap">
      <Initials name={name} role={role} size="sm" />
      <span>
        <span className="block text-ink">{name}</span>
        {roleLabel && <span className="block text-[12px] text-faint">{roleLabel}</span>}
      </span>
    </span>
  );
}

const TILE_TONES = ["bg-v-blue text-v-blue-ink", "bg-v-sun text-v-sun-ink", "bg-v-mint text-v-mint-ink", "bg-v-lilac text-v-lilac-ink"] as const;

/** The same company always gets the same tile colour. */
export function tileToneIndex(company: string): number {
  let h = 0;
  for (const ch of company.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % TILE_TONES.length;
}

/** The client's initials in a soft tinted square. */
export function ClientTile({ company, className }: { company: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-stat text-[12.5px] font-bold", TILE_TONES[tileToneIndex(company)], className)}>
      {initialsOf(company)}
    </span>
  );
}
