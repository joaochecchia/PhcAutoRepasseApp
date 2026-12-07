import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { renewSession } from '@/api/client';
import { sessionStore, type SessionUser } from '@/api/session-store';

/**
 * Restaura a sessão ao abrir o app e a renova ao voltar do segundo plano. Cada renovação empurra o prazo de 90 dias
 * no backend: abrir o app é o que mantém a pessoa conectada.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let active = true;
    async function restore() {
      let user: SessionUser | null;
      let refresh: string | null;
      try {
        user = await sessionStore.storedUser();
        refresh = await sessionStore.refreshToken();
      } catch {
        // Ler falhou não é o mesmo que não ter sessão: apagar aqui tirava a pessoa da conta depois de atualizar o app.
        if (active) sessionStore.markUnreadable();
        return;
      }
      if (!refresh || !user) {
        if (active) await sessionStore.clear();
        return;
      }
      if (active) sessionStore.markRestoring();
      try {
        await renewSession();
      } catch {
        // Sem rede: continua logado com o que está no aparelho e renova quando houver conexão.
        if (active) sessionStore.restoreOffline(user);
      }
    }
    restore();

    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      if (sessionStore.getState().status !== 'authenticated' || sessionStore.accessToken()) return;
      renewSession().catch(() => undefined);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return children;
}

export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.getState, sessionStore.getState);
}

/** Papéis com acesso ao painel administrativo (a autorização de verdade é do backend). */
export function isStaff(papel: string | undefined) {
  return papel === 'ADMIN' || papel === 'DONO';
}
