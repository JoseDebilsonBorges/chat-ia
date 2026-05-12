const state = {
  empresas: [],
  settings: [],
  clientes: [],
  conversas: [],
  mensagens: [],
  produtos: [],
  pedidos: [],
  itens: [],
  agendamentos: [],
  whatsapp: {},
  qrPolling: false
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const whatsappAdvice =
  'Teste com Node 20 LTS, internet sem VPN/proxy, limpe a sessão do WhatsApp no painel e rode npm install para atualizar as dependências.';
const statusLabels = {
  connected: 'conectado',
  connecting: 'conectando',
  disconnected: 'desconectado',
  reconnecting: 'reconectando',
  qr: 'aguardando QR Code',
  error: 'com erro'
};

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });
  if (!response.ok) throw new Error((await response.json()).error || 'Erro na API');
  return response.json();
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString('pt-BR') : '-';
}

function money(value) {
  return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function setTab(tab) {
  $$('.tab').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  $$('.view').forEach((view) => view.classList.toggle('active', view.id === tab));
  $('#pageTitle').textContent = $(`.tab[data-tab="${tab}"]`).textContent;
}

function renderRows(target, rows, emptyText) {
  target.innerHTML = rows.length ? rows.join('') : `<div class="item"><small>${emptyText}</small></div>`;
}

function render() {
  const company = state.empresas[0] || {};
  const settings = state.settings[0] || {};
  $('#companyLine').textContent = `${company.nome || 'Empresa'} - ${company.tipo_negocio || 'comércio'} - modo ${company.modo || 'pedidos'}`;
  $('#metricClientes').textContent = state.clientes.length;
  $('#metricConversas').textContent = state.conversas.length;
  $('#metricPedidos').textContent = state.pedidos.length;
  $('#metricAgendamentos').textContent = state.agendamentos.length;

  const badge = $('#waBadge');
  const status = state.whatsapp.status || 'desconectado';
  badge.textContent = `WhatsApp ${statusLabels[status] || status}`;
  badge.classList.toggle('connected', state.whatsapp.status === 'connected');

  const qrBox = $('#qrBox');
  if (state.whatsapp.qrDataUrl) {
    qrBox.innerHTML = `<img src="${state.whatsapp.qrDataUrl}" alt="QR Code WhatsApp" /><p>Escaneie pelo WhatsApp Business.</p>`;
  } else if (state.whatsapp.error) {
    qrBox.innerHTML = `<p class="error">Erro no WhatsApp: ${state.whatsapp.error}</p><p>${whatsappAdvice}</p>`;
  } else if (['connecting', 'reconnecting'].includes(status)) {
    qrBox.innerHTML = `<p>Gerando QR Code do WhatsApp...</p><small>Isso pode levar alguns segundos.</small>`;
  } else if (status === 'connected') {
    qrBox.innerHTML = '<p>WhatsApp conectado com sucesso.</p>';
  } else {
    qrBox.innerHTML = `<p>Status: ${statusLabels[status] || status}</p>`;
  }

  renderRows(
    $('#recentMessages'),
    state.mensagens
      .slice(-6)
      .reverse()
      .map((m) => `<div class="item"><strong>${m.direcao === 'entrada' ? 'Cliente' : 'IA'}</strong><br>${m.texto}<br><small>${formatDate(m.created_at)}</small></div>`),
    'Nenhuma mensagem ainda.'
  );

  renderRows(
    $('#recentOrders'),
    state.pedidos
      .slice(-5)
      .reverse()
      .map((p) => `<div class="item"><strong>${p.status}</strong> - ${money(p.total)}<br><small>${formatDate(p.created_at)}</small></div>`),
    'Nenhum pedido ainda.'
  );

  renderRows(
    $('#clientsList'),
    state.clientes.map((c) => `<div class="row"><strong>${c.nome || 'Sem nome'}</strong><span>${c.telefone}</span><span>${c.endereco || '-'}</span><small>${formatDate(c.created_at)}</small></div>`),
    'Nenhum cliente cadastrado.'
  );

  renderRows(
    $('#messagesList'),
    state.mensagens
      .slice()
      .reverse()
      .map((m) => `<div class="row"><strong>${m.direcao === 'entrada' ? 'Recebida' : 'Enviada'}</strong><span>${m.texto}</span><span>${m.canal}</span><small>${formatDate(m.created_at)}</small></div>`),
    'Nenhuma conversa ainda.'
  );

  renderRows(
    $('#ordersList'),
    state.pedidos
      .slice()
      .reverse()
      .map((p) => `<div class="row"><strong>${p.status}</strong><span>${p.tipo_entrega || '-'}</span><span>${money(p.total)}</span><small>${formatDate(p.created_at)}</small></div>`),
    'Nenhum pedido salvo.'
  );

  renderRows(
    $('#appointmentsList'),
    state.agendamentos
      .slice()
      .reverse()
      .map((a) => `<div class="row"><strong>${a.servico}</strong><span>${a.data_desejada}</span><span>${a.horario_desejado}</span><small>${a.status}</small></div>`),
    'Nenhum agendamento salvo.'
  );

  renderRows(
    $('#productsList'),
    state.produtos.map((p) => `<div class="row"><strong>${p.nome}</strong><span>${p.tipo === 'servico' ? 'serviço' : p.tipo}</span><span>${money(p.preco)}</span><small>${p.ativo ? 'ativo' : 'inativo'}</small></div>`),
    'Nenhum produto cadastrado.'
  );

  $('#settingsForm').nome.value = company.nome || '';
  $('#settingsForm').tipo_negocio.value = company.tipo_negocio || '';
  $('#settingsForm').modo.value = company.modo || 'pedidos';
  $('#settingsForm').horario_atendimento.value = settings.horario_atendimento || '';
  $('#settingsForm').mensagem_inicial.value = settings.mensagem_inicial || '';
  $('#settingsForm').ai_provider.value = settings.ai_provider || 'mock';
  $('#settingsForm').openai_model.value = settings.openai_model || 'gpt-4o-mini';
  $('#settingsForm').atendimento_automatico.checked = Boolean(settings.atendimento_automatico);
}

async function load() {
  const [empresas, settings, clientes, conversas, mensagens, produtos, pedidos, itens, agendamentos, whatsapp] = await Promise.all([
    api('/data/empresas'),
    api('/data/configuracoes_empresa'),
    api('/data/clientes'),
    api('/data/conversas'),
    api('/data/mensagens'),
    api('/data/produtos'),
    api('/data/pedidos'),
    api('/data/itens_pedido'),
    api('/data/agendamentos'),
    api('/whatsapp/status')
  ]);
  Object.assign(state, { empresas, settings, clientes, conversas, mensagens, produtos, pedidos, itens, agendamentos, whatsapp });
  render();
}

async function refreshQr() {
  state.whatsapp = await api('/whatsapp/qr');
  render();
  return state.whatsapp;
}

async function startQrPolling() {
  if (state.qrPolling) return;
  state.qrPolling = true;

  const maxAttempts = 80;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const whatsapp = await refreshQr();
    if (['connected', 'disconnected', 'error'].includes(whatsapp.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }

  state.qrPolling = false;
}

$$('.tab').forEach((button) => button.addEventListener('click', () => setTab(button.dataset.tab)));

$('#connectBtn').addEventListener('click', async () => {
  try {
    $('#connectBtn').disabled = true;
    state.whatsapp = await api('/whatsapp/connect', { method: 'POST' });
    render();
    startQrPolling();
  } catch (error) {
    state.whatsapp = { status: 'error', error: error.message };
    render();
  } finally {
    $('#connectBtn').disabled = false;
  }
});

$('#disconnectBtn').addEventListener('click', async () => {
  state.whatsapp = await api('/whatsapp/disconnect', { method: 'POST' });
  state.qrPolling = false;
  render();
});

$('#clearSessionBtn').addEventListener('click', async () => {
  try {
    $('#clearSessionBtn').disabled = true;
    state.qrPolling = false;
    state.whatsapp = await api('/whatsapp/session/clear', { method: 'POST' });
    render();
  } catch (error) {
    state.whatsapp = { status: 'error', error: error.message };
    render();
  } finally {
    $('#clearSessionBtn').disabled = false;
  }
});

$('#productForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  await api('/products', { method: 'POST', body: JSON.stringify(Object.fromEntries(form)) });
  event.currentTarget.reset();
  await load();
});

$('#settingsForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  await api('/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      nome: form.nome.value,
      tipo_negocio: form.tipo_negocio.value,
      modo: form.modo.value,
      horario_atendimento: form.horario_atendimento.value,
      mensagem_inicial: form.mensagem_inicial.value,
      ai_provider: form.ai_provider.value,
      openai_model: form.openai_model.value,
      atendimento_automatico: form.atendimento_automatico.checked
    })
  });
  await load();
});

load();
setInterval(load, 5000);
