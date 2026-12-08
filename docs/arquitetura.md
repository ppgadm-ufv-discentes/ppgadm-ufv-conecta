# Arquitetura técnica

## 1. Escolhas e justificativa

O pedido original sugeria Next.js, TypeScript, PostgreSQL e Supabase, com funções de back-end e tarefas agendadas. A arquitetura adotada mantém Next.js, TypeScript e PostgreSQL, mas **não depende de recursos exclusivos do Supabase**:

| Decisão | Motivo |
|---|---|
| **Next.js 15 (App Router) + TypeScript** em um único projeto | Site público, painel e rotinas de servidor no mesmo código; páginas renderizadas no servidor (bom para SEO e acessibilidade); um só lugar para futuras representações manterem |
| **PostgreSQL padrão via Drizzle ORM**, com migrações versionadas em `drizzle/` | Funciona em Supabase, Neon, servidor da UFV ou Docker. Trocar de provedor é mudar `DATABASE_URL` — importante para um projeto que vai passar de mão em mão e pode perder um plano gratuito |
| **PGlite** (PostgreSQL embutido) em desenvolvimento e testes | Instalação local sem servidor de banco; testes de integração com PostgreSQL real em memória |
| **Autenticação própria** (sessões no banco, senhas com bcrypt) | Sem dependência de serviço externo de identidade; perfis e permissões definidos no próprio código (`src/lib/auth/permissions.ts`) |
| **Rotinas no servidor, disparadas por agendador externo** | Hospedagens gratuitas não mantêm processos contínuos nem oferecem cron de hora em hora sem custo. A rota `/api/cron/tick` é idempotente e protegida por chave, então qualquer agendador (GitHub Actions, cron-job.org, `pg_cron`, contêiner próprio) serve — e mais de um pode ser usado ao mesmo tempo |
| **Sem armazenamento de arquivos** | Documentos e materiais são links (Drive institucional, site do programa); evita custo e gestão de uploads |
| **IA e busca na web opcionais**, por APIs oficiais | O portal funciona sem elas; quando ativadas, seus resultados passam por verificação determinística (ver [monitoramento.md](monitoramento.md#ia)) |

## 2. Componentes

```
Navegador ──► Next.js (Vercel ou contêiner)
                ├─ páginas públicas  src/app/(site)
                ├─ painel            src/app/admin   (Server Actions, sessão por cookie)
                ├─ APIs              src/app/api     (calendário ICS/PDF, cron, exportação, saúde)
                └─ bibliotecas       src/lib         (monitoramento, classificação, boletim, autenticação)
                        │
                        ▼
                  PostgreSQL (Drizzle)
                        ▲
Agendador externo ──────┘ via POST /api/cron/tick  (ou npm run monitor:tick direto no banco)
```

<a id="estrutura"></a>
## 3. Estrutura de pastas

| Caminho | Conteúdo |
|---|---|
| `src/app/(site)/` | Páginas públicas: início, calendário, defesas, oportunidades (radar, periódicos, classificação), congressos, formação, grupos, laboratórios, editais, internacionalização, representação, notícias, sugerir, boletim, busca, sobre, privacidade, acessibilidade, entrar |
| `src/app/admin/` | Painel: layout com menu por permissão; `[resource]/` é o CRUD genérico configurado em `src/lib/admin/resources.ts`; telas específicas para sugestões, chamadas, monitoramento, classificação, usuários, boletim, exportação, auditoria, configurações, conta |
| `src/app/api/` | `calendario/eventos`, `calendario/ics`, `calendario/pdf`, `cron/tick`, `cron/boletim`, `admin/exportar`, `boletim/edicao/[id]`, `health` |
| `src/components/` | Componentes de interface (calendário, listas, cabeçalho, rodapé, compartilhamento) e `admin/` (formulários do painel) |
| `src/db/` | `schema.ts` (tabelas), conexão (`index.ts`), migrações, carga inicial (`seed.ts`, `seed-data.ts`) |
| `src/lib/monitor/` | `runner.ts` (execução, agenda, trava), `http.ts` (robots.txt, intervalo por site), `extract.ts` e `dates-extract.ts` (extração), `calls-pipeline.ts` (decisão e histórico), `congress.ts`, `opportunities.ts`, `feeds.ts`, `enrich.ts` (OpenAlex/DOAJ/Crossref), `ai.ts`, `schedule.ts` |
| `src/lib/classification/` | Regras (esquema validado), motor de cálculo e importação de listas |
| `src/lib/newsletter/` | Geração, personalização e envio do boletim |
| `src/lib/auth/` | Senhas, sessões, limitação de tentativas, permissões |
| `scripts/` | Comandos de linha (migrar, semear, criar administrador, monitorar, boletim, importar indicadores, backup, restauração) |
| `drizzle/` | Migrações SQL geradas a partir do schema |
| `tests/` | Testes automatizados (Vitest) |
| `.github/workflows/` | CI, agendador do monitoramento, boletim, backup |
| `deploy/`, `Dockerfile`, `docker-compose.yml` | Instalação em servidor próprio |

## 4. Modelo de dados (resumo)

- **Conteúdo editorial:** `events`, `defenses`, `news`, `commissions`, `representatives`, `documents`, `research_groups`, `labs`, `research_lines`, `categories`.
- **Radar científico:** `journals` (com proveniência dos metadados), `calls` (chamadas, evidências, campos travados), `congresses`, `opportunities`, `sources`.
- **Classificação:** `rulesets` (versões das regras), `indicator_imports` e valores importados, `journal_classifications` (resultado + versão de regras), `evaluation_criteria`.
- **Monitoramento:** `monitor_runs`, `monitor_errors`, `history` (todas as alterações de chamadas, congressos e oportunidades, com valor antigo e novo, execução ou pessoa responsável), `settings` (agenda, trava de execução).
- **Pessoas e acesso:** `users`, `sessions`, `login_attempts`, `audit_log`.
- **Comunidade:** `suggestions`, `subscribers`, `newsletter_editions`.

Para alterar o banco: edite `src/db/schema.ts`, rode `npm run db:generate` (gera a migração em `drizzle/`), revise o SQL e aplique com `npm run db:migrate`. Nunca edite migrações já aplicadas em produção.

## 5. Calendário integrado

O calendário não duplica dados: `getCalendarItems` (em `src/lib/calendar/items.ts`) monta os itens na hora da consulta a partir de eventos publicados, defesas aprovadas, prazos de chamadas confirmadas, datas de congressos confirmados e prazos de editais publicados. A mesma função alimenta a página, o ICS, o PDF mensal, a página inicial e o boletim — o que está em rascunho ou em verificação nunca aparece em nenhum deles.

## 6. Segurança

- Credenciais e chaves somente em variáveis de ambiente, lidas no servidor; nada é exposto ao navegador.
- Senhas com bcrypt; troca obrigatória da senha provisória; política mínima de força.
- Sessões com token aleatório de 256 bits em cookie `HttpOnly`, `SameSite=Lax`, `Secure` em produção (no banco fica só o hash), com expiração de 7 dias; sessões são encerradas quando a conta muda de perfil, é desativada ou tem a senha redefinida.
- Limitação de tentativas de login por e-mail e por IP; IPs são guardados apenas como hash (com `SESSION_SECRET`).
- Permissões verificadas no servidor em cada página e ação do painel (não apenas escondendo botões).
- Formulário público com campo-armadilha contra robôs e limite de 5 envios por hora por IP.
- Cabeçalhos: Content-Security-Policy restritiva (sem scripts de terceiros), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS em produção.
- Exportações em CSV protegidas contra injeção de fórmulas; exportações com dados pessoais restritas à administração geral; todas registradas na auditoria.
- Rotas de agendamento protegidas por `CRON_SECRET` (comparação em tempo constante).
- Backups automáticos (GitHub Actions e contêiner de backup) sempre criptografados (AES-256, chave derivada por PBKDF2). O JSON gerado por `npm run backup` e o backup baixado pelo painel (restrito à administração geral e registrado na auditoria) não são criptografados — sem hashes de senha, salvo `--with-secrets` — e devem ser guardados com cuidado.

## 7. Acessibilidade (WCAG 2.2 AA)

Medidas implementadas:

- HTML semântico (`header`, `nav`, `main`, `footer`, títulos hierárquicos, listas, tabelas com cabeçalhos), idioma `pt-BR`;
- link "Ir para o conteúdo" no site e no painel; foco visível em todos os elementos interativos;
- navegação completa por teclado; menus com `aria-expanded` e `aria-controls`; página atual com `aria-current`;
- todos os campos com rótulo visível, mensagens de erro associadas aos campos e anunciadas;
- links que abrem nova aba avisam isso a leitores de tela; categorias do calendário identificadas por texto, não só por cor;
- alvos de toque acima do mínimo de 24 × 24 px do critério 2.5.8 (os botões de menu no celular têm 44 px ou mais); layout sem rolagem horizontal de 320 px a telas largas (tabelas largas rolam dentro do próprio bloco);
- respeito a `prefers-reduced-motion`;
- página **Acessibilidade** com canal para relatar barreiras.

O que ainda não foi feito: auditoria formal com tecnologias assistivas reais (leitores de tela NVDA/VoiceOver) e com pessoas com deficiência. Recomenda-se fazê-la antes do lançamento oficial, de preferência com apoio da unidade de acessibilidade da UFV.

## 8. SEO

Títulos e descrições por página, Open Graph, `sitemap.xml` e `robots.txt` gerados automaticamente, dados estruturados (`schema.org/Event`) nas páginas de eventos, endereços legíveis (`/calendario/evento/nome-do-evento`). O painel não é indexado.

## 9. Testes

| Arquivo | Cobertura |
|---|---|
| `tests/infra.test.ts` | Fuso de Brasília, agenda 6h/12h/18h, robots.txt (inclusive curingas), robô não acessa páginas bloqueadas nem contorna 403, ICS (escape e dobra de linhas), Google Agenda, ISSN, slug, CSV seguro, força de senha, permissões |
| `tests/extraction.test.ts` | Datas em português, inglês e espanhol, prazo pelo contexto, prorrogação, datas de publicação não confundidas com prazo, tipo de chamada, APC, regra de decisão do radar, datas de congressos |
| `tests/classification.test.ts` | Regras da Área 27, faixas do SPELL, ajuste SciELO, agregação, validação de regras |
| `tests/integration.test.ts` | PostgreSQL real em memória com rede simulada: calendário mostra só itens aprovados, monitoramento (criação, deduplicação, prorrogação registrada no histórico, descartada continua descartada, prazo ausente vai para revisão, robots.txt, execução simultânea bloqueada), congressos com divergência, importação de lista e classificação, conversão de sugestões, retenção LGPD, remoção de dados demonstrativos, idempotência da agenda, backup e restauração |
| `tests/newsletter.test.ts` | Boletim: sem e-mail não envia; só inscritos confirmados; chamadas repetidas não duplicam edição nem envio |

`npm test` roda tudo; o CI (`.github/workflows/ci.yml`) roda verificação de tipos, testes e build a cada envio ao repositório.
