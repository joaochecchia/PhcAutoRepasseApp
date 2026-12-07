import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { ChevronRight, FileSearch, LockKeyhole, WifiOff } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fullReportsApi, fullReportsQueryKey } from '@/api/full-reports';
import { AppText } from '@/components/app-text';
import { Skeleton } from '@/components/skeleton';
import { StateView } from '@/components/state-view';
import { formatDate } from '@/data/plans';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useSession } from '@/hooks/use-session';
import { useTheme } from '@/hooks/use-theme';
import { radius, space, touch } from '@/theme';
import { FullReportStatusPill, PlateChip, plateLabel, SiteNotice, statusLabels, storeNote } from './status';

/**
 * Histórico de consultas completas da conta (FullReportList do site). Só de consumo, como o Meu plano: placa, data
 * e situação, sem preço e sem botão de nova consulta. Tocar abre o andamento e o laudo.
 */
export function FullReportsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const signedIn = useSession().status === 'authenticated';
  const pull = usePullRefresh();
  const list = useQuery({
    queryKey: fullReportsQueryKey,
    queryFn: ({ signal }) => fullReportsApi.list(signal),
    enabled: signedIn,
  });

  if (!signedIn)
    return (
      <StateView
        icon={LockKeyhole}
        title="Entre na sua conta"
        message="Suas consultas completas ficam aqui, com o laudo e o PDF."
        actionLabel="Entrar"
        onAction={() => router.push('/entrar')}
      />
    );
  if (list.isPending)
    return (
      <View style={[styles.content, { backgroundColor: colors.bg }]}>
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} height={76} rounded={radius.lg} />
        ))}
      </View>
    );
  if (list.isError)
    return (
      <StateView
        icon={WifiOff}
        title="Suas consultas não carregaram"
        message={list.error.message}
        actionLabel="Tentar de novo"
        onAction={() => list.refetch()}
      />
    );

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xl }]}
      data={list.data}
      keyExtractor={(item) => item.id}
      refreshControl={
        <RefreshControl refreshing={pull.refreshing} onRefresh={() => void pull.run(() => list.refetch())} tintColor={colors.red} />
      }
      ListHeaderComponent={<SiteNotice />}
      ListEmptyComponent={
        <StateView
          icon={FileSearch}
          title="Nenhuma consulta completa"
          message="As consultas completas da sua conta aparecem aqui, com o laudo e o PDF."
          compact
        />
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() => router.push(`/consultas-completas/${encodeURIComponent(item.id)}` as Href)}
          accessibilityRole="button"
          accessibilityLabel={`Placa ${plateLabel(item.placa)}, ${statusLabels[item.status]}, pedida em ${formatDate(item.criadoEm)}`}
          accessibilityHint={item.laudoDisponivel ? 'Abre o laudo' : 'Abre o andamento da consulta'}
          style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.subtle : colors.surface, borderColor: colors.border }]}>
          <PlateChip plate={item.placa} small />
          <View style={styles.flex}>
            <AppText variant="caption" color="muted">
              {item.laudoDisponivel ? 'Laudo pronto' : 'Consulta completa'} · {formatDate(item.criadoEm)}
            </AppText>
            <FullReportStatusPill status={item.status} />
          </View>
          <ChevronRight size={18} color={colors.muted} />
        </Pressable>
      )}
      ListFooterComponent={
        <AppText variant="caption" color="muted" style={styles.footer}>
          {storeNote}
        </AppText>
      }
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  content: { padding: space.lg, gap: space.md, flexGrow: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    minHeight: touch,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  footer: { marginTop: space.sm },
});
