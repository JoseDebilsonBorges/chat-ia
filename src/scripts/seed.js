import { db } from '../db/jsonDb.js';

await db.init();
console.log(`Banco local pronto em ${db.filePath}`);
