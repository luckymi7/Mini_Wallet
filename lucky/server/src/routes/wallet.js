import { Router } from 'express';
import { db } from '../db.js';
import { authRequired } from '../middleware/auth.js';
import { convert, isSupported, SUPPORTED_CURRENCIES, RATES } from '../utils/currency.js';
import { assessOutgoing, todaysDebitTotal } from '../services/fraud.js';
import { config } from '../config.js';

const router = Router();
router.use(authRequired);

function getWallet(userId) {
  return db.prepare('SELECT * FROM wallets WHERE user_id = ?').get(userId);
}

function recordTx(tx) {
  return db
    .prepare(
      `INSERT INTO transactions
       (wallet_id, type, category, amount, currency, original_amount, original_currency, counterparty_id, description)
       VALUES (@wallet_id, @type, @category, @amount, @currency, @original_amount, @original_currency, @counterparty_id, @description)`
    )
    .run(tx);
}

// --- Wallet info -----------------------------------------------------------

router.get('/balance', (req, res) => {
  const wallet = getWallet(req.user.id);
  res.json({
    balance: wallet.balance,
    currency: wallet.currency,
    dailySpent: todaysDebitTotal(wallet.id),
    dailyLimit: config.dailyTransactionLimit,
  });
});

// List supported currencies + exchange rates.
router.get('/currencies', (_req, res) => {
  res.json({ currencies: SUPPORTED_CURRENCIES, rates: RATES });
});

// Change the wallet's default currency (balance is converted).
router.put('/currency', (req, res) => {
  const { currency } = req.body || {};
  if (!isSupported(currency)) {
    return res.status(400).json({ error: `Unsupported currency. Choose one of: ${SUPPORTED_CURRENCIES.join(', ')}` });
  }
  const wallet = getWallet(req.user.id);
  const newBalance = convert(wallet.balance, wallet.currency, currency);
  db.prepare('UPDATE wallets SET balance = ?, currency = ? WHERE id = ?').run(newBalance, currency, wallet.id);
  res.json({ balance: newBalance, currency });
});

// --- Fund transactions -----------------------------------------------------

// Add funds (deposit). Amount may be in any supported currency.
router.post('/deposit', (req, res) => {
  const { amount, currency } = req.body || {};
  const amt = Number(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'amount must be a positive number' });

  const wallet = getWallet(req.user.id);
  const cur = currency || wallet.currency;
  if (!isSupported(cur)) return res.status(400).json({ error: `Unsupported currency: ${cur}` });

  const credited = convert(amt, cur, wallet.currency);
  const newBalance = convert(wallet.balance + credited, wallet.currency, wallet.currency);

  db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(newBalance, wallet.id);
  recordTx({
    wallet_id: wallet.id,
    type: 'credit',
    category: 'deposit',
    amount: credited,
    currency: wallet.currency,
    original_amount: amt,
    original_currency: cur,
    counterparty_id: null,
    description: 'Deposit',
  });
  res.status(201).json({ balance: newBalance, currency: wallet.currency, credited });
});

// Withdraw funds.
router.post('/withdraw', (req, res) => {
  const { amount, currency } = req.body || {};
  const amt = Number(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'amount must be a positive number' });

  const wallet = getWallet(req.user.id);
  const cur = currency || wallet.currency;
  if (!isSupported(cur)) return res.status(400).json({ error: `Unsupported currency: ${cur}` });

  const debit = convert(amt, cur, wallet.currency);
  if (debit > wallet.balance) return res.status(400).json({ error: 'Insufficient funds' });

  const assessment = assessOutgoing(wallet.id, debit);
  if (!assessment.ok) return res.status(403).json({ error: assessment.reason, flagged: !!assessment.flagged });

  const newBalance = convert(wallet.balance - debit, wallet.currency, wallet.currency);
  db.prepare('UPDATE wallets SET balance = ? WHERE id = ?').run(newBalance, wallet.id);
  recordTx({
    wallet_id: wallet.id,
    type: 'debit',
    category: 'withdrawal',
    amount: debit,
    currency: wallet.currency,
    original_amount: amt,
    original_currency: cur,
    counterparty_id: null,
    description: 'Withdrawal',
  });
  res.status(201).json({ balance: newBalance, currency: wallet.currency, debited: debit });
});

// Transfer funds to another user (by email).
router.post('/transfer', (req, res) => {
  const { toEmail, amount, currency } = req.body || {};
  const amt = Number(amount);
  if (!toEmail) return res.status(400).json({ error: 'toEmail is required' });
  if (!amt || amt <= 0) return res.status(400).json({ error: 'amount must be a positive number' });

  const sender = req.user;
  const recipient = db.prepare('SELECT * FROM users WHERE email = ?').get(toEmail);
  if (!recipient) return res.status(404).json({ error: 'Recipient not found' });
  if (recipient.id === sender.id) return res.status(400).json({ error: 'Cannot transfer to yourself' });

  const senderWallet = getWallet(sender.id);
  const recipientWallet = getWallet(recipient.id);
  const cur = currency || senderWallet.currency;
  if (!isSupported(cur)) return res.status(400).json({ error: `Unsupported currency: ${cur}` });

  const debit = convert(amt, cur, senderWallet.currency);
  if (debit > senderWallet.balance) return res.status(400).json({ error: 'Insufficient funds' });

  const assessment = assessOutgoing(senderWallet.id, debit);
  if (!assessment.ok) return res.status(403).json({ error: assessment.reason, flagged: !!assessment.flagged });

  const credit = convert(amt, cur, recipientWallet.currency);

  const doTransfer = db.transaction(() => {
    db.prepare('UPDATE wallets SET balance = balance - ? WHERE id = ?').run(debit, senderWallet.id);
    db.prepare('UPDATE wallets SET balance = balance + ? WHERE id = ?').run(credit, recipientWallet.id);
    recordTx({
      wallet_id: senderWallet.id,
      type: 'debit',
      category: 'transfer_out',
      amount: debit,
      currency: senderWallet.currency,
      original_amount: amt,
      original_currency: cur,
      counterparty_id: recipient.id,
      description: `Transfer to ${recipient.email}`,
    });
    recordTx({
      wallet_id: recipientWallet.id,
      type: 'credit',
      category: 'transfer_in',
      amount: credit,
      currency: recipientWallet.currency,
      original_amount: amt,
      original_currency: cur,
      counterparty_id: sender.id,
      description: `Transfer from ${sender.email}`,
    });
  });
  doTransfer();

  const updated = getWallet(sender.id);
  res.status(201).json({ balance: updated.balance, currency: updated.currency, debited: debit, to: recipient.email });
});

// --- Transaction history ---------------------------------------------------

router.get('/transactions', (req, res) => {
  const wallet = getWallet(req.user.id);
  const limit = Math.min(Number(req.query.limit) || 50, 200);
  const rows = db
    .prepare('SELECT * FROM transactions WHERE wallet_id = ? ORDER BY id DESC LIMIT ?')
    .all(wallet.id, limit);
  res.json({ transactions: rows });
});

export default router;
