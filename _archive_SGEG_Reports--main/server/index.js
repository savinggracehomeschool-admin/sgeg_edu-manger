import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pdfRouter from './routes/pdf.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '50mb' }));

// Serve the frontend
app.use(express.static(join(__dirname, '..', 'public')));

// Health check
app.get('/health', (_req, res) => res.json({ ok: true }));

// PDF generation API
app.use('/api/pdf', pdfRouter);

app.listen(PORT, () => {
  console.log(`SGEG Report Generator running at http://localhost:${PORT}`);
});
