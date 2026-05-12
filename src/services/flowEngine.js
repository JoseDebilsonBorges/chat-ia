const normalize = (value = '') =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim();

const money = (value) => `R$ ${Number(value || 0).toFixed(2).replace('.', ',')}`;

function productMenu(products, mode) {
  const kind = mode === 'agendamento' ? 'servico' : 'produto';
  const available = products.filter((product) => product.ativo && (product.tipo === kind || product.tipo === 'produto'));
  if (!available.length) return 'Ainda não encontrei produtos/serviços cadastrados no painel.';
  return available.map((product, index) => `${index + 1}. ${product.nome} - ${money(product.preco)}`).join('\n');
}

function findProduct(message, products, mode) {
  const text = normalize(message);
  const number = Number.parseInt(text, 10);
  const kind = mode === 'agendamento' ? 'servico' : 'produto';
  const available = products.filter((product) => product.ativo && (product.tipo === kind || product.tipo === 'produto'));
  if (Number.isFinite(number) && available[number - 1]) return available[number - 1];
  return available.find((product) => text.includes(normalize(product.nome)));
}

export async function handleFlow({ db, company, settings, conversation, client, message }) {
  const text = message.trim();
  const context = conversation.contexto || {};
  const products = db.all('produtos').filter((item) => item.empresa_id === company.id);
  const lower = normalize(text);

  if (['cancelar', 'recomecar', 'reiniciar'].includes(lower)) {
    await db.updateConversationContext(conversation.id, {});
    return `Claro, vamos começar de novo 😊\n\nPosso te ajudar com ${company.modo === 'pedidos' ? 'um pedido' : 'um agendamento'}?`;
  }

  if (company.modo === 'agendamento') {
    return handleAppointmentFlow({ db, company, settings, conversation, client, text, context, products });
  }

  return handleOrderFlow({ db, company, settings, conversation, client, text, context, products });
}

async function handleOrderFlow({ db, company, settings, conversation, client, text, context, products }) {
  const step = context.step || 'inicio';

  if (step === 'inicio') {
    await db.updateConversationContext(conversation.id, { step: 'escolhendo_produto' });
    return `${settings.mensagem_inicial}\n\nAqui está nosso cardápio:\n${productMenu(products, 'pedidos')}\n\nPode me mandar o número ou o nome do item que você quer pedir.`;
  }

  if (step === 'escolhendo_produto') {
    const product = findProduct(text, products, 'pedidos');
    if (!product) return `Não encontrei esse item aqui. Pode me mandar o número ou o nome dele?\n\n${productMenu(products, 'pedidos')}`;
    await db.updateConversationContext(conversation.id, {
      step: 'pedindo_nome',
      item: { produto_id: product.id, nome_produto: product.nome, preco_unitario: product.preco, quantidade: 1 }
    });
    return `Perfeito, anotei: ${product.nome}. Qual é o seu nome?`;
  }

  if (step === 'pedindo_nome') {
    await db.upsertClient({ empresa_id: company.id, telefone: client.telefone, nome: text });
    await db.updateConversationContext(conversation.id, { ...context, step: 'tipo_entrega', nome: text });
    return `Obrigada, ${text}! Vai ser entrega ou retirada?`;
  }

  if (step === 'tipo_entrega') {
    const delivery = normalize(text).includes('entrega');
    await db.updateConversationContext(conversation.id, { ...context, step: delivery ? 'pedindo_endereco' : 'pagamento', tipo_entrega: delivery ? 'entrega' : 'retirada' });
    return delivery ? 'Certo. Qual é o endereço para entrega?' : 'Combinado, retirada no local. Qual será a forma de pagamento?';
  }

  if (step === 'pedindo_endereco') {
    await db.upsertClient({ empresa_id: company.id, telefone: client.telefone, endereco: text });
    await db.updateConversationContext(conversation.id, { ...context, step: 'pagamento', endereco_entrega: text });
    return 'Perfeito. Qual será a forma de pagamento?';
  }

  if (step === 'pagamento') {
    await db.updateConversationContext(conversation.id, { ...context, step: 'confirmando', forma_pagamento: text });
    const item = context.item;
    return `Só para confirmar:\n\nPedido: ${item.nome_produto}\nTotal: ${money(item.preco_unitario)}\n${context.tipo_entrega === 'entrega' ? `Entrega: ${context.endereco_entrega}` : 'Retirada no local'}\nPagamento: ${text}\n\nEstá tudo certinho? Responda "sim" para finalizar.`;
  }

  if (step === 'confirmando') {
    if (!['sim', 'confirmo', 'ok', 'pode'].some((word) => normalize(text).includes(word))) {
      return 'Tudo bem. Se quiser alterar algo, responda "recomeçar" que eu refaço o pedido com você.';
    }
    const updatedClient = await db.upsertClient({ empresa_id: company.id, telefone: client.telefone, nome: context.nome, endereco: context.endereco_entrega });
    const item = context.item;
    const order = await db.createOrder({
      empresa_id: company.id,
      cliente_id: updatedClient.id,
      conversa_id: conversation.id,
      tipo_entrega: context.tipo_entrega,
      endereco_entrega: context.endereco_entrega || '',
      forma_pagamento: context.forma_pagamento,
      observacoes: '',
      items: [{ ...item, quantidade: 1 }]
    });
    await db.updateConversationContext(conversation.id, {});
    return `Pedido confirmado! 😊\nNúmero: ${order.id.slice(0, 8)}\nStatus: novo.\n\nObrigada, já deixei tudo registrado por aqui.`;
  }

  await db.updateConversationContext(conversation.id, {});
  return settings.mensagem_inicial;
}

async function handleAppointmentFlow({ db, company, settings, conversation, client, text, context, products }) {
  const step = context.step || 'inicio';

  if (step === 'inicio') {
    await db.updateConversationContext(conversation.id, { step: 'pedindo_nome' });
    return `${settings.mensagem_inicial}\n\nPara eu te ajudar com o agendamento, qual é o seu nome?`;
  }

  if (step === 'pedindo_nome') {
    await db.upsertClient({ empresa_id: company.id, telefone: client.telefone, nome: text });
    await db.updateConversationContext(conversation.id, { step: 'pedindo_servico', nome: text });
    return `Prazer, ${text}! Qual serviço você deseja?\n\n${productMenu(products, 'agendamento')}`;
  }

  if (step === 'pedindo_servico') {
    const service = findProduct(text, products, 'agendamento');
    const serviceName = service?.nome || text;
    await db.updateConversationContext(conversation.id, { ...context, step: 'pedindo_data', servico: serviceName });
    return `Certo: ${serviceName}. Qual dia voce prefere?`;
  }

  if (step === 'pedindo_data') {
    await db.updateConversationContext(conversation.id, { ...context, step: 'pedindo_horario', data_desejada: text });
    return 'E qual horario voce prefere?';
  }

  if (step === 'pedindo_horario') {
    const conflict = db
      .all('agendamentos')
      .find((item) => item.empresa_id === company.id && normalize(item.data_desejada) === normalize(context.data_desejada) && normalize(item.horario_desejado) === normalize(text));
    if (conflict) return 'Esse horário já está ocupado. Pode me dizer outro horário?';
    await db.updateConversationContext(conversation.id, { ...context, step: 'confirmando', horario_desejado: text });
    return `Só para confirmar:\n\nNome: ${context.nome}\nServiço: ${context.servico}\nDia: ${context.data_desejada}\nHorário: ${text}\n\nEstá certinho? Responda "sim" para confirmar o agendamento.`;
  }

  if (step === 'confirmando') {
    if (!['sim', 'confirmo', 'ok', 'pode'].some((word) => normalize(text).includes(word))) {
      return 'Sem problema. Responda "recomeçar" para escolher outro dia ou horário.';
    }
    const updatedClient = await db.upsertClient({ empresa_id: company.id, telefone: client.telefone, nome: context.nome });
    const appointment = await db.createAppointment({
      empresa_id: company.id,
      cliente_id: updatedClient.id,
      conversa_id: conversation.id,
      servico: context.servico,
      data_desejada: context.data_desejada,
      horario_desejado: context.horario_desejado
    });
    await db.updateConversationContext(conversation.id, {});
    return `Agendamento confirmado! 😊\nCódigo: ${appointment.id.slice(0, 8)}\n\nObrigada, já ficou salvo por aqui.`;
  }

  await db.updateConversationContext(conversation.id, {});
  return settings.mensagem_inicial;
}
