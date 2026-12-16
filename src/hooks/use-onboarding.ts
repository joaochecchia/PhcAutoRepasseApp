import { useCallback, useEffect, useState } from 'react';

import { secureStorage } from '@/api/secure-storage';

/**
 * Liga ou desliga a apresentação do primeiro acesso (7 páginas, mostrada uma vez por aparelho para todo mundo, com
 * ou sem conta; ver AppShell em `src/app/_layout.tsx`). É o único ponto: com `false`, o app abre direto na home ou no
 * login, como antes de 15/12/2026.
 */
export const ONBOARDING_ENABLED = true;

/**
 * Marca, neste aparelho, que a apresentação já foi vista. Não é dado sensível; fica no mesmo armazenamento do app.
 * Trocar o nome (v2, v3...) faz todo mundo ver a apresentação mais uma vez.
 */
const SEEN_KEY = 'phc.apresentacao.vista.v2';

function markOnboardingSeen() {
  secureStorage.set(SEEN_KEY, '1').catch(() => undefined);
}

/**
 * Se a apresentação deve aparecer: só sem a marca de vista. Se o armazenamento não responder, não mostra (melhor
 * pular a apresentação do que repeti-la para quem já viu).
 */
export function useOnboardingGate() {
  const [state, setState] = useState<'loading' | 'show' | 'skip'>(ONBOARDING_ENABLED ? 'loading' : 'skip');
  useEffect(() => {
    if (!ONBOARDING_ENABLED) return;
    let alive = true;
    secureStorage
      .read(SEEN_KEY)
      .then((value) => alive && setState(value ? 'skip' : 'show'))
      .catch(() => alive && setState('skip'));
    return () => {
      alive = false;
    };
  }, []);
  const finish = useCallback(() => {
    markOnboardingSeen();
    setState('skip');
  }, []);
  return [state, finish] as const;
}
