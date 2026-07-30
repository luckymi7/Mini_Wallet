import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import { signToken, authRequired } from '../middleware/auth.js';
import { isSupported, SUPPORTED_CURRENCIES } from '../utils/currency.js';

const router = Router();

// Register a new user (also creates their unique wallet).
router.post('/register', (req, res) => {
  const { name, email, password, currency = 'USD' } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }
  if (!isSupported(currency)) {
    return res.status(400).json({ error: `Unsupported currency. Choose one of: ${SUPPORTED_CURRENCIES.join(', ')}` });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const hash = bcrypt.hashSync(password, 10);

  const createUserAndWallet = db.transaction(() => {
    const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name, email, hash);
    db.prepare('INSERT INTO wallets (user_id, currency, balance) VALUES (?, ?, 0)').run(info.lastInsertRowid, currency);
    return info.lastInsertRowid;
  });

  const userId = createUserAndWallet();
  const user = db.prepare('SELECT id, name, email, created_at FROM users WHERE id = ?').get(userId);
  const token = signToken(user);
  res.status(201).json({ user, token });
});

// Authenticate an existing user.
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const user = { id: row.id, name: row.name, email: row.email, created_at: row.created_at };
  const token = signToken(user);
  res.json({ user, token });
});

// Get the currently authenticated user's details.
router.get('/me', authRequired, (req, res) => {
  res.json({ user: req.user });
});

export default router;
