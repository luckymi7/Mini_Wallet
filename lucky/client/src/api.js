const BASE = '/api';

function getToken() {
  return localStorage.getItem('token');
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth && getToken()) headers.Authorization = `Bearer ${getToken()}`;

  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),

  balance: () => request('/wallet/balance'),
  currencies: () => request('/wallet/currencies'),
  setCurrency: (currency) => request('/wallet/currency', { method: 'PUT', body: { currency } }),

  deposit: (amount, currency) => request('/wallet/deposit', { method: 'POST', body: { amount, currency } }),
  withdraw: (amount, currency) => request('/wallet/withdraw', { method: 'POST', body: { amount, currency } }),
  transfer: (toEmail, amount, currency) =>
    request('/wallet/transfer', { method: 'POST', body: { toEmail, amount, currency } }),
  transactions: () => request('/wallet/transactions'),
};

export { getToken };
