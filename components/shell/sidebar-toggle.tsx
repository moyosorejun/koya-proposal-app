"use client";

import { useSyncExternalStore } from "react";
import { ChevronsLeftIcon } from "@/components/ui/icons";

const KEY = "koya:nav";
const EVENT = "koya:nav-change";

/** Runs before the page paints (inline in the layout), so a collapsed sidebar never jumps open first. */
export const SIDEBAR_INIT_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="collapsed")document.documentElement.dataset.nav="collapsed"}catch(e){}`;

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
};
const isCollapsed = () => document.documentElement.dataset.nav === "collapsed";

/** Collapses the desktop sidebar to icons only, giving the page (and the editor's right panel) more room. */
export function SidebarToggle() {
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => false);

  const toggle = () => {
    const next = !collapsed;
    if (next) document.documentElement.dataset.nav = "collapsed";
    else delete document.documentElement.dataset.nav;
    try {
      localStorage.setItem(KEY, next ? "collapsed" : "open");
    } catch {
      // Storage blocked: the choice lasts until the page is reloaded.
    }
    window.dispatchEvent(new Event(EVENT));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={!collapsed}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      className="nav-center flex w-full items-center gap-2.5 rounded-[6px] px-2.5 py-[7px] text-[14px] font-semibold text-soft hover:bg-hover hover:text-ink"
    >
      <ChevronsLeftIcon className="nav-flip shrink-0 transition-transform" />
      <span className="nav-text">Collapse</span>
    </button>
  );
}
