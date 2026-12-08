import Link from "next/link";
import { MainNav } from "./MainNav";

export function SiteHeader() {
  return (
    <header>
      <a className="skip-link" href="#conteudo">
        Ir para o conteúdo
      </a>
      <div className="topbar">
        <div className="container">
          <p style={{ margin: 0 }}>
            Iniciativa da representação discente do PPGADM/UFV<span className="topbar-note-long"> — não é um canal oficial da UFV</span>
          </p>
          <ul className="topbar-links">
            <li>
              <Link href="/sugerir">Sugerir atividade</Link>
            </li>
            <li>
              <Link href="/boletim">Boletim</Link>
            </li>
            <li>
              <Link href="/admin">Painel</Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="brandbar">
        <div className="container">
          <Link href="/" className="brand" aria-label="PPGADM UFV Conecta — página inicial">
            {/* Logomarca original do PPGADM/UFV, sem alterações */}
            <img className="brand-ppgadm" src="/marcas/ppgadm-ufv-logo.jpeg" width={167} height={52} alt="PPGADM — Pós-Graduação em Administração, UFV" />
            <span className="brand-divider" aria-hidden="true" />
            <span className="brand-name">
              PPGADM UFV Conecta
              <span className="brand-sub">Integração acadêmica e científica</span>
            </span>
          </Link>
          <form className="header-search" action="/busca" role="search">
            <label htmlFor="busca-topo" className="visually-hidden">
              Buscar no portal
            </label>
            <input id="busca-topo" type="search" name="q" placeholder="Buscar no portal" />
            <button type="submit">Buscar</button>
          </form>
          <a className="brand-ufv" href="https://www.ufv.br/" rel="noopener">
            {/* Logomarca original da UFV, sem alterações */}
            <img src="/marcas/ufv-logo.png" width={178} height={34} alt="Universidade Federal de Viçosa (site oficial)" />
          </a>
        </div>
      </div>
      <MainNav />
    </header>
  );
}
