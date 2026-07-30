import { useEffect, useState } from 'react';
import { api, getToken } from './api.js';
import Auth from './components/Auth.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false));
  }, []);

  function logout() {
    localStorage.removeItem('token');
    setUser(null);
  }

  if (loading) return <div className="container">Loading…</div>;
  if (!user) return <Auth onAuth={setUser} />;
  return <Dashboard user={user} onLogout={logout} />;
}
