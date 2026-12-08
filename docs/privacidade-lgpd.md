# Privacidade e LGPD

Guia para quem administra o portal. A versão para o público está na página **/privacidade** do site, que lê os prazos de retenção diretamente do código (`src/lib/retention.ts`) — se mudar um prazo, a página se atualiza sozinha.

> Este documento descreve o que o sistema faz. Ele não substitui orientação jurídica. Antes do lançamento oficial, peça ao encarregado de proteção de dados da UFV que revise as bases legais e o texto da página /privacidade.

## 1. Quem responde pelos dados

A representação discente do PPGADM/UFV, que mantém o portal. Defina `CONTACT_EMAIL` com um e-mail da representação (de preferência institucional, que passe de uma gestão para a outra): ele aparece na página /privacidade como canal para pedidos dos titulares.

## 2. Inventário de dados pessoais

| Tabela | Dados | Origem | Finalidade | Base legal indicada | Retenção automática |
|---|---|---|---|---|---|
| `suggestions` | Nome, e-mail, vínculo, conteúdo, hash do IP | Formulário "Sugerir" | Avaliar a sugestão, pedir esclarecimentos, conter abuso | Consentimento (caixa obrigatória no formulário) | Identificação anonimizada 365 dias após o envio, se a sugestão já foi analisada. Pendentes não são anonimizadas |
| `subscribers` | E-mail, nome opcional, interesses, frequência, data do consentimento | Formulário do boletim | Enviar o boletim | Consentimento com confirmação por e-mail (dupla confirmação) | Não confirmados: apagados em 7 dias. Cancelados: apagados 30 dias após o cancelamento |
| `users` | Nome, e-mail, perfil, hash da senha, último acesso | Cadastro pela administração | Controle de acesso ao painel | Legítimo interesse e segurança | Enquanto a pessoa exercer a função; desativar manualmente na saída (o painel não exclui contas, para preservar a auditoria) |
| `sessions` | Hash do token, usuário, validade | Login | Manter a sessão | Necessário ao serviço | Apagadas ao expirar (7 dias) ou ao sair |
| `login_attempts` | E-mail digitado, hash do IP, sucesso | Login | Bloquear tentativas de invasão | Legítimo interesse e segurança | 90 dias |
| `audit_log` | Usuário, ação, item alterado, detalhes | Ações no painel | Trilha de auditoria | Legítimo interesse e segurança | **Sem exclusão automática** — revisar a cada troca de gestão |
| `defenses`, `events`, `commissions`, `representatives` | Nomes de discentes, docentes, bancas e comissões; títulos e resumos | Cadastro pela equipe ou sugestão aprovada | Divulgação acadêmica de atividades públicas do programa | Interesse público da divulgação acadêmica (a validar com o encarregado da UFV) | Conteúdo editorial; arquivar ou excluir a pedido |

O que o portal **não** faz: não coleta dados sensíveis; não usa cookies no site público; não usa ferramentas de análise, rastreamento ou publicidade; não guarda IPs (somente um hash com `SESSION_SECRET`, que não permite recuperar o endereço); não vende nem cede dados.

A rotina de retenção roda automaticamente ao fim de cada execução do monitoramento (função `applyRetention`). Se o agendador parar, a retenção também para — mais um motivo para acompanhar o painel de monitoramento.

## 3. Operadores (quem processa dados em nome do portal)

| Serviço | Recebe dados pessoais? | Observação |
|---|---|---|
| Hospedagem (Vercel ou servidor da UFV) e banco (Neon, Supabase ou próprio) | Sim, todos os dados do banco | Verifique a região dos servidores e os termos de tratamento de dados do provedor |
| Envio de e-mail (Resend ou SMTP) | E-mail e nome de inscritos | Usado só para a confirmação da inscrição e para o boletim |
| GitHub Actions | Backups **criptografados** (AES-256), guardados como artefatos por 30 dias | Sem a `BACKUP_PASSPHRASE` o arquivo é ilegível |
| Computador de quem baixa exportações | O **backup completo baixado pelo painel e o gerado por `npm run backup` não são criptografados** (incluem e-mails de inscritos, sugestões e usuários, sem senhas) | Guarde em local protegido e apague depois do uso |
| API da Anthropic (IA, opcional) | Não. Recebe apenas o texto de páginas públicas de periódicos | — |
| Brave Search (opcional) | Não. Recebe apenas as consultas cadastradas nas fontes | — |
| OpenAlex, DOAJ, Crossref | Não. Recebem apenas ISSNs | — |

## 4. Atendendo pedidos de titulares (art. 18)

Responda em até 15 dias e registre o pedido (data, pedido, providência).

| Pedido | Como atender |
|---|---|
| **Boletim**: cancelar, mudar preferências | A própria pessoa faz pelos links de cada mensagem (`/boletim/cancelar` e `/boletim/preferencias`) |
| **Boletim**: acesso ou exclusão imediata | **Exportar** → "Inscritos no boletim" para consultar. Para excluir antes do prazo automático, use SQL: `delete from subscribers where email = '...';` |
| **Sugestão**: acesso, correção ou exclusão | **Sugestões** → abrir a sugestão. Para excluir, use o botão de exclusão da sugestão (o conteúdo já publicado a partir dela continua, como conteúdo editorial) |
| **Conteúdo publicado** (defesa, evento, comissão) | Editar ou arquivar o item no painel. Pedidos de retirada de nome devem ser atendidos, salvo quando a divulgação for obrigação do programa — na dúvida, consulte a coordenação |
| **Conta do painel** | **Usuários** → desativar. Se a pessoa pedir a exclusão, anonimize por SQL (`update users set name = '(removido)', email = 'removido-<id>@anonimizado.invalid', active = false where id = <id>;`) — os registros de auditoria continuam ligados ao número da conta, sem nome nem e-mail |
| **Portabilidade** | **Exportar** em CSV ou JSON o conjunto correspondente, filtrar as linhas da pessoa e enviar |

Exportações com dados pessoais só ficam disponíveis para o perfil de administração geral e são registradas na auditoria. Arquivos exportados devem ser apagados do computador depois do uso.

## 5. Incidentes de segurança

Exemplos: senha de administração vazada, banco exposto, backup e senha de backup juntos em local público, envio do boletim para a lista errada.

1. **Conter**: troque a senha afetada; se a suspeita envolver o servidor, troque `SESSION_SECRET` (encerra todas as sessões), `CRON_SECRET`, a senha do banco e as chaves de API; desative contas suspeitas.
2. **Avaliar**: use o registro de auditoria (**Auditoria** no painel) e os registros da hospedagem para entender o que foi acessado e de quem são os dados.
3. **Comunicar**: se o incidente puder causar risco ou dano relevante aos titulares, comunique a ANPD e as pessoas afetadas. A regulamentação da ANPD (Resolução CD/ANPD nº 15/2024) fixa prazo de 3 dias úteis — confira a regra vigente. Avise também a coordenação do programa e o encarregado da UFV.
4. **Registrar**: guarde o que aconteceu, o que foi feito e quando, mesmo que não tenha sido preciso comunicar.

## 6. Checklist da troca de gestão

- [ ] Desativar as contas de quem saiu e revisar perfis de quem fica.
- [ ] Transferir o acesso ao e-mail de contato, à hospedagem, ao banco, ao GitHub e ao serviço de e-mail; trocar as senhas desses serviços.
- [ ] Trocar a `BACKUP_PASSPHRASE` (backups antigos continuam abertos só com a senha antiga — guarde-a pelo tempo em que esses backups existirem).
- [ ] Revisar o registro de auditoria e decidir se registros antigos (de mais de 2 anos, por exemplo) devem ser apagados.
- [ ] Conferir se a rotina de retenção está rodando (execuções recentes no painel de monitoramento).
- [ ] Reler a página /privacidade e atualizar o que tiver mudado (provedores, contato).
