import { useCallback, useState } from 'react';

/**
 * Spinner do "puxar para atualizar" só enquanto a atualização pedida pela pessoa corre. Ligado ao `isRefetching` da
 * consulta, ele aparecia em toda recarga em segundo plano (depois de publicar, excluir ou aprovar, ou ao voltar para o
 * app) e, no iOS, empurrava a lista para baixo como se a tela inteira recarregasse.
 */
export function usePullRefresh() {
  const [refreshing, setRefreshing] = useState(false);
  const run = useCallback(async (refresh: () => Promise<unknown>) => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }, []);
  return { refreshing, run };
}
