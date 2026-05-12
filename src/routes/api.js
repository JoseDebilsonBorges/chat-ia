import { Router } from 'express';
import { randomUUID } from 'node:crypto';

export function createApiRouter({ db, whatsapp }) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ ok: true, time: new Date().toISOString() });
  });

  router.get('/summary', (req, res) => {
    res.json({
      empresas: db.all('empresas').length,
      clientes: db.all('clientes').length,
      conversas: db.all('conversas').length,
      pedidos: db.all('pedidos').length,
      agendamentos: db.all('agendamentos').length,
      whatsapp: whatsapp.getStatus()
    });
  });

  router.get('/data/:collection', (req, res) => {
    const allowed = ['empresas', 'clientes', 'conversas', 'mensagens', 'produtos', 'pedidos', 'itens_pedido', 'agendamentos', 'configuracoes_empresa'];
    if (!allowed.includes(req.params.collection)) return res.status(404).json({ error: 'Colecao nao encontrada' });
    res.json(db.all(req.params.collection));
  });

  router.post('/products', async (req, res) => {
    const company = db.firstCompany();
    const payload = {
      id: randomUUID(),
      empresa_id: company.id,
      nome: req.body.nome,
      descricao: req.body.descricao || '',
      preco: Number(req.body.preco || 0),
      tipo: req.body.tipo || 'produto',
      ativo: req.body.ativo !== false,
      created_at: new Date().toISOString()
    };
    if (!payload.nome) return res.status(400).json({ error: 'Nome e obrigatorio' });
    await db.write((data) => data.produtos.push(payload));
    res.status(201).json(payload);
  });

  router.patch('/products/:id', async (req, res) => {
    const updated = await db.write((data) => {
      const product = data.produtos.find((item) => item.id === req.params.id);
      if (!product) return null;
      Object.assign(product, {
        nome: req.body.nome ?? product.nome,
        descricao: req.body.descricao ?? product.descricao,
        preco: req.body.preco === undefined ? product.preco : Number(req.body.preco),
        tipo: req.body.tipo ?? product.tipo,
        ativo: req.body.ativo ?? product.ativo
      });
      return product;
    });
    if (!updated) return res.status(404).json({ error: 'Produto nao encontrado' });
    res.json(updated);
  });

  router.patch('/settings', async (req, res) => {
    const company = db.firstCompany();
    const updated = await db.write((data) => {
      const empresa = data.empresas.find((item) => item.id === company.id);
      const settings = data.configuracoes_empresa.find((item) => item.empresa_id === company.id);
      if (empresa) {
        empresa.nome = req.body.nome ?? empresa.nome;
        empresa.tipo_negocio = req.body.tipo_negocio ?? empresa.tipo_negocio;
        empresa.modo = req.body.modo === 'agendamento' ? 'agendamento' : req.body.modo === 'pedidos' ? 'pedidos' : empresa.modo;
      }
      if (settings) {
        settings.horario_atendimento = req.body.horario_atendimento ?? settings.horario_atendimento;
        settings.mensagem_inicial = req.body.mensagem_inicial ?? settings.mensagem_inicial;
        settings.atendimento_automatico = req.body.atendimento_automatico ?? settings.atendimento_automatico;
        settings.ai_provider = req.body.ai_provider ?? settings.ai_provider;
        settings.usar_ia_real = settings.ai_provider === 'openai';
        settings.openai_model = req.body.openai_model ?? settings.openai_model;
        settings.updated_at = new Date().toISOString();
      }
      return { empresa, settings };
    });
    res.json(updated);
  });

  router.post('/whatsapp/connect', async (req, res) => {
    if (req.body?.resetSession) {
      await whatsapp.clearSession();
    }
    const status = await whatsapp.connect();
    res.json(status);
  });

  router.post('/whatsapp/disconnect', async (req, res) => {
    const status = await whatsapp.disconnect();
    res.json(status);
  });

  router.get('/whatsapp/status', (req, res) => {
    res.json(whatsapp.getStatus());
  });

  router.get('/whatsapp/qr', (req, res) => {
    res.json(whatsapp.getQr());
  });

  router.post('/whatsapp/session/clear', async (req, res) => {
    const status = await whatsapp.clearSession();
    res.json(status);
  });

  return router;
}
