import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD'];

function Message({ msg }) {
  if (!msg) return null;
  return <div className={`alert ${msg.type}`}>{msg.text}</div>;
}

export default function Dashboard({ user, onLogout }) {
  const [wallet, setWallet] = useState(null);
  const [txns, setTxns] = useState([]);
  const [tab, setTab] = useState('deposit');
  const [msg, setMsg] = useState(null);

  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('');
  const [toEmail, setToEmail] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [bal, tx] = await Promise.all([api.balance(), api.transactions()]);
      setWallet(bal);
      setTxns(tx.transactions);
      if (!currency) setCurrency(bal.currency);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }, [currency]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function Message({msg}) {
    if (!msg) return null;
    return <div className={`alert ${msg.type}`}>{msg.text}</div>;
  }


  function formatlist(utcSrirng) {
    if (!utcSrirng) return '';
    const date = new Date(utcSrirng.replace(' ', 'T') + 'Z');
    if (isNaN(date.getTime())) return utcSrirng;
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'medium',
    });
  }
  function flash(type, text) {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  }

  async function doAction(fn, okText) {
    setMsg(null);
    const amt = Number(amount);
    if (!amt || amt <= 0) return flash('error', 'Enter a valid positive amount');
    try {
      await fn(amt);
      setAmount('');
      setToEmail('');
      await refresh();
      flash('ok', okText);
    } catch (err) {
      flash('error', err.message);
    }
  }

  const onDeposit = () => doAction((amt) => api.deposit(amt, currency), 'Funds added successfully');
  const onWithdraw = () => doAction((amt) => api.withdraw(amt, currency), 'Withdrawal successful');
  const onTransfer = () => {
    if (!toEmail) return flash('error', "Enter recipient's email");
    doAction((amt) => api.transfer(toEmail, amt, currency), 'Transfer successful');
  };

  async function changeCurrency(newCur) {
    try {
      await api.setCurrency(newCur);
      await refresh();
      flash('ok', `Wallet currency changed to ${newCur}`);
    } catch (err) {
      flash('error', err.message);
    }
  }

  if (!wallet) return <div className="container">Loading…</div>;

  const spentPct = Math.min(100, (wallet.dailySpent / wallet.dailyLimit) * 100);

  return (
    <div className="container">
      <div className="brand">
        <div>
          <h1>💳 Mini Wallet</h1>
          <small>Signed in as {user.name} ({user.email})</small>
        </div>
        <button className="secondary" onClick={onLogout}>Logout</button>
      </div>

      <Message msg={msg} />

      <div className="grid">
        <div className="card">
          <div className="muted">Available balance</div>
          <div className="balance-amount">
            {wallet.balance.toLocaleString()} <span style={{ fontSize: 18 }}>{wallet.currency}</span>
          </div>
          <div className="muted">
            Daily spent: {wallet.dailySpent.toLocaleString()} / {wallet.dailyLimit.toLocaleString()} {wallet.currency}
          </div>
          <div style={{ background: '#334155', height: 6, borderRadius: 4, marginTop: 8 }}>
            <div style={{ width: `${spentPct}%`, background: spentPct > 80 ? '#ef4444' : '#22c55e', height: 6, borderRadius: 4 }} />
          </div>

          <label>Wallet currency</label>
          <select value={wallet.currency} onChange={(e) => changeCurrency(e.target.value)}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="card">
          <div className="tabs">
            <button className={tab === 'deposit' ? 'active' : ''} onClick={() => setTab('deposit')}>Add Funds</button>
            <button className={tab === 'withdraw' ? 'active' : ''} onClick={() => setTab('withdraw')}>Withdraw</button>
            <button className={tab === 'transfer' ? 'active' : ''} onClick={() => setTab('transfer')}>Transfer</button>
          </div>

          {tab === 'transfer' && (
            <>
              <label>Recipient email</label>
              <input type="email" value={toEmail} onChange={(e) => setToEmail(e.target.value)} placeholder="friend@example.com" />
            </>
          )}

          <div className="row">
            <div>
              <label>Amount</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
            </div>
            <div style={{ maxWidth: 120 }}>
              <label>Currency</label>
              <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {tab === 'deposit' && <button className="success" onClick={onDeposit}>Add Funds</button>}
          {tab === 'withdraw' && <button className="danger" onClick={onWithdraw}>Withdraw</button>}
          {tab === 'transfer' && <button onClick={onTransfer}>Send Transfer</button>}
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Transaction history</h3>
        {txns.length === 0 ? (
          <p className="muted">No transactions yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Category</th>
                <th>Amount</th>
                <th>Original</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {txns.map((t) => (
                <tr key={t.id}>
                  <td><span className={`tag ${t.type}`}>{t.type}</span></td>
                  <td>{t.category.replace('_', ' ')}</td>
                  <td>{t.type === 'debit' ? '-' : '+'}{t.amount.toLocaleString()} {t.currency}</td>
                  <td className="muted">
                    {t.original_amount != null ? `${t.original_amount} ${t.original_currency}` : '—'}
                  </td>
                  <td className="muted">{formatlist(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
