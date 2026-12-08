"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Em telas estreitas, recolhe o menu lateral do painel atrás de um botão,
 * para que o conteúdo apareça logo no início da página. Em telas largas o
 * botão fica oculto e o menu é sempre exibido (ver .admin-menu-btn no CSS).
 */
export function AdminNavToggle({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Fecha o menu ao trocar de página.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      <button
        type="button"
        className="admin-menu-btn"
        aria-expanded={open}
        aria-controls="admin-nav"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "Fechar menu" : "Menu do painel"}
      </button>
      <div id="admin-nav" className="admin-nav-wrap" data-open={open ? "true" : "false"}>
        {children}
      </div>
    </>
  );
}
