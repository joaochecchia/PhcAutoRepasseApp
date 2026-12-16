import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { startChat, stopChat } from '@/api/chat-socket';
import { DialogHost } from '@/components/dialog';
import { PermissionSheetHost } from '@/components/permission-sheet';
import { InAppNoticeHost } from '@/components/in-app-notice';
import { ModalBackButton } from '@/components/modal-back-button';
import { SplashOverlay } from '@/components/splash-overlay';
import { FavoritesProvider } from '@/hooks/use-favorites';
import { IntroProvider } from '@/hooks/use-intro';
import { useOnboardingGate } from '@/hooks/use-onboarding';
import { PushNotifications } from '@/hooks/use-push';
import { SessionProvider, useSession } from '@/hooks/use-session';
import { AppThemeProvider, useTheme } from '@/hooks/use-theme';
import { Onboarding } from '@/screens/onboarding';
import { palette } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  // Fundo da raiz no tema do sistema, o mesmo da splash nativa, para a passagem não piscar.
  const rootBg = palette[useColorScheme() === 'dark' ? 'dark' : 'light'].bg;
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
      }),
  );

  // Sem as fontes a splash nativa continua na tela; se falharem, segue com a fonte do sistema.
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
      <QueryClientProvider client={queryClient}>
        <AppThemeProvider>
          <SessionProvider>
            <FavoritesProvider>
              <IntroProvider>
                <AppShell />
              </IntroProvider>
            </FavoritesProvider>
          </SessionProvider>
        </AppThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Só monta a navegação depois de saber se há sessão guardada no aparelho (leitura do armazenamento seguro, poucos
 * milissegundos). Até lá a splash nativa continua na tela, então a home nunca pisca para quem vai cair no login.
 * Com sessão guardada, a home abre enquanto a renovação termina; se o servidor recusar, a navegação vai para o login.
 *
 * A apresentação (Onboarding) aparece uma vez por aparelho para todo mundo, com ou sem conta: para quem acabou de
 * instalar é a primeira tela, e quem já usa o app a vê uma vez depois de atualizar. Enquanto ela está na tela, a
 * navegação não é montada; ao concluir ou pular, abre a home (com sessão) ou o login (sem sessão).
 */
function AppShell() {
  const session = useSession();
  const [onboarding, finishOnboarding] = useOnboardingGate();
  if ((session.status === 'loading' && !session.restoring) || onboarding === 'loading') return null;
  return (
    <>
      {onboarding === 'show' ? <Onboarding onDone={finishOnboarding} /> : <Navigation signedIn={session.status !== 'anonymous'} />}
      <ChatConnection />
      {/* Toque num push abre uma tela: espera a navegação existir (depois da apresentação). */}
      {onboarding === 'show' ? null : <PushNotifications />}
      <InAppNoticeHost />
      <DialogHost />
      <PermissionSheetHost />
      <SplashOverlay ready />
    </>
  );
}

/** Chat em tempo real enquanto houver sessão; sai da conta, desconecta. */
function ChatConnection() {
  const status = useSession().status;
  useEffect(() => {
    if (status === 'authenticated') startChat();
    else if (status === 'anonymous') stopChat();
  }, [status]);
  return null;
}

/** Rotas com presentation: 'modal' abaixo. Mantenha as duas listas iguais. */
const MODAL_ROUTES = new Set([
  'comprar/[id]',
  'denunciar',
  'cadastro',
  'redefinir-senha',
  'minha-conta/excluir',
  'minha-conta/email',
  'admin/usuarios/novo',
  'anunciar',
]);

/**
 * No iOS, um modal e tudo o que é aberto por cima dele aparecem como folhas empilhadas, sem o voltar do sistema.
 * Essas telas ganham a seta de sair (ModalBackButton). Na primeira montagem a tela recém-aberta ainda não está
 * na pilha devolvida pela navegação; nesse caso ela está no topo e todas as rotas da pilha ficam abaixo dela.
 */
function opensAsModal(routes: readonly { key: string; name: string }[], route: { key?: string; name: string }) {
  if (MODAL_ROUTES.has(route.name)) return true;
  const index = routes.findIndex((item) => item.key === route.key);
  const below = index >= 0 ? routes.slice(0, index) : routes;
  return below.some((item) => MODAL_ROUTES.has(item.name));
}

/**
 * O app exige conta (decisão de 04/12/2026): sem sessão, tudo o que está em Stack.Protected vira um redirecionamento
 * para /entrar, que é a primeira tela. Entrar, a volta do Google, o cadastro e a senha ficam fora da proteção: o
 * cadastro com a Apple termina numa etapa própria já com a sessão aberta, e a troca de senha encerra a sessão e ainda
 * mostra a confirmação. Sair da conta (ou a sessão cair) leva ao login sozinho.
 */
function Navigation({ signedIn }: { signedIn: boolean }) {
  const { colors, scheme } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, primary: colors.red, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border },
      }}>
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Stack
          // No iOS, o diálogo e a folha de permissão da raiz não abrem por cima de uma folha (modal): cada tela que
          // abre como folha monta os seus. A tela fica sempre no mesmo lugar da árvore para não remontar.
          screenLayout={({ navigation, route, children }) => (
            <>
              {children}
              {Platform.OS === 'ios' && opensAsModal(navigation.getState().routes, route) ? (
                <>
                  <DialogHost />
                  <PermissionSheetHost />
                </>
              ) : null}
            </>
          )}
          screenOptions={({ navigation, route }) => ({
            contentStyle: { backgroundColor: colors.bg },
            headerTintColor: colors.red,
            // Só a seta no voltar: sem título, o iOS mostraria o nome da tela anterior ou da rota.
            headerBackButtonDisplayMode: 'minimal',
            // No iOS 26 o cabeçalho padrão é de vidro (transparente) e a tela começa por baixo dele.
            // Opaco, o react-native-screens desconta a altura da barra pela área segura em toda tela.
            headerTransparent: false,
            ...(Platform.OS === 'ios' && opensAsModal(navigation.getState().routes, route)
              ? { headerLeft: () => <ModalBackButton onPress={() => navigation.goBack()} /> }
              : null),
          })}>
          <Stack.Protected guard={signedIn} redirectTo="/entrar">
            {/* Sem cabeçalho, mas com título: é o que o menu do voltar (toque longo) lista no lugar da rota. */}
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'PHC Auto', animation: 'fade' }} />
            <Stack.Screen name="anuncio/[id]" options={{ headerShown: false, title: 'Anúncio' }} />
            <Stack.Screen name="lote/[id]" options={{ headerShown: false, title: 'Lote' }} />
            <Stack.Screen name="privacidade" options={{ title: 'Privacidade', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="planos" options={{ title: 'Meu plano', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="comprar/[id]" options={{ presentation: 'modal', title: 'Comprar veículo', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="minhas-compras/index" options={{ title: 'Minhas compras', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="minhas-compras/[id]" options={{ title: 'Compra', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="consultas-completas/index" options={{ title: 'Consultas completas', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="consultas-completas/[id]" options={{ title: 'Consulta completa', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="tabela-fipe" options={{ title: 'Tabela FIPE', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="consulta-placa" options={{ title: 'Consulta por placa', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="patio" options={{ title: 'Pátio PHC Auto', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="lojistas" options={{ title: 'Lojistas', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="loja/[slug]" options={{ title: 'Loja', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="denunciar" options={{ presentation: 'modal', title: 'Denunciar', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="minha-conta/index" options={{ title: 'Minha conta', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="minha-conta/excluir" options={{ presentation: 'modal', title: 'Excluir conta', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="minha-conta/email" options={{ presentation: 'modal', title: 'E-mail', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="avisos" options={{ title: 'Avisos', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="notificacoes" options={{ title: 'Notificações', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="fila-espera" options={{ title: 'Fila de espera', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="meus-anuncios/index" options={{ title: 'Meus anúncios', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="meus-anuncios/[id]" options={{ title: 'Editar anúncio', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="meus-anuncios/lote/[id]" options={{ title: 'Editar lote', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="meus-anuncios/estatisticas" options={{ title: 'Estatísticas', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="mensagens/index" options={{ title: 'Mensagens', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="mensagens/[id]" options={{ title: 'Conversa', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/index" options={{ title: 'Painel administrativo', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/observabilidade" options={{ title: 'Observabilidade', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/usuarios/index" options={{ title: 'Usuários', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/usuarios/[id]" options={{ title: 'Conta', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/usuarios/novo" options={{ presentation: 'modal', title: 'Novo usuário', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/limite" options={{ title: 'Limite de anúncios', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/api-dev" options={{ title: 'API Dev', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/impulsos" options={{ title: 'Impulsionados', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/promocoes" options={{ title: 'Promoções', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/banners/index" options={{ title: 'Banners', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/banners/[id]" options={{ title: 'Banner', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/denuncias" options={{ title: 'Denúncias', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/fotos" options={{ title: 'Fotos em revisão', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/conversas/index" options={{ title: 'Conversas', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen name="admin/conversas/[id]" options={{ title: 'Conversa', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
            <Stack.Screen
              name="anunciar"
              options={{
                presentation: 'modal',
                title: 'Anunciar veículo',
                headerShadowVisible: false,
                headerTitleStyle: { color: colors.text },
              }}
            />
          </Stack.Protected>
          {/* Primeira tela de quem não tem sessão: tela cheia, sem cabeçalho, entra e sai com esmaecimento. */}
          <Stack.Screen name="entrar" options={{ headerShown: false, title: 'Entrar', animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="auth" options={{ headerShown: false, animation: 'none' }} />
          <Stack.Screen name="cadastro" options={{ presentation: 'modal', title: 'Criar conta', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
          <Stack.Screen name="redefinir-senha" options={{ presentation: 'modal', title: 'Senha', headerShadowVisible: false, headerTitleStyle: { color: colors.text } }} />
        </Stack>
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
