import { CalendarView } from "@/components/CalendarView";
import { PageHeader } from "@/components/ui";
import { getCategories } from "@/lib/calendar/items";
import { isIsoDate, todayIso } from "@/lib/dates";
import { siteUrl } from "@/lib/site";

export const metadata = {
  title: "Calendário integrado",
  description: "Calendário acadêmico e científico do PPGADM/UFV: defesas, qualificações, congressos, prazos de submissão, cursos, editais e eventos.",
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const categories = await getCategories();
  const today = todayIso();
  const view = (["mes", "semana", "ano", "lista"] as const).find((v) => v === sp.vista) ?? "mes";
  const date = typeof sp.data === "string" && isIsoDate(sp.data) ? sp.data : today;
  const cats = typeof sp.cat === "string" ? sp.cat.split(",").filter((c) => categories.some((x) => x.slug === c)) : [];
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  return (
    <>
      <PageHeader
        title="Calendário integrado"
        lead="Atividades do programa, bancas aprovadas, prazos confirmados de chamadas e congressos, editais e eventos. Horários de Brasília."
      />
      <div className="container">
        <CalendarView categories={categories.map((c) => ({ slug: c.slug, name: c.name, color: c.color }))} today={today} siteUrl={siteUrl()} initial={{ view, date, cats, q }} />
        <noscript>
          <p className="notice">
            O calendário interativo requer JavaScript. Você pode baixar as atividades em <a href="/api/calendario/ics">formato ICS</a> ou o <a href="/api/calendario/pdf">PDF do mês</a>.
          </p>
        </noscript>
      </div>
    </>
  );
}
