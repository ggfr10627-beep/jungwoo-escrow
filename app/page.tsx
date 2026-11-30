
import { redirect } from 'next/navigation';
import { isAllowedAdmin } from '@/lib/admin';
import Dashboard from './ui-dashboard';

export default async function Home() {
  const allowed = await isAllowedAdmin();

  if (!allowed) {
    redirect('/login');
  }

  return <Dashboard email="공용 관리자" />;
}
