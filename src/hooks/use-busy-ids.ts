import { useCallback, useRef, useState } from 'react';

/**
 * Ações por item que podem correr ao mesmo tempo em uma lista (publicar um anúncio enquanto outro é excluído):
 * cada id fica ocupado só durante a própria ação e um segundo clique no mesmo item é ignorado.
 */
export function useBusyIds() {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set());
  // Conferência síncrona: dois cliques seguidos chegam antes de o estado ser atualizado.
  const running = useRef(new Set<string>());

  const run = useCallback(async (id: string, task: () => Promise<void>) => {
    if (running.current.has(id)) return;
    running.current.add(id);
    setIds(new Set(running.current));
    try {
      await task();
    } finally {
      running.current.delete(id);
      setIds(new Set(running.current));
    }
  }, []);

  const isBusy = useCallback((id: string) => ids.has(id), [ids]);
  return { isBusy, run, count: ids.size };
}
