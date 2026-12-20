import Link from "next/link";
import { ConcursoImporter } from "@/components/admin/ConcursoImporter";
import { canPublish } from "@/lib/admin/access";
import { getResource } from "@/lib/admin/resources";
import { requirePermission } from "@/lib/auth/session";
import { CSV_COLUMNS } from "@/lib/concursos/import";

export const dynamic = "force-dynamic";
export const metadata = { title: "Importar concursos" };

export default async function ImportarConcursosPage() {
  const user = await requirePermission("radar.review");
  return (
    <div>
      <p className="small">
        <Link href="/admin/concursos-monitor">Concursos: coleta e indicadores</Link>
      </p>
      <h1>Importar concursos</h1>
      <p>
        Registros já existentes são reconhecidos por instituição, edital, cargo, código e localidade: só recebem os campos vazios e os cargos que faltam. Valores diferentes dos gravados ficam para conferência e não são
        sobrescritos.
      </p>
      <ConcursoImporter canPublish={canPublish(user, getResource("concursos")!)} />
      <h2>Formato do CSV</h2>
      <p>
        Uma linha por cargo, separada por ponto e vírgula ou vírgula, com os nomes das colunas na primeira linha. As colunas <code>instituicao</code>, <code>edital</code> e <code>cargo</code> são obrigatórias. Deixe em branco o que o edital não
        informa.
      </p>
      <p className="small">
        <code style={{ overflowWrap: "anywhere" }}>{CSV_COLUMNS.join("; ")}</code>
      </p>
    </div>
  );
}
