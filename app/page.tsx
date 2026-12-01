
import { redirect } from 'next/navigation';
import { getCurrentSession } from '@/lib/admin';
import Dashboard from './ui-dashboard';

export default async function Home() {
  const session = await getCurrentSession();

  if (!session) redirect('/login');

  return (
    <Dashboard
      email={session.role === 'admin' ? '공용 관리자' : session.username}
      role={session.role}
    />
  );
}
