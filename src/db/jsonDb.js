import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { config } from '../config.js';

const now = () => new Date().toISOString();

const defaultData = () => {
  const empresaId = randomUUID();
  return {
    empresas: [
      {
        id: empresaId,
        nome: config.business.name,
        tipo_negocio: config.business.type,
        modo: config.business.mode,
        telefone_whatsapp: '+54 11 976001013',
        created_at: now()
      }
    ],
    configuracoes_empresa: [
      {
        id: randomUUID(),
        empresa_id: empresaId,
        horario_atendimento: config.business.hours,
        mensagem_inicial: config.business.welcomeMessage,
        atendimento_automatico: config.whatsapp.autoReplyEnabled,
        usar_ia_real: config.ai.provider === 'openai',
        ai_provider: config.ai.provider,
        openai_model: config.ai.model,
        created_at: now(),
        updated_at: now()
      }
    ],
    clientes: [],
    conversas: [],
    mensagens: [],
    produtos: [
      {
        id: randomUUID(),
        empresa_id: empresaId,
        nome: 'X-Burger',
        descricao: 'Hamburguer, queijo, alface e molho da casa',
        preco: 22.9,
        tipo: 'produto',
        ativo: true,
        created_at: now()
      },
      {
        id: randomUUID(),
        empresa_id: empresaId,
        nome: 'Pizza brotinho',
        descricao: 'Mussarela, tomate e oregano',
        preco: 29.9,
        tipo: 'produto',
        ativo: true,
        created_at: now()
      },
      {
        id: randomUUID(),
        empresa_id: empresaId,
        nome: 'Corte masculino',
        descricao: 'Servico para modo agendamento',
        preco: 35,
        tipo: 'servico',
        ativo: true,
        created_at: now()
      },
      {
        id: randomUUID(),
        empresa_id: empresaId,
        nome: 'Manicure',
        descricao: 'Servico para modo agendamento',
        preco: 40,
        tipo: 'servico',
        ativo: true,
        created_at: now()
      }
    ],
    pedidos: [],
    itens_pedido: [],
    agendamentos: []
  };
};

class JsonDb {
  constructor() {
    this.filePath = path.resolve(config.dataDir, 'database.json');
    this.data = null;
    this.queue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      this.data = JSON.parse(raw);
    } catch {
      this.data = defaultData();
      await this.save();
    }
  }

  async save() {
    await fs.writeFile(this.filePath, JSON.stringify(this.data, null, 2));
  }

  async write(mutator) {
    this.queue = this.queue.then(async () => {
      const result = await mutator(this.data);
      await this.save();
      return result;
    });
    return this.queue;
  }

  all(collection) {
    return this.data[collection] || [];
  }

  firstCompany() {
    return this.data.empresas[0];
  }

  settings(empresaId = this.firstCompany().id) {
    return this.data.configuracoes_empresa.find((item) => item.empresa_id === empresaId);
  }

  async upsertClient({ empresa_id, telefone, nome, endereco }) {
    return this.write((data) => {
      let client = data.clientes.find((item) => item.empresa_id === empresa_id && item.telefone === telefone);
      if (!client) {
        client = { id: randomUUID(), empresa_id, telefone, nome: nome || '', endereco: endereco || '', created_at: now() };
        data.clientes.push(client);
      } else {
        if (nome) client.nome = nome;
        if (endereco) client.endereco = endereco;
      }
      return client;
    });
  }

  async getOrCreateConversation({ empresa_id, cliente_id, telefone }) {
    return this.write((data) => {
      let conversation = data.conversas.find(
        (item) => item.empresa_id === empresa_id && item.telefone === telefone && item.status === 'aberta'
      );
      if (!conversation) {
        conversation = {
          id: randomUUID(),
          empresa_id,
          cliente_id,
          telefone,
          status: 'aberta',
          contexto: {},
          created_at: now(),
          updated_at: now()
        };
        data.conversas.push(conversation);
      }
      return conversation;
    });
  }

  async addMessage({ empresa_id, conversa_id, cliente_id, direcao, texto, raw }) {
    return this.write((data) => {
      const message = {
        id: randomUUID(),
        empresa_id,
        conversa_id,
        cliente_id,
        direcao,
        canal: 'whatsapp',
        texto,
        raw: raw || null,
        created_at: now()
      };
      data.mensagens.push(message);
      const conversation = data.conversas.find((item) => item.id === conversa_id);
      if (conversation) conversation.updated_at = now();
      return message;
    });
  }

  async updateConversationContext(conversaId, contexto) {
    return this.write((data) => {
      const conversation = data.conversas.find((item) => item.id === conversaId);
      if (conversation) {
        conversation.contexto = contexto;
        conversation.updated_at = now();
      }
      return conversation;
    });
  }

  async createOrder({ empresa_id, cliente_id, conversa_id, tipo_entrega, endereco_entrega, forma_pagamento, observacoes, items }) {
    return this.write((data) => {
      const total = items.reduce((sum, item) => sum + item.quantidade * item.preco_unitario, 0);
      const order = {
        id: randomUUID(),
        empresa_id,
        cliente_id,
        conversa_id,
        status: 'novo',
        tipo_entrega,
        endereco_entrega,
        forma_pagamento,
        observacoes,
        total,
        created_at: now()
      };
      data.pedidos.push(order);
      for (const item of items) {
        data.itens_pedido.push({
          id: randomUUID(),
          pedido_id: order.id,
          produto_id: item.produto_id || null,
          nome_produto: item.nome_produto,
          quantidade: item.quantidade,
          preco_unitario: item.preco_unitario,
          subtotal: item.quantidade * item.preco_unitario
        });
      }
      return order;
    });
  }

  async createAppointment({ empresa_id, cliente_id, conversa_id, servico, data_desejada, horario_desejado, observacoes }) {
    return this.write((data) => {
      const appointment = {
        id: randomUUID(),
        empresa_id,
        cliente_id,
        conversa_id,
        servico,
        data_desejada,
        horario_desejado,
        status: 'confirmado',
        observacoes: observacoes || '',
        google_calendar_event_id: '',
        created_at: now()
      };
      data.agendamentos.push(appointment);
      return appointment;
    });
  }
}

export const db = new JsonDb();
