// D27: a nav link appears only once its page exists (08: no dead buttons).
// Each later phase switches its link on here.
export type NavIcon = "proposals" | "approvals" | "terms" | "health" | "people" | "overview";
export type NavItem = {
  href: string;
  label: string;
  icon: NavIcon;
  /** Small count after the label (Approvals waiting on this approver). */
  count?: number;
  /** Workspace links sit under a small heading. */
  group?: "main" | "workspace";
};

const NAV: Array<NavItem & { ready: boolean; adminOnly?: boolean; teamOnly?: boolean }> = [
  // D62: an admin runs the site, not the deals, so the proposal links are for salespeople and approvers only.
  { href: "/admin", label: "Overview", icon: "overview", ready: true, adminOnly: true, group: "main" },
  { href: "/proposals", label: "Proposals", icon: "proposals", ready: true, teamOnly: true, group: "main" },
  // Approvals is the dashboard filtered to "Awaiting approval": a real link, not a second page to maintain.
  { href: "/proposals?tab=awaiting", label: "Approvals", icon: "approvals", ready: true, teamOnly: true, group: "main" },
  { href: "/terms", label: "Standard terms", icon: "terms", ready: true, group: "workspace" }, // Phase 3 (D42): everyone reads, admins edit
  { href: "/admin/people", label: "People", icon: "people", ready: true, adminOnly: true, group: "workspace" }, // D62: admin adds people and sets roles
  { href: "/admin/health", label: "Health", icon: "health", ready: true, adminOnly: true, group: "workspace" }, // Phase 4a
];

export function navItemsFor(user: { isAdmin: boolean; role?: string } | null, counts: { approvals?: number } = {}): NavItem[] {
  return NAV.filter((item) => item.ready && (!item.adminOnly || user?.isAdmin) && (!item.teamOnly || user?.role !== "admin")).map(({ href, label, icon, group }) => ({
    href,
    label,
    icon,
    group,
    count: href.includes("tab=awaiting") && counts.approvals ? counts.approvals : undefined,
  }));
}

/**
 * Which link is the current page. "/proposals?tab=awaiting" is Approvals; any other
 * proposals page (the list, a proposal, a new one) is Proposals.
 */
export function activeHref(items: NavItem[], pathname: string | null, tab: string | null): string | null {
  if (pathname === null) return null;
  if (pathname === "/proposals" && tab === "awaiting" && items.some((i) => i.href === "/proposals?tab=awaiting")) return "/proposals?tab=awaiting";
  // Links with a query (Approvals) only match through the exact case above, so two links are never highlighted at once.
  const match = items
    .map((i) => i.href)
    .filter((href) => !href.includes("?") && (pathname === href || pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.length - a.length)[0];
  return match ?? null;
}
