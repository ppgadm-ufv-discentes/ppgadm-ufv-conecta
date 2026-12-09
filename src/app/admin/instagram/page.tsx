import { InstagramImporter } from "@/components/admin/InstagramImporter";
import { requirePermission } from "@/lib/auth/session";

export const metadata = { title: "Importar post do Instagram" };

export default async function InstagramImportPage() {
  await requirePermission("content.draft");
  return (
    <>
      <h1>Importar post do Instagram</h1>
      <p className="small muted" id="ig-ajuda">
        Para trazer ao portal o que o programa divulga no Instagram: cole o link e a legenda de um post e o portal sugere o tipo de registro (atividade, banca, notícia ou edital), com título, data,
        horário, local, modalidade e links já preenchidos. O portal não acessa o Instagram nem copia imagens; o link do post fica como referência no registro.
      </p>
      <InstagramImporter />
    </>
  );
}
