# Publicação e hospedagem

O portal tem três peças. Todas precisam estar funcionando para que as buscas automáticas aconteçam sem depender de ninguém com o navegador aberto:

| Peça | Função | Opções |
|---|---|---|
| **Aplicação** (Next.js) | Site público, painel e rotinas de servidor (`/api/cron/*`) | Vercel, servidor próprio com Docker, qualquer hospedagem Node.js 20+ |
| **Banco de dados** (PostgreSQL 14+) | Todo o conteúdo, fontes, histórico e registros | Neon, Supabase, PostgreSQL do servidor da UFV |
| **Agendador** | A cada hora chama `/api/cron/tick`; o portal decide se é hora de buscar (6h, 12h e 18h de Brasília, ajustável no painel) | GitHub Actions (já configurado), cron-job.org, `pg_cron` do Supabase, contêiner `agendador` |

> **Por que um agendador externo?** Hospedagens gratuitas não mantêm processos rodando continuamente nem oferecem cron de hora em hora no plano gratuito. O agendador só "bate à porta": quem faz o trabalho é o próprio servidor do portal. Chamadas repetidas são inofensivas (o portal ignora quando o horário já foi atendido e impede execuções simultâneas), então **é recomendável configurar dois agendadores** para ter redundância.

Escolha um cenário:

- [Cenário A — nuvem gratuita](#cenario-a) (Vercel + Neon ou Supabase + GitHub Actions): sem servidor para administrar.
- [Cenário B — servidor próprio](#cenario-b) (máquina virtual da UFV ou VPS com Docker Compose): tudo incluído, inclusive agendador e backup.

---

<a id="cenario-a"></a>
## Cenário A — Vercel + Neon/Supabase + GitHub Actions

### A.1 Repositório no GitHub

1. Crie uma organização ou conta institucional da representação discente no GitHub (evita que o projeto fique preso à conta pessoal de alguém que vai se formar).
2. Envie o código para um repositório. **Recomendado: repositório público** — o código não contém senhas, e repositórios públicos têm minutos ilimitados de GitHub Actions nos executores padrão. Em repositório privado, a cota mensal gratuita costuma ser suficiente para o modo HTTP (veja [custos.md](custos.md)).

### A.2 Banco de dados

**Neon** (<https://neon.tech>) ou **Supabase** (<https://supabase.com>), ambos com plano gratuito:

1. Crie o projeto na região mais próxima (São Paulo, se disponível).
2. Copie a *connection string* e acrescente `?sslmode=require` se ela não tiver:
   - Neon: use o endereço com `-pooler` para a aplicação.
   - Supabase: *Project Settings › Database › Connection string*; para a aplicação na Vercel use o **Transaction pooler** (porta 6543).
   O portal detecta "pooler" no endereço e desativa *prepared statements* automaticamente.
3. Crie as tabelas e a carga inicial a partir do seu computador:

   ```bash
   DATABASE_URL="postgres://…" npm run db:setup
   DATABASE_URL="postgres://…" npm run admin:create -- --email voce@ufv.br --name "Seu Nome"
   ```

   No PowerShell (Windows): `$env:DATABASE_URL="postgres://…"; npm run db:setup`.

> Supabase pausa projetos gratuitos sem atividade por alguns dias. As chamadas de hora em hora do agendador mantêm o banco ativo; se o agendador parar, o projeto pode ser pausado e precisará ser reativado no painel do Supabase.

### A.3 Aplicação na Vercel

1. Em <https://vercel.com>, *Add New › Project* e importe o repositório. O framework (Next.js) é detectado automaticamente.
2. Cadastre as [variáveis de ambiente](#variaveis) (no mínimo `DATABASE_URL`, `SITE_URL`, `CRON_SECRET`, `SESSION_SECRET`, `CONTACT_EMAIL`, `MONITOR_CONTACT_EMAIL`).
3. Faça o deploy e acesse `https://<projeto>.vercel.app/api/health` — a resposta deve conter `"banco": "ok"`. O campo `monitoramento` passa a `"atrasado"` se nenhuma busca terminar em 8 horas; esse endereço pode ser cadastrado num monitor de disponibilidade gratuito (UptimeRobot, por exemplo) para avisar quando o agendador parar.
4. Ajuste `SITE_URL` para o endereço definitivo e refaça o deploy.

Pontos de atenção na Vercel:

- **Região.** O arquivo `vercel.json` fixa as funções em São Paulo (`gru1`), perto de um banco criado na região `sa-east-1`. Se o banco estiver em outra região, troque o valor (por exemplo, `iad1` para AWS US East) — banco e aplicação longe um do outro deixam cada página mais lenta.

- **Termos do plano gratuito (Hobby).** O plano Hobby é destinado a uso pessoal e não comercial. O portal não tem fins comerciais, mas é um projeto coletivo; confira os termos vigentes. Alternativas: plano pago da Vercel, outra hospedagem Node.js ou o [Cenário B](#cenario-b).
- **Duração máxima das funções.** As rotas de agendamento declaram até 300 s. Se o seu plano permitir menos (ou o deploy reclamar do `maxDuration`), reduza o valor em `src/app/api/cron/tick/route.ts` e `src/app/api/cron/boletim/route.ts` e defina `CRON_TIME_BUDGET_MS` em cerca de 80% do limite. Uma execução interrompida continua de onde parou na chamada seguinte. Para eliminar essa limitação, use o **modo direto** do GitHub Actions (abaixo).

<a id="agendador"></a>
### A.4 Agendador — GitHub Actions (já incluído)

O arquivo `.github/workflows/monitor.yml` roda a cada hora (minuto 7). Configure em *Settings › Secrets and variables › Actions*:

| Tipo | Nome | Valor |
|---|---|---|
| Secret | `CRON_SECRET` | o mesmo valor configurado na Vercel |
| Variable | `SITE_URL` | `https://seu-endereco` (sem barra final) |

Teste em *Actions › Monitoramento (agendador) › Run workflow*. A resposta mostra `"ignorada"` fora dos horários programados — isso é o esperado. Execuções reais aparecem em **Painel › Monitoramento**.

**Modo direto (recomendado na Vercel gratuita).** Em vez de chamar o site, o próprio executor do GitHub roda a busca conectado ao banco, sem limite de duração de função:

| Tipo | Nome | Valor |
|---|---|---|
| Variable | `MONITOR_MODE` | `direct` |
| Secret | `DATABASE_URL` | conexão com o banco (no Supabase, use o *Session pooler*: a conexão direta exige IPv6, que os executores do GitHub não oferecem) |
| Secrets/Variables opcionais | `ANTHROPIC_API_KEY`, `BRAVE_SEARCH_API_KEY`, `RESEND_API_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `NOTIFY_EMAIL`, `MONITOR_CONTACT_EMAIL` | os mesmos da aplicação |

**Limitação importante do GitHub:** em repositórios públicos, o GitHub **desativa agendamentos após 60 dias sem atividade no repositório** (commits, por exemplo). O GitHub avisa por e-mail antes; para reativar, abra *Actions*, selecione o workflow e clique em *Enable workflow*. Para não depender disso, configure também um segundo agendador (A.5).

<a id="cron-job-org"></a>
### A.5 Segundo agendador — cron-job.org (gratuito)

1. Crie uma conta em <https://cron-job.org> (de preferência com o e-mail institucional da representação).
2. *Create cronjob*:
   - **URL:** `https://seu-endereco/api/cron/tick?async=1`
   - **Execution schedule:** a cada hora (por exemplo, minuto 37, para não coincidir com o GitHub).
   - **Método:** pode ficar o padrão (GET); a rota aceita GET e POST.
   - **Advanced › Headers:** `Authorization` = `Bearer <CRON_SECRET>` (a palavra `Bearer`, um espaço e a chave).
3. Salve e use *Test run*: a resposta deve ser `202` com `"accepted": true`.

O parâmetro `?async=1` faz o portal responder imediatamente e continuar a busca em segundo plano, porque o cron-job.org encerra a conexão em poucos segundos. Para o boletim, crie mais dois trabalhos: `…/api/cron/boletim?periodo=semanal&async=1` (segundas, 7h10) e `…/api/cron/boletim?periodo=mensal&async=1` (dia 1º, 7h20). Assinantes nunca recebem a mesma edição duas vezes, mesmo com dois agendadores.

### A.6 Alternativa — `pg_cron` no Supabase

Se o banco está no Supabase, o próprio banco pode disparar o portal (extensões `pg_cron` e `pg_net`, ativadas em *Database › Extensions*). No *SQL Editor*:

```sql
-- guarda a chave no cofre do Supabase (não fica visível na definição da tarefa)
select vault.create_secret('<CRON_SECRET>', 'ppgadm_cron_secret');

select cron.schedule('ppgadm-tick', '37 * * * *', $$
  select net.http_post(
    url := 'https://seu-endereco/api/cron/tick?async=1',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ppgadm_cron_secret')
    ),
    timeout_milliseconds := 10000
  );
$$);
```

Confira as execuções em `select * from cron.job_run_details order by start_time desc limit 10;` e em **Painel › Monitoramento**.

### A.7 Boletim e backup no GitHub Actions

- `.github/workflows/newsletter.yml`: semanal (segundas, 7h de Brasília) e mensal (dia 1º). Usa os mesmos `CRON_SECRET` e `SITE_URL`.
- `.github/workflows/backup.yml`: backup diário criptografado, guardado como artefato por 30 dias. Exige os secrets `DATABASE_URL` e `BACKUP_PASSPHRASE` (frase longa; **guarde-a também fora do GitHub** — sem ela o backup não pode ser aberto).

---

<a id="cenario-b"></a>
## Cenário B — Servidor próprio com Docker Compose

Indicado para uma máquina virtual da UFV ou uma VPS. Inclui PostgreSQL, aplicação, agendador (buscas, boletim) e backup diário criptografado. Requisitos: Linux com Docker e Docker Compose, 1 vCPU, 1–2 GB de RAM, 10 GB de disco.

```bash
git clone <repositório> ppgadm-ufv-conecta && cd ppgadm-ufv-conecta
cp .env.example .env
# edite .env: SITE_URL, CRON_SECRET, SESSION_SECRET, POSTGRES_PASSWORD, BACKUP_PASSPHRASE, contatos, e-mail
docker compose up -d --build
docker compose run --rm app node_modules/.bin/tsx scripts/migrate.ts
docker compose run --rm app node_modules/.bin/tsx scripts/seed.ts
docker compose run --rm app node_modules/.bin/tsx scripts/create-admin.ts --email voce@ufv.br --name "Seu Nome"
```

A aplicação escuta apenas em `127.0.0.1:3000`. Coloque um proxy reverso com HTTPS na frente. Exemplo com Caddy (certificado automático):

```
conecta.exemplo.ufv.br {
    reverse_proxy 127.0.0.1:3000
}
```

O serviço `agendador` (arquivo `deploy/agendador.sh`):

- chama `/api/cron/tick` a cada 15 minutos;
- gera e envia o boletim semanal (segundas, após 7h) e mensal (dia 1º, após 7h);
- grava diariamente `backups/ppgadm-AAAA-MM-DD.dump.enc` (pg_dump criptografado com `BACKUP_PASSPHRASE`) e apaga arquivos com mais de 30 dias.

Copie a pasta `backups/` periodicamente para outro local (por exemplo, o armazenamento institucional): um backup guardado na mesma máquina não protege contra perda do servidor.

**Atualizar a versão:**

```bash
git pull
docker compose up -d --build
docker compose run --rm app node_modules/.bin/tsx scripts/migrate.ts
```

**Outras hospedagens Node.js** (Render, Railway, Fly.io etc.): `npm ci && npm run build`, inicie com `npm start`, rode `npm run db:migrate` a cada atualização e configure um agendador (A.4 ou A.5).

---

<a id="variaveis"></a>
## Variáveis de ambiente

Nunca coloque valores reais no repositório. Na Vercel, cadastre em *Settings › Environment Variables*; no servidor, no arquivo `.env` (já ignorado pelo Git). Todas as chaves ficam apenas no servidor — nenhuma é enviada ao navegador.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim | Conexão PostgreSQL (`postgres://…?sslmode=require`). Em desenvolvimento: `pglite:./data/pglite` |
| `SITE_URL` | Sim | Endereço público, sem barra final (links do boletim, ICS, SEO) |
| `CRON_SECRET` | Sim | Chave do agendador, 16+ caracteres aleatórios. Gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
| `SESSION_SECRET` | Sim | Valor aleatório (32+ caracteres) para gravar endereços IP somente como hash |
| `CONTACT_EMAIL` | Recomendada | E-mail público da representação (rodapé, privacidade, acessibilidade) |
| `MONITOR_CONTACT_EMAIL` | Recomendada | Informado no identificador do robô, para que os sites monitorados possam contatar a equipe |
| `NOTIFY_EMAIL` | Opcional | Quem recebe avisos internos (novas sugestões, itens para revisão, fontes com falhas seguidas) |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY` ou `SMTP_*` | Opcional | Serviço de e-mail. Sem ele, o boletim é só publicado no site e os avisos não são enviados |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `MONITOR_AI` | Opcional | Assistência de IA na extração de chamadas. Ver [monitoramento.md](monitoramento.md#ia) |
| `BRAVE_SEARCH_API_KEY` | Opcional | Busca na web pela API oficial do Brave (fontes do tipo "busca autorizada" e busca manual no painel) |
| `OPENALEX_MAILTO` / `OPENALEX_API_KEY` | Opcional | Metadados de periódicos pelo OpenAlex |
| `CRON_TIME_BUDGET_MS` | Opcional | Tempo máximo de cada execução disparada por HTTP (padrão 240000) |
| `MONITOR_MIN_INTERVAL_MS` | Opcional | Intervalo mínimo entre requisições ao mesmo site (padrão 3000) |
| `DATABASE_POOL_MAX`, `DATABASE_PREPARE` | Opcional | Conexões por instância; `DATABASE_PREPARE=false` para poolers em modo transação não detectados |
| `BACKUP_PASSPHRASE` | Para backups | Criptografia dos backups (GitHub Actions e Docker) |

## Domínio

- Gratuito: o subdomínio da hospedagem (por exemplo `ppgadm-conecta.vercel.app`).
- Institucional: um subdomínio da UFV depende de solicitação à área de TI e de aprovação institucional — compatível com a etapa em que o portal deixar de ser apenas iniciativa discente.
- Próprio: um domínio `.com.br` ou `.org.br` registrado em <https://registro.br> (custo anual; veja [custos.md](custos.md)).

Após trocar o domínio, atualize `SITE_URL` (aplicação e GitHub) e os endereços nos agendadores.

<a id="backup"></a>
## Backups e restauração

| Origem | Arquivo | Como restaurar |
|---|---|---|
| GitHub Actions (`backup.yml`) | Artefato `backup-AAAA-MM-DDTHH-MM` contendo `backup-….json.enc` | `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in backup-….json.enc -out backup.json` e depois `npm run restore -- backup.json --replace` |
| Docker (`agendador`) | `backups/ppgadm-AAAA-MM-DD.dump.enc` | `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in arquivo.dump.enc -out backup.dump` e depois `pg_restore --clean --if-exists -h <host> -U ppgadm -d ppgadm backup.dump` |
| Painel › Exportar e backup | JSON completo (sem senhas) ou CSV/JSON por conjunto de dados | `npm run restore -- arquivo.json --replace`; depois redefina as senhas com `npm run admin:create -- --email …` |

O `openssl` pede a frase do backup (`BACKUP_PASSPHRASE`). `--replace` **apaga o conteúdo atual** antes de restaurar; sem ele, os registros do arquivo são acrescentados e os já existentes (mesmo identificador) são mantidos. Teste uma restauração em um banco de teste pelo menos uma vez por semestre.

**Migrar de provedor:** faça um backup JSON com `npm run backup -- --out backup.json --with-secrets`, crie o banco novo, rode `npm run db:migrate` apontando para ele e `npm run restore -- backup.json --replace`. Apague o arquivo `backup.json` ao final (ele contém os hashes das senhas).

## Lista de verificação após publicar

- [ ] `/api/health` responde com banco acessível.
- [ ] Login com a conta criada e troca da senha provisória.
- [ ] **Painel › Configurações** sem alertas de configuração essenciais.
- [ ] *Run workflow* do agendador (ou *Test run* no cron-job.org) e, no próximo horário programado, uma execução "Agendada" em **Painel › Monitoramento**.
- [ ] Dados demonstrativos removidos (**Painel › Configurações › Remover dados demonstrativos**), se tiverem sido carregados.
- [ ] Listas de indicadores importadas (**Painel › Classificação e listas**), se houver licença de uso.
- [ ] Backup executado ao menos uma vez e a frase do backup guardada fora do GitHub.
- [ ] `CONTACT_EMAIL` e textos de **Sobre** e **Privacidade** revisados pela representação.
