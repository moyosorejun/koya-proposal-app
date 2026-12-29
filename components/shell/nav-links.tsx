"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export type NavItem = { href: string; label: string };

/** Top-bar navigation. The current page gets the tint pill (08). */
export function NavLinks({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={usePathname()} />;
}

/** The same links without reading the URL, for the shell's loading fallback: on dynamic routes
 *  the path is only known at request time, so the fallback cannot use usePathname(). */
export function NavLinksStatic({ items }: { items: NavItem[] }) {
  return <NavList items={items} pathname={null} />;
}

function NavList({ items, pathname }: { items: NavItem[]; pathname: string | null }) {

  // The most specific matching link is the active one ("/proposals/new" beats "/proposals").
  const active = items
    .filter((item) => pathname !== null && (pathname === item.href || pathname.startsWith(`${item.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Main" className="order-last -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:mx-0 md:w-auto">
      {items.map((item) => {
        const isActive = item.href === active;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors",
              isActive ? "bg-tint text-primary-ink" : "text-soft hover:bg-page hover:text-ink",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
