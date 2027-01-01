"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ActivityIcon, BookIcon, LayoutListIcon, StampIcon, UsersIcon, GaugeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { activeHref, type NavIcon, type NavItem } from "./nav-items";

export type { NavItem };

const ICONS: Record<NavIcon, React.ReactNode> = {
  proposals: <LayoutListIcon />,
  approvals: <StampIcon />,
  terms: <BookIcon />,
  health: <ActivityIcon />,
  people: <UsersIcon />,
  overview: <GaugeIcon />,
};

/** Sidebar navigation. The current page gets the soft teal highlight. */
export function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  return <NavList items={items} active={activeHref(items, pathname, tab)} onNavigate={onNavigate} />;
}

/** The same links without reading the URL, for the shell's loading fallback: on dynamic routes
 *  the path is only known at request time, so the fallback cannot use usePathname(). */
export function NavLinksStatic({ items }: { items: NavItem[] }) {
  return <NavList items={items} active={null} />;
}

function NavList({ items, active, onNavigate }: { items: NavItem[]; active: string | null; onNavigate?: () => void }) {
  const main = items.filter((i) => i.group !== "workspace");
  const workspace = items.filter((i) => i.group === "workspace");
  const link = (item: NavItem) => {
    const isActive = item.href === active;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={isActive ? "page" : undefined}
          title={item.label}
          className={cn(
            "nav-center flex items-center gap-2.5 rounded-[6px] px-2.5 py-[7px] text-[14.5px] transition-colors",
            isActive ? "bg-tint font-semibold text-primary" : "font-medium text-soft hover:bg-hover hover:text-ink",
          )}
        >
          {ICONS[item.icon]}
          <span className="nav-text">{item.label}</span>
          {item.count ? (
            <span className="nav-text tabular ml-auto text-[12px] font-bold text-sun-ink" aria-label={`${item.count} waiting`}>
              {item.count}
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  return (
    <nav aria-label="Main" className="flex flex-col">
      <ul className="flex flex-col gap-0.5">{main.map(link)}</ul>
      {workspace.length > 0 && (
        <>
          <p className="nav-text px-2.5 pt-[18px] pb-1.5 text-[11.5px] font-semibold text-faint">Workspace</p>
          <ul className="flex flex-col gap-0.5">{workspace.map(link)}</ul>
        </>
      )}
    </nav>
  );
}
