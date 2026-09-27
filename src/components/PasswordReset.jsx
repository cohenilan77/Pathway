import React, { useState } from 'react';
import '../styles/editorial-base.css';
import '../styles/editorial-auth.css';

export default function PasswordReset({ token, go }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (token && password !== confirmation) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/password-reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token ? { action: 'confirm', token, password } : { action: 'request', email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Unable to reset your password.');
      setMessage(data.message);
      setPassword(''); setConfirmation('');
    } catch (err) { setError(err.message || 'Connection issue. Please try again.'); }
    finally { setBusy(false); }
  };
  return <div className="auth"><div className="auth__form-side" style={{ width: '100%' }}><form className="auth__form-box" onSubmit={submit}>
    <button type="button" className="auth__back" onClick={() => go('login')}>← Back to sign in</button>
    <h1 className="serif auth__title">{token ? 'Choose a new password' : 'Reset your password'}</h1>
    <p className="auth__sub">{token ? 'Use your new password the next time you sign in.' : 'Enter the email address you used for Pathway.'}</p>
    {error && <p role="alert" className="auth__error">{error}</p>}
    {message ? <><p role="status">{message}</p><button type="button" className="pw-cta auth__submit auth__submit--forest" onClick={() => go('login')}>Back to sign in</button></> : <>
      {token ? <>
        <label className="auth__label" htmlFor="reset-password">New password</label>
        <input id="reset-password" className="auth__input" type="password" autoComplete="new-password" required minLength={6} maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} />
        <label className="auth__label" htmlFor="reset-confirm">Confirm password</label>
        <input id="reset-confirm" className="auth__input" type="password" autoComplete="new-password" required minLength={6} maxLength={1024} value={confirmation} onChange={e => setConfirmation(e.target.value)} />
      </> : <>
        <label className="auth__label" htmlFor="reset-email">Email</label>
        <input id="reset-email" className="auth__input" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
      </>}
      <button type="submit" disabled={busy} className="pw-cta auth__submit auth__submit--forest">{busy ? 'Please wait…' : token ? 'Save password' : 'Send reset link'}</button>
    </>}
  </form></div></div>;
}
