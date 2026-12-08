import { eq } from "drizzle-orm";
import { db } from "@/db";
import { commissions } from "@/db/schema";
import { ChangePasswordForm } from "@/components/admin/ChangePasswordForm";
import { requireUser } from "@/lib/auth/session";
import { ROLES } from "@/lib/catalog";

export const metadata = { title: "Minha conta" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [comm] = user.commissionId ? await db.select({ name: commissions.name }).from(commissions).where(eq(commissions.id, user.commissionId)) : [];
  return (
    <>
      <h1>Minha conta</h1>
      {(sp.trocar || user.mustChangePassword) && (
        <p className="notice notice-warn">Você está usando uma senha temporária. Defina uma senha própria para continuar usando o painel.</p>
      )}
      <dl className="dl-grid">
        <dt>Nome</dt>
        <dd>{user.name}</dd>
        <dt>E-mail</dt>
        <dd>{user.email}</dd>
        <dt>Perfil</dt>
        <dd>{ROLES[user.role] ?? user.role}</dd>
        {comm && (
          <>
            <dt>Comissão</dt>
            <dd>{comm.name}</dd>
          </>
        )}
      </dl>
      <p className="small muted">Para alterar nome, e-mail ou perfil, peça a um administrador do portal.</p>
      <section className="section">
        <h2>Alterar senha</h2>
        <ChangePasswordForm />
      </section>
    </>
  );
}
