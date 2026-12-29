import type { NavItem } from "./nav-links";

// D27: a nav link appears only once its page exists (08: no dead buttons).
// Each later phase switches its link on here.
const NAV: Array<NavItem & { ready: boolean; adminOnly?: boolean }> = [
  { href: "/proposals", label: "Proposals", ready: true },
  { href: "/proposals/new", label: "New proposal", ready: false }, // Phase 2
  { href: "/admin/health", label: "Health", ready: false, adminOnly: true }, // Phase 4
];

export function navItemsFor(user: { isAdmin: boolean } | null): NavItem[] {
  return NAV.filter((item) => item.ready && (!item.adminOnly || user?.isAdmin)).map(({ href, label }) => ({ href, label }));
}
