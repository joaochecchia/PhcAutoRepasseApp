import { useQuery, type QueryClient } from '@tanstack/react-query';

import { authApi } from '@/api/auth';
import { apiOrigin } from '@/api/client';
import { useSession } from '@/hooks/use-session';

/** Chave do cache da conta logada (perfil completo). Não confundir com o perfil público de um vendedor. */
export const accountQueryKey = (usuarioId: string | null) => ['account', usuarioId] as const;

/** Perfil da pessoa logada (GET /usuarios/{id}); sem sessão, fica parado. */
export function useAccount() {
  const session = useSession();
  const usuarioId = session.status === 'authenticated' ? session.user.usuarioId : null;
  const query = useQuery({
    queryKey: accountQueryKey(usuarioId),
    queryFn: ({ signal }) => authApi.profile(usuarioId!, signal),
    enabled: Boolean(usuarioId),
  });
  return { ...query, usuarioId };
}

const photoRevisionKey = (usuarioId: string | null) => ['account-photo-revision', usuarioId] as const;

/**
 * Foto da pessoa logada (GET /perfis/{id}/foto, 404 sem foto), com uma versão no endereço: a mesma em todas as
 * telas, renovada a cada abertura do app e depois de enviar uma foto nova, para não mostrar a antiga do cache.
 */
export function useAccountPhotoUri() {
  const session = useSession();
  const usuarioId = session.status === 'authenticated' ? session.user.usuarioId : null;
  const revision = useQuery({
    queryKey: photoRevisionKey(usuarioId),
    queryFn: () => Date.now(),
    enabled: Boolean(usuarioId),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return usuarioId && revision.data ? `${apiOrigin}/api/v1/perfis/${usuarioId}/foto?v=${revision.data}` : null;
}

/** Depois de enviar uma foto nova: todas as telas passam a buscar a nova. */
export function refreshAccountPhoto(queryClient: QueryClient, usuarioId: string) {
  queryClient.setQueryData(photoRevisionKey(usuarioId), Date.now());
}
