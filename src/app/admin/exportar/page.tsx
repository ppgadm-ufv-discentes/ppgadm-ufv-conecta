import { DATASETS } from "@/lib/admin/exports";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";

export const metadata = { title: "Exportar e backup" };

export default async function ExportPage() {
  const user = await requirePermission("data.export");
  const list = DATASETS.filter((d) => can(user.role, d.perm));
  const isAdmin = can(user.role, "users.manage");
  return (
    <>
      <h1>Exportar dados e backup</h1>
      <p className="small muted">
        Os arquivos são gerados na hora, a partir do banco de dados. CSV abre no Excel/LibreOffice (separador vírgula, UTF-8); JSON é indicado para integração com outros sistemas. Toda exportação
        fica registrada na auditoria.
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Conjunto</th>
              <th scope="col">Conteúdo</th>
              <th scope="col">Baixar</th>
            </tr>
          </thead>
          <tbody>
            {list.map((d) => (
              <tr key={d.key}>
                <td>
                  {d.label} {d.personal && <span className="tag tag-review">dados pessoais</span>}
                </td>
                <td className="small">{d.description}</td>
                <td className="small">
                  <a href={`/api/admin/exportar?conjunto=${d.key}&formato=csv`} download>
                    CSV
                  </a>{" "}
                  ·{" "}
                  <a href={`/api/admin/exportar?conjunto=${d.key}&formato=json`} download>
                    JSON
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isAdmin && (
        <section className="section">
          <h2>Backup completo</h2>
          <p>
            Arquivo JSON com todas as tabelas (exceto senhas), no formato aceito pelo comando de restauração. Serve para migrar o portal para outro provedor ou para o servidor da UFV.
          </p>
          <p>
            <a className="btn btn-small" href="/api/admin/exportar?conjunto=backup" download>
              Baixar backup completo (JSON)
            </a>
          </p>
          <div className="notice notice-warn small">
            O arquivo contém dados pessoais (e-mails de inscritos e de quem enviou sugestões). Guarde-o em local protegido e apague cópias desnecessárias, conforme a política de privacidade. Backups
            automáticos diários e criptografados são feitos pelo agendador, quando configurado (veja a documentação de hospedagem).
          </div>
          <p className="small muted">
            Restauração (linha de comando, no servidor): <code>npm run restore -- caminho/do/backup.json</code>. Usuários restaurados a partir deste arquivo precisarão de nova senha (use “Redefinir
            senha” em Usuários).
          </p>
        </section>
      )}
    </>
  );
}
