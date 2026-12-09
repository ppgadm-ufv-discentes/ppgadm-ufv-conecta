# Manual de administração

Guia para quem mantém o portal no dia a dia: representação discente, secretaria, responsáveis por comissões e colaboradores. Não é preciso saber programar.

Acesso: **Painel** (link no topo do site) ou `/entrar`.

## 1. Perfis de acesso

| O que pode fazer | Administração geral | Secretaria | Representação discente | Responsável por comissão | Colaborador |
|---|:-:|:-:|:-:|:-:|:-:|
| Criar rascunhos | ✔ | ✔ | ✔ | ✔ | ✔ |
| Publicar e excluir conteúdo | ✔ | ✔ | ✔ | só da própria comissão | — |
| Validar sugestões da comunidade | ✔ | ✔ | ✔ | — | — |
| Aprovar chamadas, congressos e editais encontrados pelo robô | ✔ | ✔ | ✔ | — | — |
| Executar buscas manuais | ✔ | ✔ | ✔ | — | — |
| Gerenciar fontes e horários do monitoramento | ✔ | — | ✔ | — | — |
| Importar listas de indicadores | ✔ | ✔ | ✔ | — | — |
| Editar regras de classificação | ✔ | — | — | — | — |
| Boletim e exportação de dados | ✔ | ✔ | ✔ | — | — |
| Usuários, categorias, configurações, auditoria | ✔ | — | — | — | — |

Dê a cada pessoa o menor perfil suficiente. Contas são pessoais: não compartilhe senhas.

## 2. Primeiro acesso e conta

- A senha provisória (criada no painel ou pelo comando `admin:create`) precisa ser trocada no primeiro acesso.
- Senha: no mínimo 10 caracteres, misturando letras e números ou símbolos. Frases longas são boas senhas.
- Cinco tentativas erradas em 15 minutos bloqueiam o login daquele e-mail por 15 minutos.
- A sessão dura 7 dias. Use **Sair** em computadores compartilhados.
- **Minha conta** permite trocar a senha a qualquer momento.

## 3. Rotina sugerida

| Frequência | Tarefa | Onde |
|---|---|---|
| 2–3 vezes por semana | Revisar sugestões pendentes | **Sugestões recebidas** |
| 2–3 vezes por semana | Revisar chamadas, congressos e editais "em verificação" (o número aparece no menu) | **Chamadas encontradas**, **Congressos**, **Editais e oportunidades** |
| Semanal | Conferir execuções e falhas do monitoramento | **Execuções e agenda** |
| Semanal | Cadastrar defesas aprovadas, cursos, reuniões | **Defesas e qualificações**, **Eventos e atividades** |
| A cada nova edição das listas | Importar listas de indicadores (ABDC, ABS, JCR, SJR, SPELL, SciELO) | **Classificação e listas** |
| Semestral | Revisar usuários ativos, testar uma restauração de backup, revisar textos de Sobre e Privacidade | **Usuários**, [hospedagem.md](hospedagem.md#backup) |

O painel inicial mostra os indicadores (chamadas abertas, congressos, atividades nos próximos 30 dias, prazos próximos, última execução) e **alertas de configuração** — resolva os alertas antes de divulgar o portal.

## 4. Conteúdo

### Eventos e atividades

**Eventos e atividades › Novo**. Campos obrigatórios: título, categoria e início (horário de Brasília). Informe "Não informado" deixando o campo vazio — o site exibe automaticamente "Não informado".

- **Situação**: *Rascunho* (só a equipe vê), *Publicado* (aparece no site, no calendário, no ICS e no boletim) ou *Cancelado* (continua visível, marcado como cancelado).
- **Formação discente**: escolha o tipo (palestra, minicurso, oficina, *II Teorias em Debate*…) para que o evento apareça em **Formação discente**.
- **Vínculos**: associe a uma comissão ou laboratório para que apareça na página deles.
- **Registro demonstrativo**: marque somente para dados fictícios; eles recebem o selo "Demonstrativo" e são apagados por **Configurações › Remover dados demonstrativos**.

### Defesas e qualificações

Cadastre com situação *Rascunho* até a banca ser aprovada pelo programa; ao mudar para *Aprovada*, a defesa entra automaticamente no calendário. Após a sessão, marque *Realizada*.

### Notícias, comissões, documentos, representantes, grupos e laboratórios

Mesma lógica: rascunho → publicado. Cada comissão tem descrição, composição, atividades e calendário próprio (eventos vinculados a ela). Responsáveis por comissão só editam a própria.

### Importar post do Instagram

**Conteúdo › Importar post do Instagram** traz para o portal o que o programa divulga no Instagram, sem precisar de acesso à conta do programa:

1. No Instagram, abra o post, toque em **Compartilhar › Copiar link** e cole o link no painel.
2. Copie a legenda inteira (com emojis) e cole no campo **Legenda do post**. Se souber, informe a **data do post**: ela serve para deduzir o ano quando a legenda traz só dia e mês.
3. Clique em **Ler legenda**. O painel mostra o tipo sugerido (atividade, banca, notícia ou edital), título, data, horário, local, modalidade e links, com o trecho da legenda de onde cada data saiu, e avisos do que conferir (ano deduzido, horário não encontrado, "link na bio" etc.).
4. Clique no tipo de registro desejado: o formulário abre já preenchido, com o link do post nos links relacionados (ou como convite, no caso de bancas). Confira tudo no post e salve como rascunho ou publique.

O portal não acessa o Instagram nem copia imagens: só lê o texto colado. Se o mesmo post já tiver sido usado em algum registro, o painel avisa antes. Em atividades de dia inteiro com vários dias, o término fica às 00:00 do dia seguinte ao último dia (é assim que o calendário entende o último dia).

### Categorias do calendário e linhas de pesquisa

Somente a administração geral. O identificador de uma categoria não muda depois de criado; use cores com bom contraste sobre fundo branco.

## 5. Sugestões da comunidade

Nada enviado pelo formulário **Sugerir atividade ou oportunidade** aparece no site sem aprovação.

1. Abra a sugestão em **Sugestões recebidas** e confira as informações **na fonte oficial**.
2. **Criar registro a partir da sugestão** abre o formulário certo (evento, defesa, congresso, chamada, edital, notícia) já preenchido. Complete, escolha a situação e salve: a sugestão é marcada como *Aprovada* e ganha o link "Abrir registro".
3. Se a informação já existe no site: **Marcar como aprovada (já publicada)**.
4. Se não for publicada: **Rejeitar**, com uma observação interna (ex.: duplicada, fora do escopo).
5. **Responder a quem enviou** abre seu programa de e-mail.
6. **Excluir definitivamente** atende pedidos de exclusão de dados pessoais (LGPD) ou mensagens indevidas.

Nome e e-mail de quem envia são visíveis apenas para a equipe e são anonimizados automaticamente após 12 meses.

## 6. Radar científico (chamadas de periódicos)

O robô verifica as fontes nos horários programados. Cada chamada encontrada recebe uma situação:

| Situação | Significado | Aparece no site? |
|---|---|---|
| **Confirmada** | Encontrada no site oficial, com prazo de submissão (dia, mês e ano) escrito na página, um único prazo, periódico identificado e texto que caracteriza chamada — ou fluxo contínuo | Sim, no radar e no calendário |
| **Em verificação** | Falta alguma evidência; os motivos aparecem na página de revisão | Não |
| **Encerrada** | Prazo vencido | Não na lista de abertas |
| **Arquivada** | Retirada pela equipe | Não |
| **Descartada** | Não é chamada válida; o robô não a sugere de novo | Não |

Para revisar: **Chamadas encontradas** › abra o item. A página mostra o link de origem, se é site oficial, o trecho do texto onde o prazo foi encontrado e o histórico de alterações.

- **Corrija os campos** (título, periódico, tipo, prazo, idiomas, taxa, áreas) e salve. Campos alterados pela equipe ficam **travados**: o robô não os sobrescreve nas próximas verificações.
- Preencha o **prazo** somente se ele estiver escrito na página oficial, com o ano.
- **Confirmar e publicar** exige prazo (exceto fluxo contínuo). **Descartar** impede que a mesma página volte à fila.
- Prorrogações são detectadas automaticamente: o prazo é atualizado e a alteração fica no histórico.

**Busca manual** (**Execuções e agenda › Busca manual**): cole o endereço de uma chamada para ver o que o robô extrai; marque "Registrar" para mandá-la à fila de revisão. Com a chave da API de busca configurada, também é possível pesquisar na web pelo painel.

## 7. Congressos e editais

- **Congressos**: o robô lê o site oficial de cada congresso cadastrado e compara datas (submissão, resultados, inscrições, realização). Datas novas ou diferentes das cadastradas ficam *Em verificação*; na página do congresso, marque as datas conferidas e use **Aplicar datas selecionadas**. Só congressos *Confirmados* têm datas no calendário.
- **Editais e oportunidades** (CAPES, CNPq, DRI/UFV e outras fontes): tudo o que o robô encontra entra *Em verificação*. Corrija o título e o tipo, confira o prazo no edital e publique. Itens publicados aparecem em **Editais e bolsas** ou **Internacionalização** e, com prazo, no calendário.

## 8. Monitoramento

**Execuções e agenda** mostra:

- se as buscas estão ativas, os próximos horários e se há execução em andamento;
- se o agendador externo está configurado (chave `CRON_SECRET`), se a IA e a busca na web estão ativas;
- as execuções recentes (origem: agendada ou manual; fontes, itens, novos, atualizados, falhas);
- as falhas dos últimos 30 dias, com o tipo (robots.txt, HTTP 403/404, tempo esgotado, erro de leitura).

Ações: **Executar agora** (todas as fontes ativas; leva alguns minutos e continua em segundo plano), **Salvar agenda** (horários de Brasília; padrão 6h, 12h e 18h — mais horários significam mais acessos aos sites monitorados).

**Fontes**: cadastre páginas de avisos de revistas OJS, feeds RSS, páginas HTML, sites de congressos, páginas de editais e consultas de busca. Marque "site oficial" apenas para o domínio oficial do periódico, da editora ou do órgão — só fontes oficiais podem confirmar chamadas automaticamente. Detalhes em [monitoramento.md](monitoramento.md#fontes).

Quando uma fonte falha três vezes seguidas, a equipe recebe um aviso (se o e-mail estiver configurado). Se o site bloquear robôs (robots.txt ou HTTP 403), **desative a fonte**: o portal não contorna bloqueios. Use, nesses casos, a busca autorizada por API ou o cadastro manual.

## 9. Classificação estimada (Área 27)

**Classificação e listas** permite:

1. **Importar listas de indicadores** (CSV): escolha a base (ABDC, ABS, JCR, SJR, SPELL, SciELO), o ano de referência e o link de origem, envie o arquivo e associe as colunas (ISSN, título, valor). O arquivo é processado no navegador e enviado em lotes. Use apenas arquivos obtidos legalmente, respeitando a licença de cada base.
2. **Ativar** a importação: periódicos passam a ter classificação estimada (MB, B, R, F). Sem nenhuma lista ativa, todos aparecem como **NC — sem classificação verificada**.
3. **Regras**: a administração geral pode criar uma nova versão das regras quando a CAPES alterar a Ficha de Avaliação. Versões antigas ficam guardadas e cada classificação registra a versão usada.
4. **Recalcular** após importar listas ou mudar regras.

O site sempre apresenta o resultado como **estimativa** baseada nas regras da Ficha de Avaliação da Área 27 (2025–2028), nunca como classificação oficial. Detalhes em [monitoramento.md](monitoramento.md#classificacao).

## 10. Boletim "PPGADM em Agenda"

- Inscrição pública em **Boletim**, com confirmação por e-mail (dupla confirmação), escolha de periodicidade (semanal ou mensal) e de interesses (áreas, categorias, linhas). Cancelamento com um clique em cada e-mail.
- **Gerar prévia semanal / mensal**: cria a edição só para conferência (não aparece no site). Abra-a pelo assunto, na tabela de edições.
- **Teste para mim**: manda a edição apenas para o seu e-mail (aparece quando o e-mail está configurado).
- **Enviar edição semanal / mensal agora**: gera e envia aos inscritos confirmados da periodicidade escolhida, após confirmação. Quem já recebeu nas últimas 20 horas é pulado.
- O agendador envia automaticamente a edição semanal (segundas, 7h) e a mensal (dia 1º, 7h).
- Sem serviço de e-mail configurado, as edições são publicadas no arquivo do site com a observação "envio desativado".

## 11. Usuários

**Usuários › Novo**: informe nome, e-mail e perfil. A senha provisória aparece **uma única vez** — entregue-a à pessoa por um canal seguro. Para redefinir, use **Redefinir senha**. Desative contas de quem deixou a função (o histórico de auditoria é mantido). O sistema impede desativar o último administrador.

## 12. Exportar dados e auditoria

- **Exportar e backup**: CSV ou JSON por conjunto (eventos, defesas, chamadas, periódicos com classificação estimada, congressos, oportunidades). Sugestões e inscritos do boletim contêm dados pessoais e só podem ser exportados pela administração geral — guarde esses arquivos com cuidado e apague-os quando não forem mais necessários. O backup completo (sem senhas) também está nesta página.
- **Registro de auditoria**: quem fez o quê e quando (logins, publicações, exclusões, exportações, alterações de usuários), com filtros por pessoa e área.

## 13. Configurações e dados demonstrativos

**Configurações** lista o que está configurado (sem mostrar valores secretos) e permite **remover todos os dados demonstrativos** (digite REMOVER para confirmar). A conta demonstrativa só é removida quando já existe outra conta de administração ativa.

## 14. Passagem de gestão entre representações

Ao fim de cada mandato:

1. Crie contas para a nova representação e confirme que alguém da nova equipe tem perfil de **administração geral**.
2. Transfira a propriedade das contas de serviço (GitHub, hospedagem, banco de dados, cron-job.org, e-mail, domínio) para o e-mail institucional da representação, nunca para e-mails pessoais.
3. Entregue a frase de criptografia dos backups (`BACKUP_PASSPHRASE`) por canal seguro.
4. Desative as contas de quem saiu.
5. Revise este manual, a página **Sobre** e a **Política de privacidade**.
6. Registre a passagem em uma notícia ou documento da representação, se desejar.

Mantenha uma lista (fora do portal) com onde cada serviço está hospedado e quem tem acesso.
