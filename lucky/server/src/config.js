import dotenv from 'dotenv';
dotenv.config();

const num = (v, d) => (v !== undefined ? Number(v) : d);

export const config = {
  port: num(process.env.PORT, 4000),
  jwtSecret: process.env.JWT_SECRET || 'super-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',

  // Fraud detection / transaction limits
  dailyTransactionLimit: num(process.env.DAILY_TRANSACTION_LIMIT, 10000),
  suspiciousAmount: num(process.env.SUSPICIOUS_AMOUNT, 5000),
  suspiciousWindowSeconds: num(process.env.SUSPICIOUS_WINDOW_SECONDS, 60),
  suspiciousCount: num(process.env.SUSPICIOUS_COUNT, 3),

  // API rate limiting
  rateLimitWindowMs: num(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  rateLimitMax: num(process.env.RATE_LIMIT_MAX, 60),
};
