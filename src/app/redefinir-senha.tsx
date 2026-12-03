import { useLocalSearchParams } from 'expo-router';

import { PasswordScreen } from '@/screens/password';

/**
 * /redefinir-senha: esqueci a senha. Com origem=perfil: troca de senha de quem está logado; com modo=criar, a
 * primeira senha de uma conta criada com Google ou Apple.
 */
export default function PasswordRoute() {
  const { origem, modo } = useLocalSearchParams<{ origem?: string; modo?: string }>();
  const change = origem === 'perfil';
  return <PasswordScreen change={change} create={change && modo === 'criar'} />;
}
