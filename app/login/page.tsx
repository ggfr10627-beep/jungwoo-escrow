import LoginForm from './login-form';

export default async function LoginPage({
  searchParams
}: {
  searchParams: Promise<{ denied?: string }>
}) {
  const params = await searchParams;

  return <LoginForm denied={params.denied === '1'} />;
}
