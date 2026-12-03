import { getCurrentSession } from '@/lib/admin';
import Dashboard from './ui-dashboard';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const session = await getCurrentSession();
  return (
    <Dashboard
      email={session?.role === 'admin' ? '공용 관리자' : session?.username || '방문자'}
      role={session?.role || 'guest'}
    />
  );
}
