import Link from "next/link";
import { MyOpportunities, ProfileForm, type CompatConcurso } from "@/components/concursos/Profile";
import { CompatNote, Disclaimer } from "@/components/concursos/shared";
import { PageHeader } from "@/components/ui";
import { searchConcursos } from "@/lib/concursos/queries";

export const dynamic = "force-dynamic";
export const metadata = { title: "Oportunidades para meu perfil", description: "Informe sua formação (guardada só no seu navegador) e veja os concursos compatíveis." };

export default async function MeuPerfilPage() {
  const rows = await searchConcursos({ situacao: "abertas" });
  const items: CompatConcurso[] = rows.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    institution: c.institution,
    uf: c.uf,
    municipality: c.municipality,
    careers: c.careers,
    registrationEnd: c.registrationEnd,
    salaryMin: c.salaryMin,
    salaryMax: c.salaryMax,
    confirmedOfficial: c.confirmedOfficial,
    positions: c.positions ?? [],
    requirementsText: c.requirementsText,
    minEducation: c.minEducation,
    evidence: c.evidence ? { fields: c.evidence.fields } : null,
  }));
  return (
    <>
      <PageHeader
        title="Oportunidades para meu perfil"
        crumbs={[{ href: "/concursos", label: "Concursos e carreiras" }, { label: "Oportunidades para meu perfil" }]}
        lead="Informe sua formação concluída e em andamento. A compatibilidade é calculada no seu navegador; nenhum dado pessoal é enviado ao portal."
      />
      <div className="container">
        <ProfileForm />
        <h2 id="resultado">Oportunidades compatíveis</h2>
        <MyOpportunities items={items} />
        <p className="small">
          Quer receber estes avisos por e-mail? Ative os alertas de concursos nas <Link href="/boletim">preferências do boletim PPGADM em Agenda</Link> (com seu consentimento).
        </p>
        <CompatNote />
        <Disclaimer />
      </div>
    </>
  );
}
