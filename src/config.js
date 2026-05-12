import dotenv from 'dotenv';

dotenv.config();

const toBool = (value, fallback = false) => {
  if (value === undefined || value === null || value === '') return fallback;
  return ['true', '1', 'yes', 'sim'].includes(String(value).toLowerCase());
};

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const config = {
  port: toInt(process.env.PORT, 3000),
  dataDir: process.env.DATA_DIR || './data',
  business: {
    name: process.env.BUSINESS_NAME || 'Meu Comercio',
    type: process.env.BUSINESS_TYPE || 'comercio',
    mode: process.env.BUSINESS_MODE === 'agendamento' ? 'agendamento' : 'pedidos',
    hours: process.env.BUSINESS_HOURS || 'Segunda a sexta, 09:00 as 18:00',
    welcomeMessage:
      process.env.WELCOME_MESSAGE ||
      'Ola! 😊 Sou a assistente virtual do atendimento. Como posso te ajudar hoje?'
  },
  whatsapp: {
    autoReplyEnabled: toBool(process.env.AUTO_REPLY_ENABLED, true),
    ignoreGroups: toBool(process.env.IGNORE_GROUPS, true),
    delayMinMs: toInt(process.env.REPLY_DELAY_MIN_MS, 1800),
    delayMaxMs: toInt(process.env.REPLY_DELAY_MAX_MS, 4500)
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'mock',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini'
  }
};
