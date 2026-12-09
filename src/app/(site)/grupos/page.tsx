import Link from "next/link";
import { DemoTag, Empty, Ext, PageHeader } from "@/components/ui";
import { getLines, listGroups } from "@/lib/queries";

export const metadata = { title: "Grupos de pesquisa", description: "Grupos de pesquisa vinculados ao PPGADM/UFV, líderes, linhas e contatos." };

export default async function GroupsPage() {
  const [groups, lines] = await Promise.all([listGroups(), getLines()]);
  const lineName = Object.fromEntries(lines.map((l) => [l.slug, l.name]));
  return (
    <>
      <PageHeader title="Grupos de pesquisa" lead="Grupos de pesquisa com participação de docentes e discentes do PPGADM. Os dados vêm do Diretório dos Grupos de Pesquisa do CNPq e das informações enviadas pelos próprios grupos. Confira a versão atual no espelho de cada grupo." />
      <div className="container prose-wide">
        {groups.length === 0 ? (
          <Empty>Nenhum grupo cadastrado ainda.</Empty>
        ) : (
          <ul className="item-list">
            {groups.map((g) => (
              <li key={g.id} id={g.slug} className="anchor-target">
                <h2 className="item-title" style={{ fontSize: "1.15rem" }}>
                  {g.name} {g.isDemo && <DemoTag />}
                </h2>
                <p className="item-meta">
                  {g.leader && <span>Liderança: {g.leader}</span>}
                  {g.lines.length > 0 && <span>Linhas: {g.lines.map((l) => lineName[l] ?? l).join("; ")}</span>}
                  {g.contact && <span>Contato: {g.contact}</span>}
                </p>
                {g.description && <p style={{ margin: "0.4rem 0" }}>{g.description}</p>}
                <p className="small" style={{ margin: 0 }}>
                  {g.cnpqUrl && (
                    <>
                      <Ext href={g.cnpqUrl}>Espelho no Diretório de Grupos do CNPq</Ext>{" "}
                    </>
                  )}
                  {g.siteUrl && <Ext href={g.siteUrl}>Site do grupo</Ext>}
                </p>
              </li>
            ))}
          </ul>
        )}
        <section className="section" style={{ marginTop: "2rem" }}>
          <h2>Seu grupo não está na lista?</h2>
          <p>
            Envie nome, liderança, linhas e link do espelho no CNPq pelo <Link href="/sugerir?tipo=noticia">formulário de sugestões</Link>. As linhas de pesquisa do programa estão em{" "}
            <Link href="/sobre#linhas">Sobre o PPGADM</Link>.
          </p>
        </section>
      </div>
    </>
  );
}
