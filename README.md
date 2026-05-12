# IA Atendente para WhatsApp Business

Projeto completo para testar localmente uma atendente virtual de WhatsApp Business usando QR Code, Node.js, Express, painel web e banco local JSON. Funciona de graça no modo teste, sem OpenAI e sem Supabase.

## O que vem pronto

- Conexao WhatsApp via QR Code com Baileys.
- Painel web em `http://localhost:3000`.
- Modo `pedidos` e modo `agendamento`.
- Banco local em `data/database.json`.
- Respostas simuladas gratuitas por padrao.
- OpenAI opcional via `.env`.
- SQL do Supabase em `supabase.sql`.
- Estrutura preparada para multiplas empresas.

## Instalar e rodar

Use Node.js 20 LTS. Baileys pode falhar em versoes muito novas do Node, como Node 24.

Se usa `nvm`:

```bash
nvm install 20
nvm use 20
```

```bash
npm install
npm run dev
```

Depois abra:

```text
http://localhost:3000
```

## Conectar o WhatsApp Business

1. Rode `npm run dev`.
2. Abra `http://localhost:3000`.
3. Entre na aba `WhatsApp`.
4. Clique em `Conectar WhatsApp`.
5. Escaneie o QR Code com o WhatsApp Business do numero `+54 11 976001013`.
6. No celular: WhatsApp Business > Aparelhos conectados > Conectar aparelho.

O QR Code tambem aparece no terminal.
O painel consulta `GET /api/whatsapp/qr` a cada poucos segundos ate o QR aparecer, conectar ou retornar erro.

Se aparecer `WebSocket Error ()`:

1. Confirme que esta usando Node.js 20 LTS.
2. Teste em uma internet sem VPN ou proxy.
3. Clique em `Limpar sessão` na aba WhatsApp e conecte novamente.
4. Rode `npm install` para garantir dependencias atualizadas.

## Testar de graca

O arquivo `.env.example` ja vem em modo:

```env
AI_PROVIDER=mock
BUSINESS_MODE=pedidos
```

Copie para `.env`:

```bash
copy .env.example .env
```

No modo `mock`, a IA segue fluxos guiados sem gastar API.

## Usar OpenAI depois

No `.env`:

```env
AI_PROVIDER=openai
OPENAI_API_KEY=sua_chave_aqui
OPENAI_MODEL=gpt-4o-mini
```

Se a OpenAI falhar, o sistema volta para uma resposta segura do modo teste.

## Modos de atendimento

Configure no painel em `Configuracoes` ou no `.env`:

```env
BUSINESS_MODE=pedidos
```

ou:

```env
BUSINESS_MODE=agendamento
```

### Modo pedidos

A assistente mostra produtos, coleta pedido, nome, entrega/retirada, endereco quando necessario, pagamento, confirma e salva em `pedidos`.

### Modo agendamento

A assistente coleta nome, servico, dia, horario, verifica conflitos simples e salva em `agendamentos`.

## Banco local

Os dados ficam em:

```text
data/database.json
```

As colecoes principais sao:

- `empresas`
- `clientes`
- `conversas`
- `mensagens`
- `produtos`
- `pedidos`
- `itens_pedido`
- `agendamentos`
- `configuracoes_empresa`

## Supabase

Quando quiser usar Supabase:

1. Crie um projeto no Supabase.
2. Abra SQL Editor.
3. Cole o conteudo de `supabase.sql`.
4. Execute.
5. Configure `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` no `.env`.

Esta primeira versao usa JSON local para simplificar o teste. O schema Supabase ja esta pronto para migracao.

## Publicar futuramente

### Render

1. Suba o projeto para o GitHub.
2. Crie um Web Service no Render.
3. Build command: `npm install`
4. Start command: `npm start`
5. Configure as variaveis do `.env`.
6. Use disco persistente para manter a sessao do WhatsApp e o banco local, ou migre para Supabase.

### Vercel

O painel pode ir para Vercel futuramente, mas o conector WhatsApp precisa de um processo Node persistente. Para producao, prefira Render, Railway, Fly.io, VPS ou a WhatsApp Cloud API oficial.

## Evolucao SaaS

A estrutura ja possui `empresa_id` nas entidades. Proximos passos naturais:

- autenticar usuarios do painel;
- separar empresas por login;
- migrar banco local para Supabase;
- usar WhatsApp Cloud API oficial;
- integrar Google Agenda;
- adicionar cobranca mensal;
- criar fila de mensagens e limites anti-spam.

## Aviso importante

Baileys e bibliotecas por QR Code usam WhatsApp Web nao oficial. Para testes e prototipo costuma ser pratico, mas para producao comercial a opcao recomendada e a WhatsApp Cloud API oficial da Meta.
