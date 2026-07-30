import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { rateLimiter } from './middleware/rateLimit.js';
import authRoutes from './routes/auth.js';
import walletRoutes from './routes/wallet.js';
import './db.js';

const app = express();
app.use(cors());
app.use(express.json());

// Apply rate limiting to all API routes.
app.use('/api', rateLimiter);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/wallet', walletRoutes);

// Fallback error handler.
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(config.port, () => {
  console.log(`Wallet API listening on http://localhost:${config.port}`);
});
