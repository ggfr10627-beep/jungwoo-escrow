import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: '중개 기록 관리', description: '중개 기록 조회 시스템' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
