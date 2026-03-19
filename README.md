# VISTA Control Tower (`vista-app`)

Aplicacao interna em `Next.js + Tailwind + TypeScript` para planejamento operacional dos pedidos VISTA.

## Fase 1 + Fase 2 implementadas

- Dashboard, Kanban, Lista, Bloqueios e Planejamento por Tecnologia
- Drag and drop com reordenacao de fila persistida
- Ajuste manual de prazo com historico
- Gestao de bloqueio com motivo obrigatorio
- Busca global e filtros operacionais completos
- Drawer de detalhes com itens do pedido e historico
- API `GET/PUT /api/orders`
- API `GET/PUT /api/settings`
- Persistencia em arquivo local `data/orders.json`
- Persistencia de regras em `data/settings.json`
- Perfis de acesso na UI: `Operacao`, `Time VISTA`, `Lideranca`
- Fonte de dados por ambiente: `DATA_SOURCE_KIND=file|sheets` (default: `file`)

## Como rodar

```bash
cd /Users/macbookair/Documents/projeto_vista/vista-app
PATH="/Users/macbookair/Documents/projeto_vista/.tools/node/bin:$PATH" npm run dev
```

## Validacao local

```bash
cd /Users/macbookair/Documents/projeto_vista/vista-app
PATH="/Users/macbookair/Documents/projeto_vista/.tools/node/bin:$PATH" npm run lint
PATH="/Users/macbookair/Documents/projeto_vista/.tools/node/bin:$PATH" npx next build --webpack
```
