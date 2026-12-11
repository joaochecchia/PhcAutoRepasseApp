import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { KeyRound, Search, WifiOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { devAccessApi, type DevAccount, type DevApiKey } from '@/api/admin';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showDialog } from '@/components/dialog';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { StateView } from '@/components/state-view';
import { TextField } from '@/components/text-field';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

import { AdminGate } from './admin-gate';
import { formatDate, formatDateTime, formatInteger, roleLabels } from './format';
import { adminStyles, Tag } from './ui';

const accountsKey = ['admin', 'dev-access'] as const;
const scopeLabels: Record<string, string> = {
  'anuncios:leitura': 'Anúncios',
  'chat:leitura': 'Chat: ler',
  'chat:escrita': 'Chat: responder',
};
const statusLabels: Record<DevApiKey['status'], string> = { ATIVA: 'Ativa', EXPIRADA: 'Vencida', REVOGADA: 'Revogada' };
const revocationLabels: Record<NonNullable<DevApiKey['motivoRevogacao']>, string> = {
  PELO_DONO_DA_CHAVE: 'pela conta',
  PELA_EQUIPE: 'pela equipe',
  ACESSO_DEV_RETIRADO: 'acesso Dev retirado',
  VAZAMENTO: 'vazou num repositório público',
};

/**
 * Acesso à API Dev (AdminDevAccess do site; ADMIN e DONO). Conceder registra quem concedeu; retirar revoga todas as
 * chaves da conta na hora. As chaves são geradas pela própria conta no site ("Tokens de API").
 */
export function DevAccessScreen() {
  return (
    <AdminGate>
      <DevAccess />
    </AdminGate>
  );
}

function DevAccess() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const cache = useQueryClient();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState('');

  // A busca espera a pessoa parar de digitar.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const accounts = useQuery({
    queryKey: [...accountsKey, query],
    queryFn: ({ signal }) => devAccessApi.accounts(query, signal),
  });

  const change = useMutation({
    mutationFn: ({ account, grant }: { account: DevAccount; grant: boolean }) =>
      grant ? devAccessApi.grant(account.usuarioId) : devAccessApi.withdraw(account.usuarioId),
    onMutate: () => setSaved(''),
    onSuccess: (updated, { account, grant }) => {
      cache.setQueriesData<DevAccount[]>({ queryKey: accountsKey }, (list) =>
        list?.map((item) => (item.usuarioId === updated.usuarioId ? updated : item)),
      );
      cache.invalidateQueries({ queryKey: ['admin', 'dev-keys', account.usuarioId] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSaved(grant ? `Acesso Dev concedido a ${account.nome}.` : `Acesso Dev retirado de ${account.nome}; chaves revogadas.`);
    },
  });

  function confirm(account: DevAccount, grant: boolean) {
    showDialog({
      title: grant ? 'Conceder acesso Dev?' : 'Retirar acesso Dev?',
      message: grant
        ? `${account.nome} poderá gerar chaves da API Dev no site (só leitura: carros publicados, busca e estatísticas da própria conta).`
        : `Todas as chaves de ${account.nome} deixam de funcionar na hora.`,
      actions: [
        { label: 'Cancelar', kind: 'cancel' },
        { label: grant ? 'Conceder' : 'Retirar acesso', kind: grant ? 'default' : 'destructive', onPress: () => change.mutate({ account, grant }) },
      ],
    });
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[adminStyles.content, { paddingBottom: insets.bottom + space.xxl }]}>
      <AppText color="muted">
        Contas com acesso Dev geram chaves da API Dev em &quot;Tokens de API&quot;, no site. O papel da conta não muda.
      </AppText>
      <TextField
        label="Buscar conta"
        value={search}
        onChangeText={setSearch}
        placeholder="Nome ou e-mail"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        accessibilityLabel="Buscar conta por nome ou e-mail"
      />
      {saved ? <Notice tone="success" message={saved} /> : null}
      {change.isError ? <Notice tone="error" message={change.error.message} /> : null}
      {accounts.isError ? (
        <StateView icon={WifiOff} title="As contas não carregaram" message={accounts.error.message} actionLabel="Tentar de novo" onAction={() => accounts.refetch()} />
      ) : !accounts.data ? (
        <Skeleton height={120} rounded={radius.lg} />
      ) : accounts.data.length === 0 ? (
        <StateView
          icon={query ? Search : KeyRound}
          title={query ? 'Nenhuma conta encontrada' : 'Nenhuma conta com acesso Dev'}
          message={query ? 'Confira o nome ou o e-mail.' : 'Busque a conta pelo nome ou e-mail para conceder o acesso.'}
        />
      ) : (
        accounts.data.map((account) => (
          <View key={account.usuarioId} style={[adminStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.headRow}>
              <View style={adminStyles.flex}>
                <AppText variant="bodyStrong">{account.nome}</AppText>
                <AppText variant="caption" color="muted">
                  {account.email} · {roleLabels[account.papel] ?? account.papel}
                  {account.ativa ? '' : ' · bloqueada'}
                </AppText>
              </View>
              <Tag label={account.acessoDev ? 'Acesso Dev' : 'Sem acesso'} tone={account.acessoDev ? 'good' : 'neutral'} />
            </View>
            {account.acessoDev && account.concedidoEm ? (
              <AppText variant="caption" color="muted">
                Desde {formatDate(account.concedidoEm)}
                {account.concedidoPorNome ? ` por ${account.concedidoPorNome}` : ''} · {account.chavesAtivas}{' '}
                {account.chavesAtivas === 1 ? 'chave ativa' : 'chaves ativas'}
              </AppText>
            ) : null}
            <View style={styles.actions}>
              <Button
                label={open === account.usuarioId ? 'Ocultar chaves' : 'Ver chaves'}
                variant="secondary"
                onPress={() => setOpen(open === account.usuarioId ? null : account.usuarioId)}
                style={adminStyles.flex}
              />
              {account.acessoDev ? (
                <Button label="Retirar acesso" variant="secondary" disabled={change.isPending} onPress={() => confirm(account, false)} style={adminStyles.flex} />
              ) : (
                <Button label="Conceder acesso" disabled={change.isPending || !account.ativa} onPress={() => confirm(account, true)} style={adminStyles.flex} />
              )}
            </View>
            {open === account.usuarioId ? <AccountKeys usuarioId={account.usuarioId} onChanged={() => accounts.refetch()} /> : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

function AccountKeys({ usuarioId, onChanged }: { usuarioId: string; onChanged: () => void }) {
  const { colors } = useTheme();
  const keys = useQuery({
    queryKey: ['admin', 'dev-keys', usuarioId],
    queryFn: ({ signal }) => devAccessApi.keys(usuarioId, signal),
  });
  const revoke = useMutation({
    mutationFn: (chave: DevApiKey) => devAccessApi.revokeKey(chave.id),
    onSuccess: () => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      keys.refetch();
      onChanged();
    },
  });

  if (keys.isError) return <Notice tone="error" message={keys.error.message} />;
  if (!keys.data) return <Skeleton height={60} rounded={radius.md} />;
  if (keys.data.length === 0)
    return (
      <AppText variant="caption" color="muted">
        A conta ainda não gerou chaves.
      </AppText>
    );
  return (
    <View style={styles.keys}>
      {revoke.isError ? <Notice tone="error" message={revoke.error.message} /> : null}
      {keys.data.map((chave) => {
        const total = chave.usoPorRota.reduce((sum, item) => sum + item.requisicoes, 0);
        return (
          <View key={chave.id} style={[styles.key, { borderColor: colors.border }]}>
            <View style={styles.headRow}>
              <View style={adminStyles.flex}>
                <AppText variant="bodyStrong">{chave.nome}</AppText>
                <AppText variant="caption" color="muted">
                  {chave.prefixo}…{chave.escopos?.length ? ` · ${chave.escopos.map((e) => scopeLabels[e] ?? e).join(', ')}` : ''}
                </AppText>
              </View>
              <Tag label={statusLabels[chave.status]} tone={chave.status === 'ATIVA' ? 'good' : 'neutral'} />
            </View>
            <AppText variant="caption" color="muted">
              Criada {formatDateTime(chave.criadaEm)} · {chave.status === 'EXPIRADA' ? 'venceu' : 'vence'} {formatDateTime(chave.expiraEm)}
            </AppText>
            <AppText variant="caption" color="muted">
              {chave.ultimoUsoEm ? `Último uso ${formatDateTime(chave.ultimoUsoEm)}${chave.ultimoIp ? ` · ${chave.ultimoIp}` : ''}` : 'Nunca usada'}
              {total ? ` · ${formatInteger(total)} requisições em 30 dias` : ''}
            </AppText>
            {chave.revogadaEm && chave.motivoRevogacao ? (
              <AppText variant="caption" color="muted">
                Revogada {formatDate(chave.revogadaEm)} · {revocationLabels[chave.motivoRevogacao]}
              </AppText>
            ) : null}
            {chave.status === 'ATIVA' ? (
              <Button
                label="Revogar"
                variant="ghost"
                loading={revoke.isPending && revoke.variables?.id === chave.id}
                onPress={() =>
                  showDialog({
                    title: 'Revogar a chave?',
                    message: `"${chave.nome}" (${chave.prefixo}…) para de funcionar na hora.`,
                    actions: [
                      { label: 'Cancelar', kind: 'cancel' },
                      { label: 'Revogar', kind: 'destructive', onPress: () => revoke.mutate(chave) },
                    ],
                  })
                }
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
  keys: { gap: space.sm, marginTop: space.xs },
  key: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm, gap: 2 },
});
