# PPGADM UFV Conecta

Portal de integração acadêmica e científica da comunidade do Programa de Pós-Graduação em Administração da Universidade Federal de Viçosa (PPGADM/UFV).

> **Iniciativa da representação discente.** O portal não é um canal oficial da UFV nem do PPGADM enquanto não houver aprovação institucional. Informações oficiais: <https://posadministracao.ufv.br>.

## O que o portal faz

| Área | Funcionalidades |
|---|---|
| **Página inicial** | Próximas atividades e prazos em 7, 15 e 30 dias; atalhos para radar, defesas, congressos e editais |
| **Calendário integrado** | Visões mês, semana, ano e lista; 13 categorias; filtros por categoria e palavra-chave (salvos no endereço, para compartilhar); exportação ICS e assinatura por URL; Google Agenda; contagem regressiva; PDF mensal |
| **Radar científico** | Chamadas de periódicos verificadas automaticamente 3 vezes ao dia (6h, 12h e 18h de Brasília), com filtros por área, linha de pesquisa, classificação estimada, idioma, prazo, abrangência e taxa |
| **Classificação estimada (Área 27)** | Níveis MB, B, R e F calculados pelas regras da Ficha de Avaliação 2025–2028 a partir de listas importadas (ABDC, ABS, JCR, SJR, SPELL, SciELO); sempre identificada como **estimativa**, nunca como classificação oficial; regras editáveis e versionadas no painel |
| **Congressos** | Monitoramento dos sites oficiais; datas só entram no calendário quando confirmadas |
| **Defesas e qualificações** | Bancas aprovadas no painel entram automaticamente no calendário |
| **Formação discente** | Cursos, oficinas e o projeto *II Teorias em Debate* |
| **Laboratórios, grupos, editais, internacionalização** | Páginas próprias, alimentadas pelo painel e pelo monitoramento de CAPES, CNPq e DRI/UFV |
| **Representação discente** | Comissões com descrição, composição, atividades e calendário próprio |
| **Sugestões da comunidade** | Formulário "Sugerir atividade ou oportunidade"; **nada é publicado sem aprovação** |
| **Boletim "PPGADM em Agenda"** | Edições semanal e mensal geradas automaticamente; envio só com serviço de e-mail configurado e inscrição confirmada (dupla confirmação) |
| **Painel administrativo** | 5 perfis de acesso, cadastro de conteúdo, validação de sugestões, revisão do radar, fontes, execuções e erros do monitoramento, busca manual, exportação, auditoria, indicadores |

## Tecnologia

Next.js 15 (App Router, TypeScript) · PostgreSQL (Drizzle ORM; PGlite embutido para desenvolvimento) · tarefas agendadas executadas no servidor, disparadas por agendador externo (GitHub Actions, cron-job.org ou contêiner próprio). Justificativa da arquitetura em [docs/arquitetura.md](docs/arquitetura.md).

## Início rápido (desenvolvimento)

Requisitos: Node.js 20.18 ou superior. Não é preciso instalar PostgreSQL: o modo de desenvolvimento usa PGlite, gravado em `./data/pglite`.

```bash
npm install
npm run db:setup          # cria as tabelas e carrega os dados reais iniciais (fontes, periódicos, congressos)
npm run db:seed:demo      # opcional: dados DEMONSTRATIVOS marcados e uma conta local de teste
npm run dev               # http://localhost:3000
```

A senha da conta demonstrativa é gravada em `data/credenciais-demo.txt` (fora do controle de versão). Para criar uma conta real:

```bash
npm run admin:create -- --email voce@ufv.br --name "Seu Nome"
```

Passo a passo completo em [docs/instalacao.md](docs/instalacao.md).

## Documentação

| Documento | Para quem | Conteúdo |
|---|---|---|
| [Instalação](docs/instalacao.md) | Quem vai desenvolver | Ambiente local, comandos, testes |
| [Publicação e hospedagem](docs/hospedagem.md) | Quem vai colocar no ar | Opções gratuitas, variáveis de ambiente, agendador, domínio, backups e restauração |
| [Manual de administração](docs/manual-administracao.md) | Representação discente, secretaria, comissões | Rotina do painel, perfis, revisão, boletim, passagem de gestão |
| [Monitoramento e classificação](docs/monitoramento.md) | Quem cuida do radar | Como as buscas funcionam, fontes, regras de decisão, IA, listas de indicadores |
| [Arquitetura](docs/arquitetura.md) | Quem vai manter o código | Estrutura, banco de dados, segurança, acessibilidade, testes |
| [Custos](docs/custos.md) | Gestão | Estimativa mensal por cenário |
| [Privacidade e LGPD](docs/privacidade-lgpd.md) | Gestão e equipe | Dados tratados, bases legais, retenção, direitos dos titulares |

## Comandos

| Comando | Função |
|---|---|
| `npm run dev` / `build` / `start` | Desenvolvimento, compilação e execução em produção |
| `npm test` / `npm run typecheck` | Testes automatizados e verificação de tipos |
| `npm run db:migrate` / `db:seed` / `db:setup` | Migrações e carga inicial (idempotente) |
| `npm run db:seed:demo` / `db:clear-demo` | Inserir / remover dados demonstrativos |
| `npm run admin:create -- --email … --name …` | Criar conta ou redefinir senha (senha provisória exibida uma vez) |
| `npm run monitor` | Verificar todas as fontes ativas agora |
| `npm run monitor:tick` | Executar somente se houver horário programado pendente |
| `npm run monitor:source -- <id>` | Verificar uma única fonte |
| `npm run monitor:test-url -- <url> [--congress] [--text]` | Testar a extração de uma página sem gravar nada |
| `npm run monitor:report` | Resumo das últimas execuções |
| `npm run newsletter -- --period semanal [--send]` | Gerar (e enviar) o boletim |
| `npm run indicators:import -- --base SJR --year 2024 --file …` | Importar lista de indicadores pela linha de comando |
| `npm run backup -- --out arquivo.json [--with-secrets]` / `npm run restore -- arquivo.json [--replace]` | Backup e restauração em JSON |

## Situação e limitações conhecidas

O portal é funcional, mas depende de configurações externas para operar por completo. As limitações estão descritas com franqueza em cada documento; as principais:

- **Agendador externo obrigatório.** As buscas rodam no servidor, mas alguém precisa "bater à porta" a cada hora (GitHub Actions, cron-job.org ou o contêiner `agendador`). Sem isso, nada é verificado. Ver [hospedagem](docs/hospedagem.md#agendador).
- **Classificação sem listas = "sem classificação verificada".** O portal não inclui as listas ABDC, ABS, JCR, SJR, SPELL ou SciELO (direitos de uso e atualização anual). Enquanto não forem importadas pelo painel, os periódicos aparecem como NC.
- **Fontes que bloqueiam robôs ficam desativadas.** Sites que proíbem acesso automatizado (robots.txt) ou respondem 403 não são contornados; essas revistas dependem de busca autorizada (API) ou de cadastro manual.
- **E-mail e IA são opcionais.** Sem serviço de e-mail, o boletim é apenas publicado no site. Sem chave da API da Anthropic, a extração usa somente regras.

## Licença

Código sob licença MIT. As logomarcas do PPGADM e da UFV pertencem às respectivas instituições e são usadas sem alteração.
