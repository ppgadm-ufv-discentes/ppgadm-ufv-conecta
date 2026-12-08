"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV } from "./nav-items";

/**
 * Menu principal acessível (padrão "disclosure navigation" da WAI-ARIA):
 * submenus abrem por clique/Enter/Espaço, fecham com Esc ou clique fora; no celular vira lista expansível.
 */
export function MainNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setOpen(null);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

  return (
    <nav className={`mainnav${mobileOpen ? " nav-open" : ""}`} aria-label="Menu principal" ref={navRef}>
      <div className="container">
        <button type="button" className="menu-button" aria-expanded={mobileOpen} aria-controls="menu-principal" onClick={() => setMobileOpen((v) => !v)}>
          <span className="menu-bars" aria-hidden="true" />
          Menu
        </button>
        <ul className="nav-list" id="menu-principal">
          {NAV.map((item, i) => {
            const active = isActive(item.href);
            if (!item.children) {
              return (
                <li key={item.href} className={active ? "nav-item-active" : undefined}>
                  <Link className="nav-link" href={item.href} aria-current={active ? "page" : undefined}>
                    {item.label}
                  </Link>
                </li>
              );
            }
            const id = `submenu-${i}`;
            return (
              <li
                key={item.href}
                className={active ? "nav-item-active" : undefined}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && open === i) {
                    setOpen(null);
                    (e.currentTarget.querySelector("button") as HTMLButtonElement | null)?.focus();
                  }
                }}
              >
                <button type="button" className="nav-toggle" aria-expanded={open === i} aria-controls={id} onClick={() => setOpen(open === i ? null : i)}>
                  <span>{item.label}</span>
                  <span className="nav-caret" aria-hidden="true" />
                </button>
                {open === i && (
                  <ul className="subnav" id={id}>
                    {item.children.map((c) => (
                      <li key={c.href}>
                        <Link href={c.href} aria-current={pathname === c.href ? "page" : undefined}>
                          {c.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
