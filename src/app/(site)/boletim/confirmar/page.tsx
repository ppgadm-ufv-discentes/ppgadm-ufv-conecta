import { PageHeader } from "@/components/ui";
import { TokenActionForm } from "../forms";

export const metadata = { title: "Confirmar inscrição no boletim", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ConfirmPage({ searchParams }: { searchParams: SP }) {
  const token = String((await searchParams).token ?? "").slice(0, 100);
  return (
    <>
      <PageHeader title="Confirmar inscrição" crumbs={[{ href: "/boletim", label: "Boletim" }, { label: "Confirmar inscrição" }]} />
      <div className="container prose">
        {token ? (
          <TokenActionForm kind="confirmar" token={token}>
            <p>Confirme que deseja receber o boletim PPGADM em Agenda neste e-mail.</p>
          </TokenActionForm>
        ) : (
          <p>Link incompleto. Abra o endereço exatamente como recebido no e-mail.</p>
        )}
      </div>
    </>
  );
}
