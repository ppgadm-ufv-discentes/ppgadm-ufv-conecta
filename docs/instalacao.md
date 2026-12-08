# Instalação para desenvolvimento

Este guia prepara o portal no seu computador para desenvolver, testar ou conhecer o sistema. Para colocar o portal no ar, veja [hospedagem.md](hospedagem.md).

## 1. Requisitos

- **Node.js 20.18 ou superior** (recomendado: 22 LTS) — <https://nodejs.org>.
  Sem permissão de administrador no computador? Baixe a versão "Windows Binary (.zip)" ou o `.tar.xz` do Linux/macOS, descompacte em uma pasta (por exemplo `.tools/node`, já ignorada pelo Git) e coloque essa pasta no início do `PATH` da sessão do terminal.
- **Git** (para clonar e versionar).
- Não é preciso instalar PostgreSQL: em desenvolvimento o portal usa o **PGlite**, um PostgreSQL embutido que grava em `./data/pglite`.

## 2. Primeira execução

```bash
git clone <endereço-do-repositório> ppgadm-ufv-conecta
cd ppgadm-ufv-conecta
npm install
npm run db:setup        # migrações + carga inicial com dados reais (fontes, periódicos, congressos, linhas)
npm run dev             # http://localhost:3000
```

`db:setup` é idempotente: pode ser executado de novo sem duplicar registros.

### Dados demonstrativos (opcional)

```bash
npm run db:seed:demo
```

Insere eventos, defesas, comissões e notícias **fictícios**, todos com o selo "Demonstrativo", e uma conta local de teste. A senha dessa conta é gravada em `data/credenciais-demo.txt` (pasta ignorada pelo Git). Para remover tudo depois: `npm run db:clear-demo` ou **Painel › Configurações › Remover dados demonstrativos**.

### Conta de administração real

```bash
npm run admin:create -- --email voce@ufv.br --name "Seu Nome"
```

A senha provisória aparece uma única vez no terminal e a troca é exigida no primeiro acesso. Perfis disponíveis em `--role`: `admin`, `secretaria`, `representacao`, `comissao`, `colaborador`.

## 3. Variáveis de ambiente

Sem nenhum arquivo `.env`, o portal funciona localmente com valores padrão (PGlite em `./data/pglite`, endereço `http://localhost:3000`). Para testar o agendador, o e-mail ou a IA, copie `.env.example` para `.env.local` e preencha somente o que for usar. A descrição de cada variável está no próprio `.env.example` e em [hospedagem.md](hospedagem.md#variaveis).

Para testar o agendador localmente:

```bash
# .env.local
CRON_SECRET=<valor aleatório com 16+ caracteres>
```

```bash
curl -X POST -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/tick
```

A resposta informa se havia horário pendente (6h, 12h ou 18h de Brasília) e o resumo da execução. Fora desses horários a resposta é `"ignorada"`, como esperado.

## 4. Testes

```bash
npm run typecheck   # verificação de tipos
npm test            # testes automatizados (Vitest)
```

Os testes usam um PostgreSQL em memória e rede simulada; não acessam sites reais. Cobrem: fuso de Brasília, agenda 6h/12h/18h, robots.txt, extração de prazos (português, inglês, espanhol), regra de decisão do radar, classificação da Área 27, calendário ICS/Google, permissões, monitoramento (deduplicação, prorrogação de prazo, bloqueio por robots.txt, execução simultânea), congressos, conversão de sugestões, retenção de dados (LGPD), remoção de dados demonstrativos, backup e restauração, e o envio do boletim sem duplicidade.

Para testar a extração com uma página real, sem gravar nada no banco:

```bash
npm run monitor:test-url -- https://revista.exemplo.br/index.php/rev/announcement/view/10
npm run monitor:test-url -- https://congresso.exemplo.org --congress
```

## 5. Problemas comuns

| Sintoma | Causa provável e solução |
|---|---|
| Erro ao abrir o banco PGlite / banco travado | O PGlite aceita um único processo por vez. Feche outro `npm run dev` ou script que esteja usando `./data/pglite`. |
| Página 404 logo depois de salvar um arquivo | Recompilação do modo de desenvolvimento; recarregue a página. Não ocorre em produção. |
| Primeiro acesso a cada página demora | O modo de desenvolvimento compila sob demanda. Em produção (`npm run build && npm start`) as páginas respondem rapidamente. |
| `/api/cron/tick` responde 503 | `CRON_SECRET` ausente ou com menos de 16 caracteres. |
| Login bloqueado | Cinco tentativas erradas em 15 minutos bloqueiam o e-mail por 15 minutos. Aguarde ou redefina a senha com `npm run admin:create`. |

## 6. Estrutura de pastas

Resumo em [arquitetura.md](arquitetura.md#estrutura).
