import { after } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { generateAndSend } from "@/lib/newsletter/generate";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Gera a edição do boletim e envia aos assinantes confirmados (somente se houver serviço de e-mail
 * configurado). Quem já recebeu uma edição nas últimas 20 horas é pulado, então repetir a chamada
 * não duplica envios. Com `?async=1`, responde 202 na hora e envia em segundo plano.
 */
async function handle(req: Request) {
  const auth = checkCronAuth(req);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });
  const params = new URL(req.url).searchParams;
  const periodo = params.get("periodo");
  if (periodo !== "semanal" && periodo !== "mensal") return Response.json({ error: "Informe ?periodo=semanal ou ?periodo=mensal" }, { status: 400 });

  if (params.get("async") === "1") {
    after(async () => {
      try {
        await generateAndSend(periodo, { send: true });
      } catch (err) {
        console.error("[cron/boletim async]", err);
      }
    });
    return Response.json({ accepted: true, message: "Geração do boletim iniciada em segundo plano. Acompanhe em /admin/boletim." }, { status: 202 });
  }

  try {
    const r = await generateAndSend(periodo, { send: true });
    return Response.json({ editionId: r.edition.id, sent: r.sent, failed: r.failed, skipped: r.skipped ?? 0, emailEnabled: r.emailEnabled });
  } catch (err) {
    console.error("[cron/boletim]", err);
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
