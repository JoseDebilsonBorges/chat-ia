import baileys, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';
import fs from 'node:fs/promises';
import path from 'node:path';
import qrcodeTerminal from 'qrcode-terminal';
import QRCode from 'qrcode';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import { EventEmitter } from 'node:events';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { handleFlow } from './flowEngine.js';
import { generateAiReply } from './ai.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const authDir = path.resolve('auth', 'baileys');
const makeWASocket = baileys.default || baileys.makeWASocket || baileys;
const randomDelay = () =>
  Math.floor(Math.random() * (config.whatsapp.delayMaxMs - config.whatsapp.delayMinMs + 1)) + config.whatsapp.delayMinMs;
const humanReplyDelay = (text) => Math.min(config.whatsapp.delayMaxMs + 2500, randomDelay() + text.length * 18);

const connectionAdvice =
  'Teste com Node 20 LTS, internet sem VPN/proxy, limpe a sessão do WhatsApp no painel e rode npm install para atualizar as dependências.';

function serializeError(error) {
  if (!error) return null;
  return {
    statusCode: error instanceof Boom ? error.output?.statusCode : error.output?.statusCode,
    message: error.message || String(error),
    stack: error.stack || null,
    output: error.output || null,
    data: error.data || null
  };
}

function publicErrorMessage(error) {
  const details = serializeError(error);
  const message = details?.message || 'Falha ao conectar no WhatsApp';
  return `${message}. ${connectionAdvice}`;
}

function getText(message) {
  return (
    message.message?.conversation ||
    message.message?.extendedTextMessage?.text ||
    message.message?.imageMessage?.caption ||
    message.message?.videoMessage?.caption ||
    ''
  ).trim();
}

export class WhatsAppService extends EventEmitter {
  constructor(db) {
    super();
    this.db = db;
    this.sock = null;
    this.status = 'disconnected';
    this.qr = null;
    this.qrDataUrl = null;
    this.lastError = null;
    this.reconnectAttempts = 0;
    this.sessionVersion = 0;
  }

  getStatus() {
    return { status: this.status, qr: this.qr, qrDataUrl: this.qrDataUrl, error: this.lastError };
  }

  getQr() {
    return {
      status: this.status,
      qr: this.qr,
      qrDataUrl: this.qrDataUrl,
      error: this.lastError,
      updatedAt: new Date().toISOString()
    };
  }

  async connect() {
    if (['connected', 'connecting', 'qr', 'reconnecting'].includes(this.status)) return this.getStatus();

    try {
      this.status = 'connecting';
      this.lastError = null;
      this.emit('status', this.getStatus());
      logger.info('Starting WhatsApp connection');
      const sessionVersion = ++this.sessionVersion;

      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      let versionSource = 'fetchLatestWaWebVersion';
      const versionInfo = await fetchLatestWaWebVersion().catch(async (error) => {
        logger.warn('fetchLatestWaWebVersion failed, falling back to fetchLatestBaileysVersion', serializeError(error));
        versionSource = 'fetchLatestBaileysVersion';
        return fetchLatestBaileysVersion();
      });
      const version = versionInfo.version;
      logger.info('Using Baileys WhatsApp Web version', {
        version,
        source: versionSource,
        isLatest: versionInfo.isLatest
      });
      this.sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'),
        connectTimeoutMs: 60_000,
        keepAliveIntervalMs: 20_000
      });

      this.sock.ev.on('creds.update', saveCreds);
      this.sock.ev.on('connection.update', async (update) => {
        try {
          if (sessionVersion !== this.sessionVersion) return;

          if (update.qr) {
            this.qr = update.qr;
            this.qrDataUrl = await QRCode.toDataURL(update.qr);
            this.status = 'qr';
            this.lastError = null;
            this.reconnectAttempts = 0;
            logger.info('WhatsApp QR Code generated. Scan it in the admin panel or terminal.');
            qrcodeTerminal.generate(update.qr, { small: true });
            this.emit('status', this.getStatus());
          }

          if (update.connection === 'open') {
            this.status = 'connected';
            this.qr = null;
            this.qrDataUrl = null;
            this.lastError = null;
            this.reconnectAttempts = 0;
            logger.info('WhatsApp connected');
            this.emit('status', this.getStatus());
          }

          if (update.connection === 'close') {
            const error = update.lastDisconnect?.error;
            const statusCode = error instanceof Boom ? error.output.statusCode : undefined;
            const errorDetails = serializeError(error);
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut && this.reconnectAttempts < 2;
            this.lastError = publicErrorMessage(error);
            this.status = shouldReconnect ? 'reconnecting' : statusCode === DisconnectReason.loggedOut ? 'disconnected' : 'error';
            this.qr = null;
            this.qrDataUrl = null;
            this.emit('status', this.getStatus());
            logger.warn('WhatsApp connection closed', {
              statusCode,
              shouldReconnect,
              message: errorDetails?.message,
              stack: errorDetails?.stack,
              output: errorDetails?.output,
              data: errorDetails?.data
            });
            if (shouldReconnect) {
              this.reconnectAttempts += 1;
              this.sock = null;
              await sleep(2000);
              if (sessionVersion !== this.sessionVersion) return;
              this.status = 'disconnected';
              await this.connect();
            }
          }
        } catch (error) {
          this.status = 'error';
          this.lastError = publicErrorMessage(error);
          logger.error('Failed to process WhatsApp connection update', serializeError(error));
          this.emit('status', this.getStatus());
        }
      });

      this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const message of messages) {
          await this.handleIncoming(message);
        }
      });

      return this.getStatus();
    } catch (error) {
      this.status = 'error';
      this.lastError = publicErrorMessage(error);
      logger.error('Failed to start WhatsApp connection', serializeError(error));
      this.emit('status', this.getStatus());
      return this.getStatus();
    }
  }

  async disconnect() {
    if (this.sock) {
      await this.sock.logout();
      this.sock = null;
    }
    this.sessionVersion += 1;
    this.reconnectAttempts = 0;
    this.status = 'disconnected';
    this.qr = null;
    this.qrDataUrl = null;
    this.lastError = null;
    this.emit('status', this.getStatus());
    return this.getStatus();
  }

  async clearSession() {
    try {
      if (this.sock) {
        try {
          await this.sock.logout();
        } catch (error) {
          logger.warn('Ignoring WhatsApp logout error while clearing session', serializeError(error));
        }
        this.sock = null;
      }
      this.sessionVersion += 1;
      this.reconnectAttempts = 0;
      await fs.rm(authDir, { recursive: true, force: true });
      this.status = 'disconnected';
      this.qr = null;
      this.qrDataUrl = null;
      this.lastError = null;
      logger.info('WhatsApp auth session cleared', { authDir });
      this.emit('status', this.getStatus());
      return this.getStatus();
    } catch (error) {
      this.status = 'error';
      this.lastError = `Não foi possível limpar a sessão. ${publicErrorMessage(error)}`;
      logger.error('Failed to clear WhatsApp auth session', serializeError(error));
      this.emit('status', this.getStatus());
      return this.getStatus();
    }
  }

  async handleIncoming(message) {
    try {
      if (!message.message || message.key.fromMe) return;
      const remoteJid = message.key.remoteJid;
      if (!remoteJid) return;
      if (config.whatsapp.ignoreGroups && remoteJid.endsWith('@g.us')) return;

      const text = getText(message);
      if (!text) return;

      const company = this.db.firstCompany();
      const settings = this.db.settings(company.id);
      const telefone = remoteJid.replace('@s.whatsapp.net', '');
      const client = await this.db.upsertClient({ empresa_id: company.id, telefone });
      const conversation = await this.db.getOrCreateConversation({ empresa_id: company.id, cliente_id: client.id, telefone });
      await this.db.addMessage({
        empresa_id: company.id,
        conversa_id: conversation.id,
        cliente_id: client.id,
        direcao: 'entrada',
        texto: text,
        raw: { id: message.key.id, remoteJid }
      });

      if (!settings.atendimento_automatico) return;

      const fallback = await handleFlow({ db: this.db, company, settings, conversation, client, message: text });
      const history = this.db.all('mensagens').filter((item) => item.conversa_id === conversation.id);
      const products = this.db.all('produtos').filter((item) => item.empresa_id === company.id);
      const reply = await generateAiReply({ company, settings, products, history, fallback });

      await this.sock.readMessages([message.key]);
      await this.sock.sendPresenceUpdate('composing', remoteJid);
      await sleep(humanReplyDelay(reply));
      await this.sock.sendPresenceUpdate('paused', remoteJid);
      await this.sock.sendMessage(remoteJid, { text: reply });
      await this.db.addMessage({
        empresa_id: company.id,
        conversa_id: conversation.id,
        cliente_id: client.id,
        direcao: 'saida',
        texto: reply
      });
    } catch (error) {
      logger.error('Failed to handle incoming WhatsApp message', { error: error.message });
    }
  }
}
