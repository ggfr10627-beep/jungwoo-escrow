
'use client';

import { useState } from 'react';

export default function LoginForm({ denied }: { denied: boolean }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(
    denied ? '접근 권한이 없습니다.' : ''
  );
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || '로그인 정보를 확인해 주세요.');
        return;
      }

      window.location.href = '/';
    } catch {
      setError('로그인 처리 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="card">
        <div className="brand">ESCROW RECORD</div>
        <p className="muted">중개 기록 관리 시스템</p>
        <h1 style={{ fontSize: 25, marginTop: 28 }}>관리자 로그인</h1>

        <form onSubmit={submit}>
          <input
            type="text"
            placeholder="관리자 아이디"
            autoComplete="username"
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="비밀번호"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          <button disabled={busy}>
            {busy ? '로그인 중...' : '로그인'}
          </button>
        </form>

        {error && <p className="error">{error}</p>}
        <p className="footer">
          접근 권한이 부여된 관리자만 이용할 수 있습니다.
        </p>
      </div>
    </main>
  );
}
