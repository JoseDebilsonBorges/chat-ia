import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { db } from './db/jsonDb.js';
import { WhatsAppService } from './services/whatsapp.js';
import { createApiRouter } from './routes/api.js';
import { logger } from './utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

await db.init();

const app = express();
const whatsapp = new WhatsAppService(db);

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.resolve(__dirname, '..', 'public')));
app.use('/api', createApiRouter({ db, whatsapp }));

app.use((err, req, res, next) => {
  logger.error('Unhandled request error', { error: err.message });
  res.status(500).json({ error: 'Erro interno do servidor' });
});

app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port}`);
});
