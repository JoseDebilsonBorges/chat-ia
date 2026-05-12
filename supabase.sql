create extension if not exists "pgcrypto";

create table if not exists empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  tipo_negocio text not null default 'comercio',
  modo text not null check (modo in ('pedidos', 'agendamento')) default 'pedidos',
  telefone_whatsapp text,
  created_at timestamptz not null default now()
);

create table if not exists configuracoes_empresa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  horario_atendimento text,
  mensagem_inicial text,
  atendimento_automatico boolean not null default true,
  usar_ia_real boolean not null default false,
  ai_provider text not null default 'mock',
  openai_model text default 'gpt-4o-mini',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text,
  telefone text not null,
  endereco text,
  created_at timestamptz not null default now(),
  unique (empresa_id, telefone)
);

create table if not exists conversas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete set null,
  telefone text not null,
  status text not null default 'aberta',
  contexto jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists mensagens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  conversa_id uuid references conversas(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete set null,
  direcao text not null check (direcao in ('entrada', 'saida')),
  canal text not null default 'whatsapp',
  texto text not null,
  raw jsonb,
  created_at timestamptz not null default now()
);

create table if not exists produtos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  nome text not null,
  descricao text,
  preco numeric(12,2) not null default 0,
  tipo text not null default 'produto',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists pedidos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete set null,
  conversa_id uuid references conversas(id) on delete set null,
  status text not null check (status in ('novo', 'em_preparo', 'finalizado', 'cancelado')) default 'novo',
  tipo_entrega text,
  endereco_entrega text,
  forma_pagamento text,
  observacoes text,
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists itens_pedido (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references pedidos(id) on delete cascade,
  produto_id uuid references produtos(id) on delete set null,
  nome_produto text not null,
  quantidade integer not null default 1,
  preco_unitario numeric(12,2) not null default 0,
  subtotal numeric(12,2) not null default 0
);

create table if not exists agendamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas(id) on delete cascade,
  cliente_id uuid references clientes(id) on delete set null,
  conversa_id uuid references conversas(id) on delete set null,
  servico text not null,
  data_desejada text not null,
  horario_desejado text not null,
  status text not null default 'confirmado',
  observacoes text,
  google_calendar_event_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_clientes_empresa on clientes(empresa_id);
create index if not exists idx_conversas_empresa on conversas(empresa_id);
create index if not exists idx_mensagens_conversa on mensagens(conversa_id);
create index if not exists idx_pedidos_empresa_status on pedidos(empresa_id, status);
create index if not exists idx_agendamentos_empresa on agendamentos(empresa_id);
