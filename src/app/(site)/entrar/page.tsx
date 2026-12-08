import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Entrar no painel", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect("/admin");
  const next = typeof sp.next === "string" ? sp.next : "/admin";
  return (
    <>
      <PageHeader title="Entrar no painel administrativo" lead="Acesso restrito à equipe do portal: administração, secretaria, representação discente, comissões e colaboradores." />
      <div className="container">
        {sp.senha === "alterada" && (
          <p className="notice notice-ok" role="status">
            Senha alterada. Entre novamente com a nova senha.
          </p>
        )}
        <LoginForm next={next} />
        <p className="small muted" style={{ marginTop: "1.5rem" }}>
          Não tem acesso? Solicite a uma pessoa com perfil de administração. Para sugerir conteúdo, não é preciso conta: use o formulário de sugestões.
        </p>
      </div>
    </>
  );
}
