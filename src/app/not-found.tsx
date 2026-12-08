import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" tabIndex={-1}>
        <div className="page-header">
          <div className="container">
            <h1>Página não encontrada</h1>
            <p className="lead">O endereço pode ter mudado ou o conteúdo foi removido.</p>
          </div>
        </div>
        <div className="container prose">
          <ul>
            <li>
              <Link href="/">Página inicial</Link>
            </li>
            <li>
              <Link href="/calendario">Calendário</Link>
            </li>
            <li>
              <Link href="/oportunidades">Radar científico</Link>
            </li>
            <li>
              <Link href="/busca">Buscar no portal</Link>
            </li>
          </ul>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
