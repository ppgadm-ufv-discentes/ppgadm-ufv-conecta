# Estimativa de custos mensais

Valores de referência de dezembro de 2026. Planos gratuitos e preços de provedores mudam com frequência: **confira as condições atuais antes de contratar** e revise esta estimativa uma vez por ano. Conversões para reais usam US$ 1 ≈ R$ 6, apenas como ordem de grandeza.

## Resumo

| Cenário | Composição | Custo mensal estimado |
|---|---|---|
| **Mínimo (recomendado para começar)** | Vercel Hobby + Neon ou Supabase gratuito + GitHub Actions (repositório público) + cron-job.org + Resend gratuito; sem IA | **R$ 0** (+ domínio opcional, cerca de R$ 40 por ano) |
| **Mínimo com IA econômica** | O anterior + IA com `claude-haiku-5-5` | **até cerca de R$ 6** |
| **Mínimo com IA padrão** | O anterior + IA com `claude-opus-5-5` (padrão do código) | **cerca de R$ 40 a R$ 220**, conforme o volume de páginas novas ou alteradas |
| **Servidor da UFV** | Máquina virtual institucional com Docker Compose | **R$ 0** para o projeto (custo absorvido pela instituição) + IA opcional |
| **Profissional** | Vercel Pro + banco pago + e-mail pago | **R$ 250 a R$ 400** — só se o portal crescer muito além do uso de um programa de pós-graduação |

## Itens

### Hospedagem da aplicação

- **Vercel Hobby**: gratuito. Destinado a uso pessoal e não comercial — confira se os termos vigentes atendem a um projeto coletivo da representação discente. O plano Pro é cobrado por membro da equipe.
- **Servidor próprio**: máquina virtual da UFV (sem custo direto para o projeto) ou VPS comercial pequena (1 vCPU, 1–2 GB), em torno de US$ 5 a 10 por mês.

### Banco de dados

- **Neon** ou **Supabase**, plano gratuito: suficiente. O volume esperado é pequeno — algumas dezenas de megabytes por ano, mais as listas de indicadores importadas (dezenas de milhares de linhas no caso do SJR).
- Supabase pausa projetos gratuitos inativos; o agendador de hora em hora mantém o banco ativo.

### Agendador, boletim e backup

- **GitHub Actions**: gratuito em repositório público. Em repositório privado, a conta gratuita tem uma cota mensal de minutos. Estimativa de uso:
  - modo HTTP (chamadas ao site): cerca de 800 minutos por mês (cada execução de poucos segundos conta como 1 minuto; 24 por dia, mais backup e boletim);
  - modo direto (busca roda no GitHub): cerca de 1.000 a 1.500 minutos por mês, conforme a duração de cada execução.
- **cron-job.org**: gratuito.

### E-mail (boletim e avisos)

- **Resend**, plano gratuito: cota mensal e **limite diário** de envios. Um limite diário em torno de 100 mensagens significa que, com mais de ~100 inscritos na mesma periodicidade, a edição não sai inteira no mesmo dia — passe então ao plano pago ou ao SMTP institucional.
- **SMTP da UFV** (se a TI autorizar): sem custo, sem esses limites.
- Sem serviço de e-mail, o custo é zero e o boletim fica apenas no site.

### Assistência de IA (opcional)

A IA só é chamada quando uma página de chamada é **nova ou mudou** e o extrator por regras não resolveu sozinho (página em outro idioma, sem prazo identificado ou com prazos ambíguos). Páginas já analisadas e sem alteração não geram custo.

Premissas: cerca de 8 mil tokens de entrada e até 2 mil de saída por página; de 100 a 500 páginas analisadas por mês (a primeira execução analisa mais, depois o volume cai).

| Modelo (`ANTHROPIC_MODEL`) | Preço por milhão de tokens (entrada / saída) | Custo por página | 100 páginas/mês | 500 páginas/mês |
|---|---|---|---|---|
| `claude-haiku-5-5` | US$ 0,10 / US$ 0,50 | ≈ US$ 0,002 | ≈ US$ 0,20 | ≈ US$ 1 |
| `claude-sonnet-5-5` | US$ 2 / US$ 10 | ≈ US$ 0,036 | ≈ US$ 3,60 | ≈ US$ 18 |
| `claude-opus-5-5` (padrão) | US$ 4 / US$ 20 | ≈ US$ 0,07 | ≈ US$ 7 | ≈ US$ 36 |

Recomendação para uma iniciativa discente: começar **sem IA**, avaliar quantas chamadas ficam em verificação e, se for útil, ativar com `ANTHROPIC_MODEL=claude-haiku-5-5`. Em todos os casos as datas propostas pela IA são conferidas contra o texto oficial. Defina um limite de gastos no console da Anthropic.

### Busca na web (opcional)

**API do Brave Search**: confira se há plano gratuito e qual a cota mensal vigente. As 5 fontes de busca cadastradas (desativadas por padrão), se ativadas, fazem cerca de 450 consultas por mês (5 consultas × 3 horários × 30 dias), mais as buscas manuais no painel. Confira a cota vigente; se não couber, reduza as fontes de busca ou os horários.

### Domínio

- Subdomínio gratuito da hospedagem (`*.vercel.app`) ou subdomínio institucional da UFV: sem custo.
- Domínio próprio `.com.br` ou `.org.br` em <https://registro.br>: cerca de R$ 40 por ano.

## Como manter o custo em zero

1. Repositório público no GitHub (o código não contém segredos).
2. Sem IA, ou IA com `claude-haiku-5-5` e limite de gastos definido.
3. Manter os 3 horários diários padrão de busca.
4. Usar o SMTP institucional, se disponível, quando o boletim passar de ~100 inscritos por periodicidade.
5. Configurar um monitor de disponibilidade gratuito apontando para `/api/health`, para saber logo se o agendador parar (evita "custo" de semanas sem atualização).
