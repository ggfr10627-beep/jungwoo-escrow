'use client';

import { useState } from 'react';

type RecordData = { ticket: any; messages: any[] };

export default function Dashboard({ email }: { email: string }) {
  const [number, setNumber] = useState('');
  const [record, setRecord] = useState<RecordData | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setRecord(null);

    try {
      const r = await fetch(
        '/api/records/' + encodeURIComponent(number.trim()),
        { cache: 'no-store' }
      );
      const j = await r.json();

      if (!r.ok) throw new Error(j.error || '조회에 실패했습니다.');
      setRecord(j);
    } catch (err) {
      setError(err instanceof Error ? err.message : '조회 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } finally {
      window.location.href = '/login';
    }
  }

  const t = record?.ticket;
  const data = t?.ticket_data || t || {};
  const buyer = data.buyer_info || t?.buyer_info || {};
  const seller = data.seller_info || t?.seller_info || {};
  const broker = data.broker_info || t?.broker_info || {};

  const val = (obj: any, ...keys: string[]) => {
    for (const k of keys) {
      if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') {
        return String(obj[k]);
      }
    }
    return '정보 없음';
  };

  return (
    <main className="shell">
      <header className="top">
        <div>
          <div className="brand">ESCROW RECORD</div>
          <div className="muted" style={{ fontSize: 13, marginTop: 5 }}>
            중개 기록 관리 시스템
          </div>
        </div>
        <button className="logout" onClick={logout}>로그아웃</button>
      </header>

      <section className="card">
        <h1>중개 기록 조회</h1>
        <p className="muted">기존 중개번호를 입력하면 연결된 기록을 검색합니다.</p>
        <form className="search" onSubmit={search}>
          <input
            value={number}
            onChange={e => setNumber(e.target.value)}
            placeholder="중개번호 입력"
            required
          />
          <button disabled={busy}>
            {busy ? '검색 중...' : '검색'}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
      </section>

      {record && (
        <>
          <section className="card section">
            <h2>1. 중개 정보</h2>
            <div className="grid">
              <div className="field">
                <small>지정된 중개번호</small>
                <strong>
                  {val(t, 'transaction_id') !== '정보 없음'
                    ? val(t, 'transaction_id')
                    : number}
                </strong>
              </div>
              <div className="field">
                <small>구매자</small>
                <strong>{val(buyer, 'name', 'username', 'nickname')}</strong>
                <small>{val(t, 'buyer_id')}</small>
              </div>
              <div className="field">
                <small>판매자</small>
                <strong>{val(seller, 'name', 'username', 'nickname')}</strong>
                <small>{val(t, 'seller_id')}</small>
              </div>
              <div className="field">
                <small>중개자</small>
                <strong>{val(broker, 'name', 'username', 'nickname')}</strong>
                <small>{val(t, 'broker_id')}</small>
              </div>
            </div>
          </section>

          <section className="card section">
            <h2>2. 채팅 내역 ({record.messages.length}개)</h2>
            {record.messages.length ? (
              <div className="messages">
                {record.messages.map((m: any) => (
                  <article className="msg" key={m.message_id || m.id}>
                    <div className="msghead">
                      <span>
                        {m.author_name || m.author_id || '작성자'} · {m.author_role || '역할 미지정'}
                      </span>
                      <span>
                        {m.created_at ? new Date(m.created_at).toLocaleString('ko-KR') : ''}
                      </span>
                    </div>
                    <div className="msgbody">{m.content || '(내용 없음)'}</div>
                    {Array.isArray(m.attachments) &&
                      m.attachments.map((a: any, i: number) => (
                        <div key={i} className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                          첨부: {a.filename || '파일'} {a.url ? `· ${a.url}` : ''}
                        </div>
                      ))}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty">저장된 채팅 내역이 없습니다.</div>
            )}
          </section>

          <section className="card section">
            <h2>3. 거래 정리</h2>
            <div className="grid">
              <div className="field">
                <small>구매자</small>
                <strong>{val(buyer, 'name', 'username', 'nickname')}</strong>
              </div>
              <div className="field">
                <small>판매자</small>
                <strong>{val(seller, 'name', 'username', 'nickname')}</strong>
              </div>
              <div className="field">
                <small>중개자</small>
                <strong>{val(broker, 'name', 'username', 'nickname')}</strong>
              </div>
              <div className="field">
                <small>거래금액</small>
                <strong>{val(data, 'amount', 'transaction_amount', 'price', 'trade_amount')}</strong>
              </div>
            </div>
          </section>
        </>
      )}

      <p className="footer">
        로그인 계정: {email} · 개인정보가 포함된 기록이므로 승인된 관리자만 조회하세요.
      </p>
    </main>
  );
}
