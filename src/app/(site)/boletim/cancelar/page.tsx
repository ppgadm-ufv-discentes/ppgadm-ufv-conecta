import { PageHeader } from "@/components/ui";
import { TokenActionForm } from "../forms";

export const metadata = { title: "Cancelar inscrição no boletim", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CancelPage({ searchParams }: { searchParams: SP }) {
  const token = String((await searchParams).token ?? "").slice(0, 100);
  return (
    <>
      <PageHeader title="Cancelar inscrição" crumbs={[{ href: "/boletim", label: "Boletim" }, { label: "Cancelar inscrição" }]} />
      <div className="container prose">
        {token ? (
          <TokenActionForm kind="cancelar" token={token}>
            <p>Deseja deixar de receber o boletim PPGADM em Agenda? Seu e-mail será apagado em até 30 dias.</p>
          </TokenActionForm>
        ) : (
          <p>Link incompleto. Use o link de cancelamento presente no rodapé de qualquer edição do boletim.</p>
        )}
      </div>
    </>
  );
}
