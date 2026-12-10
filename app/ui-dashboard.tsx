
'use client';

import { useEffect, useState } from 'react';

type RecordData = { ticket: any; messages: any[] };

export default function Dashboard({ email, role }: { email: string; role: 'admin' | 'broker' | 'user' | 'guest' }) {
  const [name, setName] = useState('');
  const [discordId, setDiscordId] = useState('');
  const [records, setRecords] = useState<RecordData[]>([]);
  const [record, setRecord] = useState<RecordData | null>(null);
  const [brokerageFilter, setBrokerageFilter] = useState<'all' | '판구중개' | '계교중개'>('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [searchType, setSearchType] = useState<'name' | 'discord'>(role === 'guest' ? 'discord' : 'name');
  const [page, setPage] = useState<'home' | 'menu' | 'broker-records' | 'situk-records' | 'broker-performance' | 'situk-performance' | 'service-records' | 'member-performance' | 'performance-calendar' | 'admin-logs' | 'admin-accounts'>('home');
  const [selectedService, setSelectedService] = useState('시측');
  const [serviceRows, setServiceRows] = useState<any[]>([]);
  const [serviceSearchId, setServiceSearchId] = useState('');
  const [serviceError, setServiceError] = useState('');
  const [serviceBusy, setServiceBusy] = useState(false);
  const [situkType, setSitukType] = useState<'all' | '대필' | '고번'>('all');
  const [performance, setPerformance] = useState<any>(null);
  const [overallPerformance, setOverallPerformance] = useState<any>(null);
  const [servicePerformance, setServicePerformance] = useState<any>(null);
  const [performanceError, setPerformanceError] = useState('');
  const [performanceBusy, setPerformanceBusy] = useState(false);
  const [performanceDiscordId, setPerformanceDiscordId] = useState('');
  const [memberPerformance, setMemberPerformance] = useState<any>(null);
  const [memberPerformanceBusy, setMemberPerformanceBusy] = useState(false);
  const [memberPerformanceError, setMemberPerformanceError] = useState('');
  const [calendarMonth, setCalendarMonth] = useState('');
  const [selectedPerformanceDate, setSelectedPerformanceDate] = useState('');
  const [brokerAccounts, setBrokerAccounts] = useState<any[]>([]);
  const [brokerUsername, setBrokerUsername] = useState('');
  const [brokerPassword, setBrokerPassword] = useState('');
  const [brokerDiscordId, setBrokerDiscordId] = useState('');
  const [brokerAccountType, setBrokerAccountType] = useState<'broker' | 'user'>('broker');
  const [accountError, setAccountError] = useState('');
  const [accountNotice, setAccountNotice] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [editingBrokerUsername, setEditingBrokerUsername] = useState<string | null>(null);
  const [editingBrokerDiscordId, setEditingBrokerDiscordId] = useState('');
  const [adminDashboard, setAdminDashboard] = useState<any>(null);
  const [adminDashboardError, setAdminDashboardError] = useState('');
  const [adminDashboardBusy, setAdminDashboardBusy] = useState(false);
  const [adminManagerFilter, setAdminManagerFilter] = useState('');
  const [brokerManagerFilter, setBrokerManagerFilter] = useState('');
  const [adminLogType, setAdminLogType] = useState<'activity' | 'search'>('activity');
  const [adminLogs, setAdminLogs] = useState<any[]>([]);
  const [adminLogsError, setAdminLogsError] = useState('');
  const [adminLogsBusy, setAdminLogsBusy] = useState(false);

  async function loadBrokerAccounts() {
    if (role !== 'admin') return;
    setAccountBusy(true); setAccountError('');
    try {
      const response = await fetch('/api/broker-accounts', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '계정 목록을 불러오지 못했습니다.');
      setBrokerAccounts(result.accounts || []);
    } catch (err) { setAccountError(err instanceof Error ? err.message : '계정 목록을 불러오지 못했습니다.'); }
    finally { setAccountBusy(false); }
  }

  async function createBrokerAccount(e: React.FormEvent) {
    e.preventDefault(); setAccountBusy(true); setAccountError(''); setAccountNotice('');
    try {
      const response = await fetch('/api/broker-accounts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: brokerUsername, password: brokerPassword, discordUserId: brokerDiscordId, accountType: brokerAccountType })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '계정 등록에 실패했습니다.');
      setAccountNotice(`${brokerAccountType === 'broker' ? '중개인' : '일반 이용자'} 계정 ${result.account.username} 등록 완료`);
      setBrokerUsername(''); setBrokerPassword(''); setBrokerDiscordId(''); setBrokerAccountType('broker');
      await loadBrokerAccounts();
    } catch (err) { setAccountError(err instanceof Error ? err.message : '계정 등록에 실패했습니다.'); }
    finally { setAccountBusy(false); }
  }

  function startEditBrokerAccount(account: any) {
    setEditingBrokerUsername(account.username);
    setEditingBrokerDiscordId(String(account.discord_user_id || ''));
    setAccountError('');
    setAccountNotice('');
  }

  async function saveBrokerDiscordId(username: string) {
    setAccountBusy(true); setAccountError(''); setAccountNotice('');
    try {
      const response = await fetch('/api/broker-accounts', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, discordUserId: editingBrokerDiscordId.trim() })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '디스코드 ID 수정에 실패했습니다.');
      setBrokerAccounts(current => current.map(item => item.username === username ? { ...item, discord_user_id: editingBrokerDiscordId.trim() } : item));
      setEditingBrokerUsername(null);
      setEditingBrokerDiscordId('');
      setAccountNotice(`${username} 계정의 디스코드 ID를 수정했습니다.`);
    } catch (err) { setAccountError(err instanceof Error ? err.message : '디스코드 ID 수정에 실패했습니다.'); }
    finally { setAccountBusy(false); }
  }

  async function deleteBrokerAccount(account: any) {
    const confirmed = window.confirm(`정말 '${account.username}' 계정을 삭제할까요?\n\n로그인 계정은 삭제되며, 기존 거래 기록과 실적 기록은 보존됩니다. 이 작업은 되돌릴 수 없습니다.`);
    if (!confirmed) return;
    setAccountBusy(true); setAccountError(''); setAccountNotice('');
    try {
      const response = await fetch('/api/broker-accounts', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: account.username })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '계정 삭제에 실패했습니다.');
      setBrokerAccounts(current => current.filter(item => item.username !== account.username));
      if (editingBrokerUsername === account.username) {
        setEditingBrokerUsername(null);
        setEditingBrokerDiscordId('');
      }
      setAccountNotice(`${account.username} 계정을 삭제했습니다. 기존 거래·실적 기록은 유지됩니다.`);
    } catch (err) { setAccountError(err instanceof Error ? err.message : '계정 삭제에 실패했습니다.'); }
    finally { setAccountBusy(false); }
  }

  async function loadAdminLogs(type: 'activity' | 'search') {
    if (role !== 'admin') return;
    setAdminLogType(type); setAdminLogsBusy(true); setAdminLogsError(''); setAdminLogs([]);
    try {
      const response = await fetch('/api/admin-logs?type=' + type, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '로그를 불러오지 못했습니다.');
      setAdminLogs(result.logs || []); setPage('admin-logs');
    } catch (err) { setAdminLogsError(err instanceof Error ? err.message : '로그를 불러오지 못했습니다.'); setPage('admin-logs'); }
    finally { setAdminLogsBusy(false); }
  }

  async function loadAdminDashboard() {
    if (role !== 'admin') return;
    setAdminDashboardBusy(true); setAdminDashboardError('');
    try {
      const response = await fetch('/api/admin-dashboard', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '관리자 현황을 불러오지 못했습니다.');
      setAdminDashboard(result);
    } catch (err) { setAdminDashboardError(err instanceof Error ? err.message : '관리자 현황을 불러오지 못했습니다.'); }
    finally { setAdminDashboardBusy(false); }
  }

  useEffect(() => {
    if (role === 'admin') { void loadBrokerAccounts(); void loadAdminDashboard(); }
    // Load the admin's broker list once when the dashboard opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  async function loadPerformance() {
    setPerformanceBusy(true); setPerformanceError('');
    try {
      const response = await fetch('/api/performance', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '실적 조회에 실패했습니다.');
      setPerformance(result);
    } catch (error) { setPerformanceError(error instanceof Error ? error.message : '실적 조회에 실패했습니다.'); }
    finally { setPerformanceBusy(false); }
  }


  async function loadServiceRecords(service: string, discordId = '') {
    setServiceBusy(true); setServiceError(''); setServiceRows([]);
    try {
      const params = new URLSearchParams({ service });
      if (discordId.trim()) params.set('discordId', discordId.trim());
      const response = await fetch('/api/service-records?' + params.toString(), { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '서비스 기록을 불러오지 못했습니다.');
      setServiceRows(result.records || []);
      if (!(result.records || []).length) setServiceError('검색된 기록이 없습니다.');
    } catch (err) {
      setServiceError(err instanceof Error ? err.message : '서비스 기록을 불러오지 못했습니다.');
    } finally { setServiceBusy(false); }
  }

  function openServiceRecords(service: string) {
    setSelectedService(service);
    setServiceSearchId('');
    setPage('service-records');
    void loadServiceRecords(service);
  }


  async function loadOverallPerformance(discordId = performanceDiscordId) {
    setPerformanceBusy(true); setPerformanceError('');
    try {
      const params = new URLSearchParams();
      if (role === 'admin') params.set('discordId', discordId.trim());
      const suffix = '?' + params.toString();
      const responses = await Promise.all([
        fetch('/api/performance' + suffix, { cache: 'no-store' }),
        fetch('/api/service-performance' + suffix, { cache: 'no-store' })
      ]);
      const data = await Promise.all(responses.map(response => response.json()));
      if (!responses[0].ok) throw new Error(data[0].error || '중개 실적 조회에 실패했습니다.');
      if (!responses[1].ok) throw new Error(data[1].error || '서비스 실적 조회에 실패했습니다.');
      setOverallPerformance({ broker: data[0], services: data[1] });
      setServicePerformance(data[1]);
    } catch (err) {
      setPerformanceError(err instanceof Error ? err.message : '전체 실적 조회에 실패했습니다.');
    } finally { setPerformanceBusy(false); }
  }

  async function loadMemberPerformance(discordId = performanceDiscordId, month = '') {
    setMemberPerformanceBusy(true);
    setMemberPerformanceError('');
    try {
      const params = new URLSearchParams();
      if (role === 'admin' && discordId.trim()) params.set('discordId', discordId.trim());
      if (month) params.set('month', month);
      const response = await fetch('/api/member-performance?' + params.toString(), { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '디스코드 ID 실적 조회에 실패했습니다.');
      setMemberPerformance(result);
      setCalendarMonth(result.calendarMonth);
      if (!selectedPerformanceDate || !selectedPerformanceDate.startsWith(result.calendarMonth)) {
        setSelectedPerformanceDate(result.calendarMonth + '-01');
      }
    } catch (err) {
      setMemberPerformanceError(err instanceof Error ? err.message : '실적 조회에 실패했습니다.');
      setMemberPerformance(null);
    } finally { setMemberPerformanceBusy(false); }
  }

  function movePerformanceCalendarMonth(delta: number) {
    if (!calendarMonth) return;
    const [year, month] = calendarMonth.split('-').map(Number);
    const next = new Date(Date.UTC(year, month - 1 + delta, 1));
    const nextMonth = next.getUTCFullYear() + '-' + String(next.getUTCMonth() + 1).padStart(2, '0');
    setCalendarMonth(nextMonth);
    void loadMemberPerformance(performanceDiscordId, nextMonth);
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();

    const keyword = searchType === 'name' ? name.trim() : discordId.trim();
    if (!keyword) return;

    setBusy(true);
    setError('');
    setRecords([]);
    setRecord(null);

    try {
      const params = new URLSearchParams({
        type: searchType,
        q: keyword
      });

      const r = await fetch('/api/record-search?' + params.toString(), {
        cache: 'no-store'
      });

      const j = await r.json();

      if (!r.ok) throw new Error(j.error || '검색에 실패했습니다.');

      setRecords(j.records || []);
      if (role === 'guest') setPage('broker-records');

      if (!j.records?.length) {
        setError('검색된 중개 기록이 없습니다.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '검색 중 오류가 발생했습니다.');
    } finally {
      setBusy(false);
    }
  }

  async function loadBrokerRecordsForManager(discordId: string) {
    setBrokerManagerFilter(discordId);
    setBusy(true); setError(''); setRecords([]); setRecord(null);
    try {
      const params = new URLSearchParams({ type: 'discord', q: discordId });
      const response = await fetch('/api/record-search?' + params.toString(), { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '중개 기록을 불러오지 못했습니다.');
      const matched = (result.records || []).filter((item:any) => String(item.ticket?.broker_id || '') === discordId);
      setRecords(matched);
      if (!matched.length) setError('해당 관리자의 중개 기록이 없습니다.');
    } catch (err) { setError(err instanceof Error ? err.message : '중개 기록을 불러오지 못했습니다.'); }
    finally { setBusy(false); }
  }

  async function loadOwnRecords() {
    setBusy(true); setError(''); setRecords([]); setRecord(null);
    try {
      const response = await fetch('/api/record-search', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '중개기록을 불러오지 못했습니다.');
      setRecords(result.records || []);
      if (!result.records?.length) setError('본인이 구매자 또는 판매자로 참여한 중개기록이 없습니다.');
    } catch (err) { setError(err instanceof Error ? err.message : '중개기록을 불러오지 못했습니다.'); }
    finally { setBusy(false); }
  }

  async function deleteBrokerRecord(item: RecordData) {
    if (role !== 'admin') return;
    const ticket = item.ticket;
    const channelId = String(ticket?.channel_id || '');
    if (!channelId) { setError('기록의 채널 ID를 찾을 수 없어 삭제할 수 없습니다.'); return; }
    const transactionId = String(ticket?.transaction_id || object(ticket?.ticket_data).transaction_id || '');
    if (!window.confirm('이 중개기록을 DB에서 영구 삭제할까요?\\n\\n연결된 채팅 내역도 삭제되며, 중개 횟수와 중개비 수익에서도 제외됩니다. 이 작업은 복구할 수 없습니다.')) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/record-delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channelId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '중개기록 삭제에 실패했습니다.');
      setRecords(current => current.filter(row => String(row.ticket?.channel_id || '') !== channelId));
      setRecord(null);
      if (role === 'admin') { void loadAdminDashboard(); }
      setError(result.warning || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : '중개기록 삭제 중 오류가 발생했습니다.');
    } finally { setBusy(false); }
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

  const object = (value: any) => {
    if (!value) return {};
    if (typeof value === 'object') return value;
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  };

  const ticketData = object(t?.ticket_data || {});
  const isExchangeRecord = String(ticketData.brokerage_type || t?.brokerage_type || '') === '계교중개';
  const buyer = object(t?.buyer_info || data.buyer_info || data.buyer);
  const seller = object(t?.seller_info || data.seller_info || data.seller);
  const broker = object(t?.broker_info || data.broker_info || data.broker);
  const exchangeState = Number(ticketData.exchange_state || 0);
  const exchangeStageLabels: Record<number, string> = {
    0: '계교 진행 대기', 1: '거래자 1 → 중개자 양도 요청', 2: '중개자 수령 확인 대기',
    3: '거래자 1 양도 확인 대기', 4: '중개자 → 거래자 2 전달',
    5: '거래자 2 수령 확인 대기', 6: '양측 최종 확인'
  };
  const ticketBrokerageType = (ticket: any) => {
    const ticketData = object(ticket?.ticket_data);
    return String(ticketData.brokerage_type || ticket?.brokerage_type || '') === '계교중개' ? '계교중개' : '판구중개';
  };
  const filteredRecords = records.filter(item => brokerageFilter === 'all' || ticketBrokerageType(item.ticket) === brokerageFilter);

  const val = (obj: any, ...keys: string[]) => {
    for (const k of keys) {
      if (obj?.[k] !== undefined && obj?.[k] !== null && obj?.[k] !== '') {
        return String(obj[k]);
      }
    }
    return '정보 없음';
  };

  const personPhone = (person: any) => val(person, 'phone', 'phone_number', 'phoneNumber', 'mobile', 'mobile_number', 'tel', 'contact_number');

  const ticketNumber = (item: RecordData) => {
    const ticket = item.ticket;
    const d = object(ticket.ticket_data);
    return ticket.transaction_id || d.transaction_id || '중개번호 없음';
  };

  const personName = (ticket: any, role: string) => {
    const d = object(ticket.ticket_data);
    const p = object(ticket[role + '_info'] || d[role + '_info'] || d[role]);
    return val(p, 'real_name', 'name', 'full_name', 'username', 'nickname');
  };

  const personId = (ticket: any, role: string) => {
    const d = object(ticket.ticket_data);
    const p = object(ticket[role + '_info'] || d[role + '_info'] || d[role]);
    return val(ticket, role + '_id') !== '정보 없음'
      ? val(ticket, role + '_id')
      : val(p, 'discord_id', 'user_id', 'discord_user_id');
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
        {role === 'guest' ? <a className="admin-login-link" href="/login">관리자 로그인</a> : <button className="logout" onClick={logout}>로그아웃</button>}
      </header>

      {page !== 'home' && (
        <button type="button" className="back-button" onClick={() => setPage(page === 'performance-calendar' ? 'menu' : 'home')}>← {page === 'performance-calendar' ? '실적 메뉴로' : '메인으로'}</button>
      )}

      {page === 'home' && (
        <>
        {role === 'guest' ? (
          <section className="card section public-search-card">
            <h1>거래 기록 조회</h1>
            <p className="muted">조회할 디스코드 아이디를 입력해 주세요.</p>
            <form className="search" onSubmit={search}>
              <input value={discordId} onChange={e => setDiscordId(e.target.value)} inputMode="numeric" placeholder="디스코드 사용자 ID" minLength={5} maxLength={25} required />
              <button type="submit" disabled={busy}>{busy ? '검색 중...' : '검색'}</button>
            </form>
            {error && <p className="error">{error}</p>}
          </section>
        ) : role === 'admin' ? (
          <section className="admin-dashboard">
            <div className="admin-page-heading"><h1>관리자 메인</h1><p className="muted">전체 거래 및 계정 운영 현황</p></div>
            {adminDashboardError && <p className="error">{adminDashboardError}</p>}
            {adminDashboardBusy && <div className="empty">전체 현황 불러오는 중...</div>}
            <div className="admin-stat-grid">
              <div className="admin-stat"><small>이번 달 전체 횟수</small><strong>{adminDashboard?.current?.count ?? '—'}회</strong><span className={(adminDashboard?.changes?.count ?? 0) >= 0 ? 'positive' : 'negative'}>{adminDashboard ? ((adminDashboard.changes.count >= 0 ? '▲ ' : '▼ ') + Math.abs(adminDashboard.changes.count).toLocaleString('ko-KR') + '회 ' + (adminDashboard.changes.count >= 0 ? '증가' : '감소')) : '집계 중'}</span></div>
              <div className="admin-stat"><small>이번 달 전체 수입</small><strong>{adminDashboard ? Number(adminDashboard.current.income || 0).toLocaleString('ko-KR') + '원' : '—'}</strong><span className={(adminDashboard?.changes?.income ?? 0) >= 0 ? 'positive' : 'negative'}>{adminDashboard ? ((adminDashboard.changes.income >= 0 ? '▲ ' : '▼ ') + Math.abs(adminDashboard.changes.income).toLocaleString('ko-KR') + '원 ' + (adminDashboard.changes.income >= 0 ? '증가' : '감소')) : '집계 중'}</span></div>
              <div className="admin-stat"><small>저번 달 전체 횟수</small><strong>{adminDashboard?.previous?.count ?? '—'}회</strong></div>
              <div className="admin-stat"><small>저번 달 전체 수입</small><strong>{adminDashboard ? Number(adminDashboard.previous.income || 0).toLocaleString('ko-KR') + '원' : '—'}</strong></div>
            </div>
            <section className="admin-panel">
              <h2>계정 관리</h2>
              <button type="button" className="admin-menu-row" onClick={() => setPage('admin-accounts')}>
                <span className="admin-menu-icon">♧</span><span><b>중개인 계정 관리</b><small>계정 추가 · 수정 · 삭제</small></span><i>›</i>
              </button>
            </section>
            <section className="admin-panel">
              <h2>기록 관리</h2>
              {[
                ['중개','거래 내역 및 중개 실적','🤝'],
                ['시측','시측 내역 및 시측 실적','▤'],
                ['대판','대판 내역 및 실적','▣'],
                ['대필','대필 내역 및 실적','✎'],
                ['댈현','댈현 내역 및 실적','▧'],
                ['커미션','커미션 내역 및 실적','₩'],
                ['카톡','카톡 내역 및 실적','☏'],
                ['메시지','채팅 · 임베드 · 첨부파일','▤'],
                ['사용자','구매자 · 판매자 · 중개인 정보','♙']
              ].map(([service, description, icon]) => (
                <button key={service} type="button" className="admin-menu-row" onClick={() => {
                  setAdminManagerFilter('');
                  if (service === '중개') setPage('broker-records');
                  else if (service === '메시지') setPage('broker-records');
                  else if (service === '사용자') setPage('broker-records');
                  else openServiceRecords(service);
                }}>
                  <span className="admin-menu-icon">{icon}</span><span><b>{service === '메시지' || service === '사용자' ? service + ' 기록' : service + ' 기록'}</b><small>{description}</small></span><i>›</i>
                </button>
              ))}
            </section>
            <section className="admin-panel">
              <h2>관리자 로그</h2>
              <div className="admin-log-grid">
                <button type="button" className="admin-log-card" onClick={() => void loadAdminLogs('activity')}>
                  <b>▥ 이용로그</b><small>중개인들의 활동 및 수익 발생 내역</small><strong>실적 로그 확인 →</strong>
                </button>
                <button type="button" className="admin-log-card" onClick={() => void loadAdminLogs('search')}>
                  <b>⌕ 사용로그</b><small>일반 사용자들의 디스코드 ID 검색 기록</small><strong>검색 이용 로그 확인 →</strong>
                </button>
              </div>
            </section>

          </section>
        ) : role === 'user' ? (
          <section className="card section">
            <h1>중개기록</h1><p className="muted">본인이 구매자 또는 판매자로 참여한 중개기록만 확인할 수 있습니다.</p>
            <button type="button" className="home-record-button" onClick={() => { setPage('broker-records'); void loadOwnRecords(); }}>중개기록 보기</button>
          </section>
        ) : (
          <section className="home-layout">
            <button className="home-menu-button" onClick={() => { setPage('menu'); void loadMemberPerformance(''); void loadOverallPerformance(''); }}>
              <span className="home-menu-title">메뉴</span><span className="home-menu-description">실적 확인하기</span>
            </button>
            <div className="home-record-buttons">{['중개','시측','대판','대필','댈현','커미션','카톡'].map(service => <button key={service} className="home-record-button" onClick={() => { if (service === '중개') { setPage('broker-records'); void loadOwnRecords(); } else openServiceRecords(service); }}>{service}기록</button>)}</div>
          </section>
        )}
        </>
      )}

      {role !== 'user' && page === 'menu' && (
        <section className="card">
          <h1>실적 메뉴</h1>
          <p className="muted">조회할 실적을 선택해 주세요.</p>
          {role === 'admin' ? (
            <form className="search" onSubmit={e => { e.preventDefault(); void loadMemberPerformance(performanceDiscordId); void loadOverallPerformance(performanceDiscordId); }}>
              <input value={performanceDiscordId} onChange={e => setPerformanceDiscordId(e.target.value)} inputMode="numeric" placeholder="실적을 조회할 디스코드 ID" minLength={5} maxLength={25} required />
              <button type="submit" disabled={memberPerformanceBusy}>{memberPerformanceBusy ? '조회 중...' : '실적 검색'}</button>
            </form>
          ) : (
            <div className="field" style={{marginTop:16}}>
              <small>내 디스코드 ID 실적</small>
              <button type="button" onClick={() => void loadMemberPerformance('')} disabled={memberPerformanceBusy}>{memberPerformanceBusy ? '조회 중...' : '내 실적 조회'}</button>
            </div>
          )}
          {memberPerformanceError && <p className="error">{memberPerformanceError}</p>}
          {memberPerformance && <>
            <h2 style={{marginTop:20}}>디스코드 ID 실적 · {memberPerformance.discordId}</h2>
            <p className="muted">이번 달 1일~오늘 · 지난달 같은 날짜까지 비교</p>
            <div className="performance-type-grid" style={{gridTemplateColumns:'repeat(2,minmax(0,1fr))'}}>
              <div className="field"><small>이번 달 총합</small><strong>{memberPerformance.currentCount}회</strong></div>
              <div className="field"><small>이번 달 수입</small><strong>{Number(memberPerformance.currentIncome || 0).toLocaleString('ko-KR')}원</strong></div>
              <div className="field"><small>저번 달 대비 횟수</small><strong style={{color:memberPerformance.countChange > 0 ? '#16803c' : memberPerformance.countChange < 0 ? '#b42318' : '#758098'}}>{memberPerformance.countChange > 0 ? '↑ +' : memberPerformance.countChange < 0 ? '↓ ' : ''}{memberPerformance.countChange === 0 ? '변동 없음' : memberPerformance.countChange + '회'}</strong></div>
              <div className="field"><small>저번 달 대비 수익</small><strong style={{color:memberPerformance.incomeChange > 0 ? '#16803c' : memberPerformance.incomeChange < 0 ? '#b42318' : '#758098'}}>{memberPerformance.incomeChange > 0 ? '↑ +' : memberPerformance.incomeChange < 0 ? '↓ ' : ''}{memberPerformance.incomeChange === 0 ? '변동 없음' : Number(memberPerformance.incomeChange || 0).toLocaleString('ko-KR') + '원'}</strong></div>
            </div>
            <div style={{display:'flex',justifyContent:'flex-end',marginTop:14}}>
              <button type="button" onClick={() => setPage('performance-calendar')}>상세보기</button>
            </div>
          </>}

          {performanceBusy && <div className="empty">전체 실적 불러오는 중...</div>}
          {performanceError && <p className="error">{performanceError}</p>}
          {overallPerformance && <>
            <h2 style={{marginTop:24}}>전체 실적 현황</h2>
            <p className="muted">{overallPerformance.services.month} 완료 기준</p>
            <div className="performance-type-grid">
              <div className="field"><small>전체 이번 달 횟수</small><strong>{Number(overallPerformance.broker.count || 0) + Number(overallPerformance.services.count || 0)}회</strong></div>
              <div className="field"><small>전체 이번 달 수익</small><strong>{(Number(overallPerformance.broker.totalFee || 0) + Number(overallPerformance.services.totalIncome || 0)).toLocaleString('ko-KR')}원</strong></div>
            </div>
            <h2 style={{marginTop:20}}>서비스별 이번 달 실적</h2>
            <div style={{display:'grid', gap:9}}>
              <div className="field"><strong>중개 전체</strong><span>{overallPerformance.broker.count || 0}회 · {Number(overallPerformance.broker.totalFee || 0).toLocaleString('ko-KR')}원</span><small>판구 {overallPerformance.broker.typeStats?.['판구중개']?.count || 0}회 · 계교 {overallPerformance.broker.typeStats?.['계교중개']?.count || 0}회</small></div>
              {(overallPerformance.services.services || []).map((item:any) => <div className="field" key={item.service}><strong>{item.service}</strong><span>{item.count}회 · {Number(item.totalIncome || 0).toLocaleString('ko-KR')}원</span></div>)}
            </div>
          </>}
          <div className="performance-actions">
            <button type="button" onClick={() => { setPage('broker-performance'); void loadPerformance(); }}>중개실적 상세</button>
            <button type="button" onClick={() => setPage('situk-performance')}>시측실적 상세</button>
          </div>
        </section>
      )}

      {role !== 'user' && page === 'performance-calendar' && memberPerformance && (() => {
        const [year, month] = calendarMonth.split('-').map(Number);
        const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const dailyRecords = (memberPerformance.calendarRecords || []).filter((item:any) => item.date === selectedPerformanceDate);
        const dailyIncome = dailyRecords.reduce((sum:number, item:any) => sum + Number(item.income || 0), 0);
        const dailyCount = dailyRecords.length;
        const monthRecords = memberPerformance.calendarRecords || [];
        const monthIncome = monthRecords.reduce((sum:number, item:any) => sum + Number(item.income || 0), 0);
        return (
          <section className="card">
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
              <h1 style={{fontSize:24,margin:0}}>실적 달력</h1>
              <strong>{memberPerformance.discordId}</strong>
            </div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:20}}>
              <button type="button" className="secondary" onClick={() => movePerformanceCalendarMonth(-1)}>이전 달</button>
              <strong>{year}년 {month}월</strong>
              <button type="button" className="secondary" onClick={() => movePerformanceCalendarMonth(1)}>다음 달</button>
            </div>
            <p className="muted">선택한 달 수익 합계: {monthIncome.toLocaleString('ko-KR')}원</p>
            <div style={{display:'grid',gridTemplateColumns:'repeat(7,minmax(0,1fr))',gap:6,marginTop:14}}>
              {['일','월','화','수','목','금','토'].map(day => <div key={day} style={{textAlign:'center',fontSize:12,color:'#758098',fontWeight:700}}>{day}</div>)}
              {Array.from({length:firstWeekday},(_,i) => <div key={'blank-'+i} />)}
              {Array.from({length:daysInMonth},(_,i) => {
                const day = i + 1;
                const date = calendarMonth + '-' + String(day).padStart(2,'0');
                const rows = monthRecords.filter((item:any) => item.date === date);
                const income = rows.reduce((sum:number,item:any) => sum + Number(item.income || 0),0);
                return <button key={date} type="button" onClick={() => setSelectedPerformanceDate(date)}
                  style={{minHeight:64,padding:4,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:4,
                    background:selectedPerformanceDate===date?'#283d9b':rows.length?'#edf0f7':'#fff',
                    color:selectedPerformanceDate===date?'#fff':'#27334c',
                    border:'1px solid #dfe4ee',fontSize:13}}>
                  <span>{day}</span>
                  {rows.length>0 && <small style={{fontSize:10,lineHeight:1.2}}>{income.toLocaleString('ko-KR')}원</small>}
                </button>;
              })}
            </div>
            <section className="field" style={{marginTop:20}}>
              <h2>{selectedPerformanceDate} 실적</h2>
              <strong style={{fontSize:24}}>{dailyIncome.toLocaleString('ko-KR')}원</strong>
              <small>{dailyCount}건</small>
              {dailyRecords.length ? <div style={{display:'grid',gap:8,marginTop:12}}>
                {dailyRecords.map((item:any,index:number) => <div key={item.id+'-'+index} style={{display:'flex',justifyContent:'space-between',gap:12}}>
                  <span>{item.service}</span>
                  <strong>{Number(item.income || 0).toLocaleString('ko-KR')}원</strong>
                </div>)}
              </div> : <p className="muted">이 날짜에 완료된 실적이 없습니다.</p>}
            </section>
          </section>
        );
      })()}


      {role !== 'user' && page === 'service-records' && (
        <section className="card">
          <h1>{selectedService}기록</h1>
          <p className="muted">{role === 'admin' ? '등록된 관리자별 누적 횟수와 해당 관리자의 기록을 확인합니다.' : '디스코드 사용자 ID로 해당 서비스 기록을 조회합니다.'}</p>
          {role === 'admin' && <section className="manager-summary">
            <h2>등록된 관리자별 {selectedService} 횟수</h2>
            {(adminDashboard?.managerStats?.[selectedService] || []).length ? adminDashboard.managerStats[selectedService].map((manager:any) => (
              <button type="button" key={manager.discordId} className={adminManagerFilter === manager.discordId ? 'manager-stat-row selected' : 'manager-stat-row'}
                onClick={() => setAdminManagerFilter(current => current === manager.discordId ? '' : manager.discordId)}>
                <span><b>{manager.name}</b><small>Discord ID: {manager.discordId}</small></span><strong>{manager.count}회</strong>
              </button>
            )) : <div className="empty">등록된 관리자 또는 실적이 없습니다.</div>}
            {adminManagerFilter && <button type="button" className="secondary" onClick={() => setAdminManagerFilter('')}>전체 관리자 기록 보기</button>}
          </section>}
          {selectedService === '시측' && <div className="type-tabs">
            {(['all', '대필', '고번'] as const).map(type => <button type="button" key={type} className={situkType === type ? 'nav-active' : 'nav-button'} onClick={() => setSitukType(type)}>{type === 'all' ? '전체' : type}</button>)}
          </div>}
          {role === 'broker' && <form className="search" onSubmit={e => { e.preventDefault(); void loadServiceRecords(selectedService, serviceSearchId); }}>
            <input value={serviceSearchId} onChange={e => setServiceSearchId(e.target.value)} placeholder="디스코드 사용자 ID (비우면 전체)" />
            <button type="submit" disabled={serviceBusy}>{serviceBusy ? '조회 중...' : '검색'}</button>
          </form>}
          {serviceError && <p className="error">{serviceError}</p>}
          {serviceBusy ? <div className="empty">기록 불러오는 중...</div> : serviceRows.length ? (
            <div style={{display:'grid', gap:10, marginTop:18}}>
              {serviceRows.filter((row:any) => (selectedService !== '시측' || situkType === 'all' || row.subtype === situkType) && (!adminManagerFilter || row.admin_discord_id === adminManagerFilter)).map((row:any) => (
                <div className="field" key={row.id}>
                  <strong>{row.service}{row.subtype ? ' · ' + row.subtype : ''}</strong>
                  <small>{row.completed_at ? new Date(row.completed_at).toLocaleString('ko-KR') : '완료일 정보 없음'}</small>
                  <span>이용자 Discord ID: {row.discord_user_id}</span>
                  <span>담당자 Discord ID: {row.admin_discord_id || '정보 없음'}</span>
                  <strong>{Number(row.price_won || 0).toLocaleString('ko-KR')}원</strong>
                </div>
              ))}
            </div>
          ) : !serviceError ? <div className="empty">표시할 기록이 없습니다.</div> : null}
        </section>
      )}

      {role !== 'user' && page === 'broker-performance' && (
        <section className="card">
          <h1>중개실적</h1>
          <p className="muted">{performance?.month || '이번 달'} 중개 횟수와 중개비 수익</p>
          {performanceBusy && <div className="empty">실적 불러오는 중...</div>}
          {performanceError && <p className="error">{performanceError}</p>}
          {performance && <>
            <div className="performance-type-grid">
              <div className="field"><small>전체 중개 횟수</small><strong>{performance.count}회</strong></div>
              <div className="field"><small>전체 누적 중개비</small><strong>{Number(performance.totalFee || 0).toLocaleString('ko-KR')}원</strong></div>
              <div className="field brokerage-stat-pangu"><small>판구중개</small><strong>{performance.typeStats?.['판구중개']?.count || 0}회</strong><span>{Number(performance.typeStats?.['판구중개']?.totalFee || 0).toLocaleString('ko-KR')}원</span></div>
              <div className="field brokerage-stat-exchange"><small>계교중개</small><strong>{performance.typeStats?.['계교중개']?.count || 0}회</strong><span>{Number(performance.typeStats?.['계교중개']?.totalFee || 0).toLocaleString('ko-KR')}원</span></div>
            </div>
            <div className="field" style={{marginTop:12, display:'grid', gap:6}}>
              <small>지난달과 비교</small>
              {performance.comparison?.available
                ? <span>중개 {performance.comparison.countChange > 0 ? '+' : ''}{performance.comparison.countChange}회 · 중개비 {performance.comparison.feeChange > 0 ? '+' : ''}{Number(performance.comparison.feeChange || 0).toLocaleString('ko-KR')}원</span>
                : <span>{performance.comparison?.label || '비교 데이터 없음 (첫 달)'}</span>}
            </div>
            <h2 style={{marginTop:20}}>이번 달 거래 내역</h2>
            {performance.records?.length ? <div style={{display:'grid', gap:10}}>{performance.records.map((item:any, index:number) => <div className="field" key={`${item.transactionId}-${index}`}>
              <strong>중개번호: {item.transactionId}</strong>
              <small>{item.date}</small>
              <span>{item.brokerageType === '계교중개' ? `거래자 1: ${item.trader1 || item.seller} · 거래자 2: ${item.trader2 || item.buyer}` : `구매자: ${item.buyer} · 판매자: ${item.seller}`}</span>
              <span className="muted">유형: {item.brokerageType || '판구중개'}</span>
              <span>거래 내용: {item.activity}</span>
              <span>거래 금액: {item.amount}</span>
              <span>중개비: {Number(item.fee || 0).toLocaleString('ko-KR')}원</span>
            </div>)}</div> : <div className="empty">이번 달 거래 내역이 없습니다.</div>}
          </>}
          {performance?.role === 'admin' && <div style={{display:'grid', gap:10, marginTop:16}}>{(performance.brokers || []).map((b:any) => <div className="field" key={b.discordId}><strong>{b.name}</strong><small>Discord ID: {b.discordId}</small><span>{b.count}회 · {Number(b.totalFee || 0).toLocaleString('ko-KR')}원</span></div>)}</div>}
        </section>
      )}

      {role !== 'user' && page === 'situk-performance' && (
        <section className="card">
          <h1>시측실적</h1>
          <p className="muted">대필과 고번을 각각 표시하고 두 유형의 합산 실적도 표시합니다.</p>
          {performanceBusy && <div className="empty">시측 실적 불러오는 중...</div>}
          {performanceError && <p className="error">{performanceError}</p>}
          {servicePerformance && (() => {
            const situk = (servicePerformance.services || []).find((item:any) => item.service === '시측') || {count:0,totalIncome:0};
            const subtypes = servicePerformance.situkSubtypes || {};
            return <>
              <div className="performance-type-grid">
                <div className="field"><small>대필 실적</small><strong>{subtypes['대필']?.count || 0}회</strong><span>{Number(subtypes['대필']?.totalIncome || 0).toLocaleString('ko-KR')}원</span></div>
                <div className="field"><small>고번 실적</small><strong>{subtypes['고번']?.count || 0}회</strong><span>{Number(subtypes['고번']?.totalIncome || 0).toLocaleString('ko-KR')}원</span></div>
                <div className="field"><small>전체 합산</small><strong>{situk.count}회</strong><span>{Number(situk.totalIncome || 0).toLocaleString('ko-KR')}원</span></div>
              </div>
              <h2 style={{marginTop:20}}>담당자별 시측 실적</h2>
              {(servicePerformance.situkByAdmin || []).length ? <div style={{display:'grid',gap:9}}>{servicePerformance.situkByAdmin.map((item:any) => <div className="field" key={item.adminDiscordId}><strong>{item.adminDiscordId}</strong><span>{item.count}회 · {Number(item.totalIncome || 0).toLocaleString('ko-KR')}원</span><small>대필 {item.daepilCount || 0}회 · 고번 {item.gobunCount || 0}회</small></div>)}</div> : <div className="empty">담당자별 실적 데이터가 없습니다.</div>}
            </>;
          })()}
        </section>
      )}

      {role !== 'user' && page === 'situk-records' && (
        <section className="card">
          <h1>시측기록</h1>
          <p className="muted">시측 데이터는 별도 봇 연결 전입니다.</p>
          <div className="type-tabs">
            {(['all', '대필', '고번'] as const).map(type => (
              <button key={type} className={situkType === type ? 'nav-active' : 'nav-button'} onClick={() => setSitukType(type)}>{type === 'all' ? '전체' : type}</button>
            ))}
          </div>
          <button type="button" onClick={() => openServiceRecords('시측')}>시측 기록 불러오기</button>
        </section>
      )}

      {page === 'broker-records' && <>
      <section className="card">
        <h1>{role === 'user' ? '내 중개기록' : '중개 기록 조회'}</h1>
        <p className="muted">
          {role === 'user' ? '등록된 Discord ID로 본인 거래기록을 자동 조회합니다.' : role === 'admin' ? '등록된 관리자별 중개 횟수를 확인합니다.' : '실명 또는 디스코드 아이디로 참여한 중개 기록을 검색합니다.'}
        </p>
        <div className="brokerage-filter-tabs" aria-label="중개 유형 필터">
          {(['all', '판구중개', '계교중개'] as const).map(type => <button key={type} type="button" className={brokerageFilter === type ? 'nav-active' : 'nav-button'} onClick={() => { setBrokerageFilter(type); setRecord(null); }}>{type === 'all' ? '전체' : type}</button>)}
        </div>
        {role === 'admin' && <section className="manager-summary">
          <h2>등록된 관리자별 중개 실적</h2>
          {(adminDashboard?.managerStats?.['중개'] || []).length ? adminDashboard.managerStats['중개'].map((manager:any) => (
            <button type="button" key={manager.discordId} className="manager-stat-row" onClick={() => void loadBrokerRecordsForManager(manager.discordId)}>
              <span><b>{manager.name}</b><small>Discord ID: {manager.discordId}</small><small>판구 {manager.panGuCount || 0}회 · {Number(manager.panGuIncome || 0).toLocaleString('ko-KR')}원</small><small>계교 {manager.exchangeCount || 0}회 · {Number(manager.exchangeIncome || 0).toLocaleString('ko-KR')}원</small></span><strong>{manager.count}회</strong>
            </button>
          )) : <div className="empty">등록된 관리자 또는 중개 실적이 없습니다.</div>}
        </section>}

        {role === 'broker' && <><div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => {
              setSearchType('name');
              setError('');
              setRecords([]);
              setRecord(null);
            }}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: 8,
              border: '1px solid #5865f2',
              background: searchType === 'name' ? '#5865f2' : 'transparent',
              color: searchType === 'name' ? '#fff' : 'inherit',
              cursor: 'pointer'
            }}
          >
            실명 검색
          </button>

          <button
            type="button"
            onClick={() => {
              setSearchType('discord');
              setError('');
              setRecords([]);
              setRecord(null);
            }}
            style={{
              flex: 1,
              padding: 12,
              borderRadius: 8,
              border: '1px solid #5865f2',
              background: searchType === 'discord' ? '#5865f2' : 'transparent',
              color: searchType === 'discord' ? '#fff' : 'inherit',
              cursor: 'pointer'
            }}
          >
            디스코드 아이디 검색
          </button>
        </div>

        <form className="search" onSubmit={search}>
          {searchType === 'name' ? (
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="검색할 실명 입력"
              required
            />
          ) : (
            <input
              value={discordId}
              onChange={e => setDiscordId(e.target.value)}
              placeholder="디스코드 사용자 ID 입력"
              required
            />
          )}

          <button disabled={busy}>
            {busy ? '검색 중...' : '검색'}
          </button>
        </form>

        </>}
        {busy && <div className="empty">중개기록 불러오는 중...</div>}
        {error && <p className="error">{error}</p>}
      </section>

      {filteredRecords.length > 0 && (
        <section className="card section">
          <h2>{role === 'user' ? '중개기록' : '검색 결과'} ({filteredRecords.length}건)</h2>

          <div style={{ display: 'grid', gap: 12 }}>
            {filteredRecords.map((item, index) => {
              const ticket = item.ticket;

              return (
                <button
                  key={ticket.channel_id || index}
                  type="button"
                  onClick={() => setRecord(item)}
                  style={{
                    textAlign: 'left',
                    padding: 16,
                    borderRadius: 10,
                    border: '1px solid #5555',
                    background: 'transparent',
                    color: 'inherit',
                    cursor: 'pointer'
                  }}
                >
                  <strong>
                    {ticketBrokerageType(ticket)} · {ticketNumber(item)}
                  </strong>

                  {ticketBrokerageType(ticket) === '계교중개' ? <>
                    <div style={{ marginTop: 10, fontSize: 13 }}>거래자 1: {personName(ticket, 'seller')}</div>
                    <div style={{ fontSize: 13 }}>거래자 2: {personName(ticket, 'buyer')}</div>
                  </> : <>
                    <div style={{ marginTop: 10, fontSize: 13 }}>구매자: {personName(ticket, 'buyer')}</div>
                    <div style={{ fontSize: 13 }}>판매자: {personName(ticket, 'seller')}</div>
                  </>}
                  <div style={{ fontSize: 13 }}>
                    중개자: {personName(ticket, 'broker')}
                  </div>
                  <div className="muted" style={{ marginTop: 8, fontSize: 12 }}>
                    {role === 'user' ? '클릭하여 거래기록 확인' : `채팅 ${item.messages?.length || 0}개 · 클릭하여 상세 기록 확인`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {record && (
        <>
          <section className="card section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>{isExchangeRecord ? '계교중개 상세' : '판구중개 상세'}</h2>
              <div style={{display:'flex',gap:8}}>
                {role === 'admin' && <button type="button" className="logout" disabled={busy} onClick={() => void deleteBrokerRecord(record)}>기록 삭제</button>}
                <button type="button" className="logout" onClick={() => setRecord(null)}>닫기</button>
              </div>
            </div>

            <div className="grid">
              <div className="field">
                <small>중개번호</small>
                <strong>{ticketNumber(record)}</strong>
              </div>

              <div className="field">
                <small>{isExchangeRecord ? '거래자 2' : '구매자'}</small>
                <strong>{val(buyer, 'real_name', 'name', 'username', 'nickname')}</strong>
                <small>Discord ID: {isExchangeRecord ? (ticketData.trader2_id || '정보 없음') : personId(t, 'buyer')}</small>
                {(role === 'admin' || role === 'broker') && <small>전화번호: {personPhone(buyer)}</small>}
              </div>

              <div className="field">
                <small>{isExchangeRecord ? '거래자 1' : '판매자'}</small>
                <strong>{val(seller, 'real_name', 'name', 'username', 'nickname')}</strong>
                <small>Discord ID: {isExchangeRecord ? (ticketData.trader1_id || ticketData.opener || '정보 없음') : personId(t, 'seller')}</small>
                {(role === 'admin' || role === 'broker') && <small>전화번호: {personPhone(seller)}</small>}
              </div>

              <div className="field">
                <small>중개자</small>
                <strong>{val(broker, 'real_name', 'name', 'username', 'nickname')}</strong>
                <small>Discord ID: {personId(t, 'broker')}</small>
              </div>
            </div>
          </section>

          {isExchangeRecord && <section className="card section exchange-progress-card">
            <h2>계교 양도 진행</h2>
            <div className="exchange-current-stage"><small>현재 진행 단계</small><strong>{ticketData.status === 'completed' || ticketData.exchange_final_trader1 && ticketData.exchange_final_trader2 ? '양도 완료' : (exchangeStageLabels[exchangeState] || '진행 상태 확인 필요')}</strong></div>
            <div className="exchange-confirm-grid">
              <div className="field"><small>거래자 1 양도 확인</small><strong>{ticketData.exchange_trader1_confirmed ? '확인 완료' : '대기'}</strong></div>
              <div className="field"><small>거래자 2 양도 확인</small><strong>{ticketData.exchange_trader2_confirmed ? '확인 완료' : '대기'}</strong></div>
              <div className="field"><small>거래자 1 최종 확인</small><strong>{ticketData.exchange_final_trader1 ? '확인 완료' : '대기'}</strong></div>
              <div className="field"><small>거래자 2 최종 확인</small><strong>{ticketData.exchange_final_trader2 ? '확인 완료' : '대기'}</strong></div>
            </div>
            <div className="exchange-participants"><span>거래자 1 Discord ID: {ticketData.trader1_id || ticketData.opener || '정보 없음'}</span><span>거래자 2 Discord ID: {ticketData.trader2_id || '정보 없음'}</span><span>중개자 Discord ID: {t?.broker_id || ticketData.admin_id || '정보 없음'}</span></div>
          </section>}

          <section className="card section">
            <h2>채팅 내역 ({record.messages.length}개)</h2>

            {record.messages.length ? (
              <div className="messages">
                {record.messages.map((m: any) => (
                  <article className="msg" key={m.message_id || m.id}>
                    <div className="msghead">
                      <span>
                        {m.author_name || m.author_id || '작성자'} · {m.author_role || '역할 미지정'}
                      </span>
                      <span>
                        {m.created_at
                          ? new Date(m.created_at).toLocaleString('ko-KR')
                          : ''}
                      </span>
                    </div>

                    <div className="msgbody">
                      {m.content || '(내용 없음)'}
                    </div>
                    {(Array.isArray(m.embeds) ? m.embeds : m.embed ? [m.embed] : Array.isArray(m.raw_message?.embeds) ? m.raw_message.embeds : []).map((embed: any, embedIndex: number) => <div className="discord-embed" key={embedIndex}>
                      {embed.author?.name && <small className="discord-embed-author">{embed.author.name}</small>}
                      {embed.title && <strong>{embed.title}</strong>}
                      {embed.description && <p>{embed.description}</p>}
                      {Array.isArray(embed.fields) && embed.fields.map((field: any, fieldIndex: number) => <div className="discord-embed-field" key={fieldIndex}><b>{field.name}</b><span>{field.value}</span></div>)}
                      {embed.image?.url && <img src={embed.image.url} alt="임베드 이미지" />}
                      {embed.footer?.text && <small className="discord-embed-footer">{embed.footer.text}</small>}
                    </div>)}

                    {Array.isArray(m.attachments) &&
                      m.attachments.map((a: any, i: number) => {
                        const imageUrl = a.storage?.signed_url || a.signed_url || a.url || '';
                        const isImage = (a.content_type || a.contentType || '').startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(imageUrl);
                        return <div key={i} className="message-attachment">
                          {isImage && imageUrl ? <a href={imageUrl} target="_blank" rel="noreferrer"><img src={imageUrl} alt={a.filename || '채팅 첨부 이미지'} /></a> : <span>첨부: {a.filename || '파일'} {imageUrl ? <a href={imageUrl} target="_blank" rel="noreferrer">파일 열기</a> : ''}</span>}
                        </div>;
                      })}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty">저장된 채팅 내역이 없습니다.</div>
            )}
          </section>

          <section className="card section">
            <h2>증빙자료</h2>
            {(() => {
              const found: { url: string; label: string }[] = [];
              const seen = new Set<string>();
              const addLegacyDbUrl = (value: any, label: string) => {
                if (typeof value !== 'string') return;
                for (const url of value.split(/\s+/).filter(Boolean)) {
                  if ((url.startsWith('https://') || url.startsWith('http://')) && !seen.has(url)) {
                    seen.add(url); found.push({ url, label });
                  }
                }
              };
              const addStorage = (value: any, label: string) => {
                const storage = value?.storage && typeof value.storage === 'object' ? value.storage : value;
                const path = storage?.path || storage?.storage_path;
                const url = value?.signed_url || storage?.signed_url;
                if (typeof path !== 'string' || !path || typeof url !== 'string' || !(url.startsWith('https://') || url.startsWith('http://')) || seen.has(path)) return;
                seen.add(path); found.push({ url, label: value?.filename || storage?.filename || label });
              };
              const addList = (value: any, label: string, add: (v: any, l: string) => void) => {
                if (Array.isArray(value)) value.forEach(item => add(item, label));
                else if (value) add(value, label);
              };
              // Prefer permanent private-Storage objects. The API signs these URLs
              // afresh for each request, so the evidence remains viewable long-term.
              addList(ticketData.deposit_storage_images, '거래금 입금 증빙', addStorage);
              addList(ticketData.brokerage_deposit_storage_images, '중개비 입금 증빙', addStorage);
              const split = ticketData.brokerage_split_deposits && typeof ticketData.brokerage_split_deposits === 'object' ? ticketData.brokerage_split_deposits : {};
              for (const role of ['buyer', 'seller']) {
                addList(split[role]?.storage_images, role === 'buyer' ? '구매자 중개비 증빙' : '판매자 중개비 증빙', addStorage);
              }
              // Use expiring Discord CDN links only for historical rows that have
              // no permanent copy. Never show both a permanent image and its stale URL.
              if (found.length === 0) {
                addList(ticketData.deposit_images, '거래금 입금 증빙', addLegacyDbUrl);
                addLegacyDbUrl(ticketData.deposit_image, '거래금 입금 증빙');
                addList(ticketData.brokerage_deposit_images, '중개비 입금 증빙', addLegacyDbUrl);
                addLegacyDbUrl(ticketData.brokerage_deposit_image, '중개비 입금 증빙');
                for (const role of ['buyer', 'seller']) {
                  addList(split[role]?.images, role === 'buyer' ? '구매자 중개비 증빙' : '판매자 중개비 증빙', addLegacyDbUrl);
                  addLegacyDbUrl(split[role]?.image, role === 'buyer' ? '구매자 중개비 증빙' : '판매자 중개비 증빙');
                }
              }
              return found.length ? (
                <div className="evidence-gallery">
                  {found.map((item, i) => <a key={i} href={item.url} target="_blank" rel="noreferrer"><img src={item.url} alt={item.label} onError={e => { e.currentTarget.style.display = 'none'; }} /><small>{item.label}</small></a>)}
                </div>
              ) : <div className="empty">DB에 저장된 증빙자료가 없습니다.</div>;
            })()}
          </section><section className="card section">
            <h2>거래 정리</h2>
            <div className="grid">
              <div className="field">
                <small>거래 금액</small>
                <strong>{val(data, 'amount', 'transaction_amount', 'price', 'trade_amount')}</strong>
              </div>
            </div>
          </section>
        </>
      )}

      </>}

      {role === 'admin' && page === 'admin-accounts' && (
        <section className="card">
              <div className="account-heading"><div><h2>중개인 계정 관리</h2><p className="muted">관리자가 중개인 또는 일반 이용자 계정을 직접 등록합니다.</p></div><button type="button" className="secondary" onClick={() => void loadBrokerAccounts()} disabled={accountBusy}>목록 새로고침</button></div>
              <form className="account-form" onSubmit={createBrokerAccount}>
                <label>로그인 아이디<input value={brokerUsername} onChange={e => setBrokerUsername(e.target.value)} placeholder="예: broker01" pattern="[a-z0-9][a-z0-9_.-]{2,29}" minLength={3} maxLength={30} required /></label>
                <label>초기 비밀번호<input type="password" value={brokerPassword} onChange={e => setBrokerPassword(e.target.value)} placeholder="8자 이상" minLength={8} maxLength={72} required /></label>
                <div className="account-type-field"><span>계정 유형</span><div className="account-type-buttons"><button type="button" className={brokerAccountType === 'broker' ? 'account-type-active' : 'account-type-inactive'} onClick={() => setBrokerAccountType('broker')}>중개인</button><button type="button" className={brokerAccountType === 'user' ? 'account-type-active' : 'account-type-inactive'} onClick={() => setBrokerAccountType('user')}>일반 이용자</button></div></div>
                <label>디스코드 사용자 ID<input value={brokerDiscordId} onChange={e => setBrokerDiscordId(e.target.value)} placeholder="숫자 Discord ID" minLength={5} maxLength={25} required /></label>
                <button type="submit" disabled={accountBusy}>{accountBusy ? '처리 중...' : '계정 등록'}</button>
              </form>
              {accountError && <p className="error">{accountError}</p>}
              {accountNotice && <p className="success">{accountNotice}</p>}
              <h2 style={{marginTop:24}}>등록된 계정</h2>
              {brokerAccounts.length === 0 ? <div className="empty">{accountBusy ? '불러오는 중...' : '등록된 계정이 없습니다.'}</div> : <div className="account-list">{brokerAccounts.map(account => <div className="field account-row" key={account.username}><div className="account-details"><strong>{account.username}</strong><small>Discord ID: {account.discord_user_id}</small><small>유형: {account.account_type === 'user' ? '일반 이용자' : '중개인'}</small><small>{account.is_active ? '활성' : '비활성'}</small></div>{editingBrokerUsername === account.username ? <div className="account-edit"><label>디스코드 사용자 ID<input value={editingBrokerDiscordId} onChange={e => setEditingBrokerDiscordId(e.target.value)} inputMode="numeric" minLength={5} maxLength={25} placeholder="숫자 Discord ID" /></label><div className="account-actions"><button type="button" disabled={accountBusy} onClick={() => void saveBrokerDiscordId(account.username)}>저장</button><button type="button" className="secondary" disabled={accountBusy} onClick={() => { setEditingBrokerUsername(null); setEditingBrokerDiscordId(''); }}>취소</button></div></div> : <div className="account-actions"><button type="button" className="secondary" disabled={accountBusy} onClick={() => startEditBrokerAccount(account)}>수정</button><button type="button" className="danger-button" disabled={accountBusy} onClick={() => void deleteBrokerAccount(account)}>삭제</button></div>}</div>)}</div>}
            </section>
      )}

      {role === 'admin' && page === 'admin-logs' && <section className="card">
        <h1>{adminLogType === 'activity' ? '이용로그' : '사용로그'}</h1>
        <p className="muted">{adminLogType === 'activity' ? '관리자별 실제 활동 및 수익 발생 내역' : '검색된 디스코드 아이디와 검색 시간만 기록합니다.'}</p>
        {adminLogsBusy && <div className="empty">로그 불러오는 중...</div>}
        {adminLogsError && <p className="error">{adminLogsError}</p>}
        {adminLogs.length ? <div className="admin-log-list">{adminLogs.map((item:any,index:number) => <article className="field" key={item.id || index}><strong>{item.message}</strong><small>{item.created_at ? new Date(item.created_at).toLocaleString('ko-KR') : ''}</small></article>)}</div> : !adminLogsBusy && !adminLogsError ? <div className="empty">표시할 로그가 없습니다.</div> : null}
      </section>}

      <p className="footer">
        {role === 'guest' ? '일반 사용자 공개 조회' : `로그인 계정: ${email} · ${role === 'admin' ? '관리자 전체 권한' : role === 'broker' ? '담당 중개기록 조회 권한' : '본인 참여 중개기록 조회 권한'}`}
      </p>
    </main>
  );
}
