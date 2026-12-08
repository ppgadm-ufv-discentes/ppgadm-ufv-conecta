# Monitoramento automático e classificação estimada

Este documento explica como o portal encontra chamadas de periódicos, congressos e editais, como decide o que publicar e como calcula a classificação estimada da Área 27.

## 1. Visão geral

```
agendador externo (de hora em hora)
        │  POST /api/cron/tick  (Authorization: Bearer CRON_SECRET)
        ▼
portal verifica a agenda ── fora do horário ──► responde "ignorada"
        │ horário pendente (6h, 12h, 18h de Brasília)
        ▼
trava de execução (impede duas buscas ao mesmo tempo)
        ▼
para cada fonte ativa: robots.txt → leitura educada → extração → decisão → gravação + histórico
        ▼
manutenção (prazos vencidos → encerrada; retenção de dados pessoais) e avisos à equipe
```

- A agenda é idempotente: cada horário é atendido uma única vez, mesmo que o agendador chame várias vezes ou com atraso. Se a hospedagem interromper uma execução longa, a chamada seguinte continua com as fontes que faltaram.
- Os horários são configuráveis em **Painel › Execuções e agenda** (0h a 23h, horário de Brasília).
- Cada execução fica registrada (início, fim, origem, fontes, itens lidos, novos, atualizados, falhas) e cada falha tem tipo e mensagem.
- Nada depende de navegador aberto, de acesso ao Claude ou de intervenção manual: com o agendador configurado (ver [hospedagem.md](hospedagem.md#agendador)), as buscas acontecem sozinhas.

## 2. Etiqueta do robô

O robô do portal:

- identifica-se como `PPGADMConecta/1.0`, com link para a página **Sobre** do portal e o e-mail de contato (`MONITOR_CONTACT_EMAIL`);
- lê e respeita o `robots.txt` de cada site (inclusive `Crawl-delay`, limitado a 30 s); páginas proibidas **não são acessadas**;
- espera pelo menos 3 s entre requisições ao mesmo site (`MONITOR_MIN_INTERVAL_MS`);
- não faz login, não usa contas de terceiros, não contorna bloqueios (HTTP 401/403, CAPTCHAs, limites) e não raspa buscadores;
- limita o tempo (25 s) e o tamanho (3 MB) de cada resposta.

Quando um site bloqueia o acesso, a falha é registrada com o tipo "Bloqueado por robots.txt" ou o código HTTP, e a equipe é avisada após três falhas seguidas. A fonte deve então ser desativada e substituída por busca autorizada ou acompanhamento manual.

<a id="fontes"></a>
## 3. Tipos de fonte

| Tipo | Uso | Como é lido |
|---|---|---|
| **Revista em OJS** | Revistas na plataforma Open Journal Systems | Feed de avisos do OJS e página `/announcement`; segue os avisos que parecem chamadas |
| **Feed RSS/Atom** | Revistas e editoras que publicam feed | Itens do feed com termos de chamada |
| **Página HTML** — modo *lista* | Página com vários links (ex.: página inicial de revista, página de "calls for papers") | Segue os links cujo texto contém termos de chamada (e as palavras-chave adicionais da fonte) |
| **Página HTML** — modo *página única* | A própria página é a chamada | Extrai diretamente |
| **Site de congresso** | Site oficial de um congresso cadastrado | Procura datas de submissão, resultados, inscrições e realização |
| **Página de editais** | CAPES, CNPq, DRI/UFV e similares | Segue links de editais, bolsas, mobilidade, auxílios |
| **Consulta em API de busca** | Revistas cujo site bloqueia robôs | Busca na API oficial do Brave Search (`BRAVE_SEARCH_API_KEY`); resultados entram sempre como "em verificação" |

Marque **site oficial** apenas para o domínio do periódico, da editora ou do órgão responsável. Somente fontes oficiais podem confirmar chamadas automaticamente.

### Fontes cadastradas na instalação

A carga inicial (`npm run db:seed`) cadastra fontes verificadas em 08/12/2026:

| Fonte | Situação inicial |
|---|---|
| Cadernos EBAPE.BR, BAR, O&S, APGS, RAM, RSP (OJS) | Ativas |
| RAP e RAE (páginas iniciais na FGV; os avisos do OJS estão desativados nesses sites) | Ativas |
| Policy Sciences (página de atualizações da Springer) | Ativa |
| CAPES (editais), CNPq (chamadas abertas), DRI/UFV | Ativas |
| Sites oficiais de EnANPAD/EnAPG (ANPAD), SemeAd, CONSAD, CLAD, AOM, IRSPM, IPA, EGOS | Ativos (congressos) |
| RAC (ANPAD) | **Inativa**: o `robots.txt` do site proíbe acesso automatizado às páginas de avisos |
| Public Administration Review (Wiley), Public Management Review (Taylor & Francis), JPART (Oxford), Emerald | **Inativas**: os sites responderam HTTP 403 ao robô |
| Buscas autorizadas (PAR, PMR, RAC, JPART, dossiês em administração pública) | **Inativas** até configurar `BRAVE_SEARCH_API_KEY` |
| REMINGEP e SINAPs | Sem site oficial localizado; cadastre o endereço pelo painel quando houver |

Situações mudam com o tempo: um site pode liberar ou bloquear robôs. Revise a lista de falhas periodicamente.

## 4. Chamadas de periódicos: decisão automática

Para cada página candidata, o extrator identifica: título, tipo (dossiê, edição especial, *special issue*, *call for papers*, fluxo contínuo, capítulo, coletânea), datas de abertura e prazo (português, inglês e espanhol, inclusive prorrogações — "*extended deadline*", "prazo prorrogado"), idiomas, cobrança de taxa (APC), link de submissão, temas e aderência às linhas de pesquisa do PPGADM.

Uma chamada só é **confirmada** automaticamente quando **todas** as condições são atendidas:

1. a página está no site oficial do periódico ou da editora;
2. o texto caracteriza uma chamada aberta para submissão;
3. o periódico foi identificado;
4. há prazo de submissão escrito na página **com dia, mês e ano**, associado a um rótulo de prazo (datas de publicação ou de notificação não contam);
5. não há mais de um prazo candidato conflitante;
6. o prazo ainda não venceu.

Fluxo contínuo dispensa o prazo. Faltando qualquer condição, a chamada fica **Em verificação**, com os motivos listados para a equipe. Prazo vencido → **Encerrada**. Datas sem ano nunca são completadas por suposição; o campo fica "Não informado".

**Atualizações.** A mesma chamada é reconhecida pelo endereço normalizado. Se o prazo mudar (prorrogação), o portal atualiza o prazo, registra a alteração no histórico (valor antigo → novo, execução, data) e mostra a mudança de prazo na página pública da chamada. Campos editados pela equipe ficam travados e não são sobrescritos. Chamadas descartadas não voltam à fila.

## 5. Congressos

O robô lê o site oficial de cada congresso e procura, por proximidade com rótulos, as datas de submissão de trabalhos, divulgação de resultados, inscrições e realização do evento. Datas sem ano são ignoradas. Quando as datas encontradas diferem das cadastradas, o congresso vai para revisão com a lista de divergências; datas só entram no calendário depois que a equipe as aplica e o congresso fica **Confirmado**.

## 6. Editais e oportunidades

Editais variam muito de formato; por isso **tudo o que o robô encontra nessas fontes entra Em verificação** e só aparece no site após aprovação. O robô sugere o tipo (bolsa, sanduíche, mobilidade, auxílio para eventos, cooperação, financiamento…), o prazo (quando escrito com ano) e se é internacional. Em algumas páginas o título extraído é genérico (por exemplo, o nome do site) e precisa ser corrigido na revisão.

## 7. Metadados de periódicos

Os periódicos cadastrados são complementados por APIs abertas, com registro da fonte e da data de cada dado (proveniência):

- **OpenAlex** — editora, país, ISSNs, indicadores públicos;
- **DOAJ** — cobrança de APC, idiomas, licença;
- **Crossref** — título e editora pelo ISSN.

Campos preenchidos manualmente pela equipe nunca são sobrescritos. Configure `OPENALEX_MAILTO` (recomendado pela própria OpenAlex) para usar a fila de acesso educado.

<a id="ia"></a>
## 8. Assistência de IA (opcional)

Com `ANTHROPIC_API_KEY` configurada, páginas de chamadas também são lidas por um modelo Claude (Anthropic) para extrair tipo, prazo, abertura, idiomas, temas e um resumo em português. Salvaguardas:

- a IA **nunca é fonte única de dado factual**: cada data proposta precisa vir com uma citação literal da página, a citação precisa existir no texto oficial e a data precisa ser reencontrada nela pelo extrator por regras; caso contrário, é descartada e a chamada vai para revisão;
- resumos e temas são marcados como gerados por IA a partir do texto oficial;
- apenas o texto de páginas públicas é enviado — nenhum dado pessoal de usuários;
- modelo configurável em `ANTHROPIC_MODEL` (padrão `claude-opus-5-5`; um modelo menor, como `claude-haiku-5-5`, reduz o custo); `MONITOR_AI=off` desliga sem remover a chave; `npm run monitor -- --no-ai` executa uma vez sem IA.

Sem a chave, a extração usa somente regras — o portal funciona normalmente, com mais itens indo para revisão.

## 9. Busca autorizada na web (opcional)

Para revistas cujos sites bloqueiam robôs, o portal pode consultar a **API oficial do Brave Search** (`BRAVE_SEARCH_API_KEY`). Os resultados nunca são confirmados automaticamente: entram como "em verificação" para conferência humana no site oficial. A mesma chave habilita **Buscar na web** no painel. O portal não raspa páginas de resultados de buscadores.

<a id="classificacao"></a>
## 10. Classificação estimada da Área 27

### Regras

As regras padrão reproduzem a **Ficha de Avaliação da Área 27 — Administração Pública e de Empresas, Ciências Contábeis e Turismo (CAPES, quadriênio 2025–2028)**, item 2.1, Quadro 1, e o Documento de Área (seção 2.2, Quadro 5):

| Nível | ABDC | ABS | JCR | SJR | SPELL |
|---|---|---|---|---|---|
| **MB** — Muito Bom (8 pts) | A e A* | ≥ 2 | Q1 | Q1 | — |
| **B** — Bom (4 pts) | B | 1 | Q2 | Q2 | 10% superiores |
| **R** — Regular (2 pts) | C | — | Q3 | Q3 | 30% seguintes |
| **F** — Fraco (1 pt) | — | — | Q4 | Q4 | 30% seguintes |

A regra de agregação é "melhor nível entre as bases". Onde o texto oficial não detalha casos-limite, o portal adota leituras explícitas, exibidas na página pública **Como a classificação estimada é calculada**:

- SPELL usa o fator de impacto de cinco anos sem autocitação; as faixas são calculadas pela posição do periódico na lista importada;
- periódico no décil superior do SPELL sem presença na SciELO Brasil recebe R; os 30% inferiores não recebem nível pelo SPELL;
- o ajuste SciELO Brasil (um nível acima, limitado a B) é aplicado à classificação obtida pelo SPELL; a opção de aplicá-lo a todas as bases pode ser ativada no painel se a coordenação da área orientar de outro modo;
- não há equivalência entre o antigo Qualis (A1–C) e os níveis MB/B/R/F. As regras ficam no banco como JSON validado, editáveis pela administração geral em **Classificação e listas**, com versões: quando a CAPES publicar novas diretrizes, crie uma nova versão em vez de alterar a anterior. Cada classificação calculada registra a versão de regras e as listas usadas.

### Listas de indicadores

O portal **não inclui** as listas ABDC, ABS (Chartered ABS), JCR, SJR, SPELL ou SciELO: elas têm licenças próprias e mudam a cada edição. A equipe importa arquivos CSV obtidos legalmente (painel ou `npm run indicators:import`), informando base, ano de referência e link de origem. Os periódicos são associados por ISSN/e-ISSN (ou título). Sem listas ativas, todos aparecem como **NC — sem classificação verificada**, e o site explica o motivo.

### Como o resultado é apresentado

- Sempre como **"classificação estimada"**, com a observação de que não substitui a avaliação oficial da CAPES;
- com a base e o ano que originaram o nível e a versão das regras;
- "NC" quando nenhuma lista importada contém o periódico — nunca um nível presumido.

## 11. Diagnóstico de problemas

| Sintoma | Verifique |
|---|---|
| Nenhuma execução "Agendada" no painel | Agendador configurado? `CRON_SECRET` igual nos dois lados? `/api/health` mostra `"monitoramento": "atrasado"`? Workflow do GitHub desativado por inatividade? |
| Execuções "Concluída com erros" | Tabela de falhas: robots.txt e HTTP 403 → desative a fonte; 404 → o endereço mudou; tempo esgotado → site lento (tente outra vez) |
| Execuções interrompidas | Limite de duração da hospedagem: reduza `CRON_TIME_BUDGET_MS` ou use o modo direto do GitHub Actions |
| Muitas chamadas em verificação | Normal sem IA; páginas sem prazo com ano. Revise e corrija; considere ativar a IA |
| Chamada com prazo errado | Corrija na revisão (o campo fica travado) e verifique o trecho de evidência |
| Testar uma página sem gravar | `npm run monitor:test-url -- <endereço> [--text]` |
