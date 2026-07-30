import { db } from '../db.js';
import { config } from '../config.js';

// Sum of debit amounts (in wallet currency) for a wallet during the current day.
export function todaysDebitTotal(walletId) {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE wallet_id = ? AND type = 'debit'
       AND date(created_at) = date('now')`
    )
    .get(walletId);
  return row.total;
}

// Check daily limit + suspicious velocity for an outgoing (debit) amount.
// Returns { ok, reason } — throws nothing so callers decide the response.
export function assessOutgoing(walletId, amount) {
  const dailyTotal = todaysDebitTotal(walletId);
  if (dailyTotal + amount > config.dailyTransactionLimit) {
    return {
      ok: false,
      reason: `Daily transaction limit of ${config.dailyTransactionLimit} exceeded (already ${dailyTotal} today).`,
    };
  }

  // Velocity: too many high-value debits within a short window is suspicious.
  if (amount >= config.suspiciousAmount) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM transactions
         WHERE wallet_id = ? AND type = 'debit' AND amount >= ?
         AND created_at >= datetime('now', ?)`
      )
      .get(walletId, config.suspiciousAmount, `-${config.suspiciousWindowSeconds} seconds`);

    if (row.cnt + 1 > config.suspiciousCount) {
      return {
        ok: false,
        reason: 'Suspicious activity detected: multiple high-value transactions in a short period.',
        flagged: true,
      };
    }
  }

  return { ok: true, dailyTotal };
}
