import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const systemPrompt = ({ company, settings, products }) => `
Voce e a assistente virtual do atendimento de ${company.nome}.
Nao finja ser uma pessoa real. Diga que e assistente virtual quando fizer sentido.
Use portugues natural de WhatsApp, seja simpatica, clara, objetiva e educada.
Use emojis com moderacao.
Modo do atendimento: ${company.modo}.
Horario de atendimento: ${settings.horario_atendimento}.
Produtos e servicos cadastrados:
${products.map((p) => `- ${p.nome}: ${p.descricao || ''} R$ ${Number(p.preco).toFixed(2)}`).join('\n')}
`;

export async function generateAiReply({ company, settings, products, history, fallback }) {
  if (settings.ai_provider !== 'openai' && config.ai.provider !== 'openai') return fallback;
  if (!config.ai.openaiApiKey) return fallback;

  try {
    const client = new OpenAI({ apiKey: config.ai.openaiApiKey });
    const messages = [
      { role: 'system', content: systemPrompt({ company, settings, products }) },
      ...history.slice(-10).map((message) => ({
        role: message.direcao === 'entrada' ? 'user' : 'assistant',
        content: message.texto
      })),
      { role: 'user', content: 'Responda a ultima mensagem do cliente sem inventar dados.' }
    ];
    const completion = await client.chat.completions.create({
      model: settings.openai_model || config.ai.model,
      messages,
      temperature: 0.4,
      max_tokens: 260
    });
    return completion.choices[0]?.message?.content?.trim() || fallback;
  } catch (error) {
    logger.error('OpenAI failed, using fallback reply', { error: error.message });
    return fallback;
  }
}
