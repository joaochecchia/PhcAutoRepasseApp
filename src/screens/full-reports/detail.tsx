import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { CircleCheck, LoaderCircle, SearchX, WifiOff, XCircle } from 'lucide-react-native';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fullReportsApi, fullReportsQueryKey, type FullReport, type FullReportBaseStatus } from '@/api/full-reports';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showDialog } from '@/components/dialog';
import { Notice } from '@/components/notice';
import { SupportWhatsApp } from '@/components/payment/support-whatsapp';
import { Skeleton } from '@/components/skeleton';
import { StateView } from '@/components/state-view';
import { formatDate } from '@/data/plans';
import { useTheme } from '@/hooks/use-theme';
import type { Colors } from '@/theme';
import { radius, space } from '@/theme';
import { FullReportLaudo } from './report';
import { FullReportStatusPill, PlateChip, plateLabel, SiteNotice, statusMessage, storeNote } from './status';

const baseText: Record<FullReportBaseStatus, string> = {
  PENDENTE: 'Consultando…',
  OK: 'Respondeu',
  NAO_ENCONTRADO: 'Sem registro do veículo',
  FALHOU: 'Não respondeu',
};

/**
 * Pagamento feito no site (Pix e cartão confirmam em segundos) e bases consultando (até um minuto, ou horas com a base
 * nacional em manutenção): consulta de novo enquanto a tela está aberta. O boleto compensa em dias.
 */
const pollEvery = (report: FullReport | undefined) => {
  if (!report) return false;
  if (report.status === 'PAGA') return 5000;
  if (report.status === 'AGUARDANDO_PAGAMENTO' && !report.boleto) return 6000;
  return false;
};

/**
 * Uma consulta completa (FullReportDetail do site, sem a parte de pagar): situação, andamento das três bases e,
 * concluída, o laudo e o PDF. Com o pagamento em aberto, só mostra que está aguardando e permite desistir.
 */
export function FullReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const report = useQuery({
    queryKey: ['full-report', id],
    queryFn: async ({ signal }) => {
      const next = await fullReportsApi.get(id, signal);
      const before = queryClient.getQueryData<FullReport>(['full-report', id]);
      if (before && before.status !== next.status) {
        if (next.status === 'CONCLUIDA') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        queryClient.invalidateQueries({ queryKey: fullReportsQueryKey });
      }
      return next;
    },
    refetchInterval: (query) => pollEvery(query.state.data),
  });
  const cancel = useMutation({
    mutationFn: () => fullReportsApi.cancel(id),
    onSuccess: (next) => {
      queryClient.setQueryData(['full-report', id], next);
      queryClient.invalidateQueries({ queryKey: fullReportsQueryKey });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  if (report.isPending)
    return (
      <View style={[styles.content, { backgroundColor: colors.bg }]}>
        <Skeleton height={96} rounded={radius.lg} />
        <Skeleton height={180} rounded={radius.lg} />
      </View>
    );
  if (report.isError)
    return (
      <StateView
        icon={WifiOff}
        title="A consulta não carregou"
        message={report.error.message}
        actionLabel="Tentar de novo"
        onAction={() => report.refetch()}
      />
    );

  const item = report.data;
  const open = item.status === 'AGUARDANDO_PAGAMENTO';
  const running = item.status === 'PAGA' || item.status === 'CONCLUIDA';

  function confirmCancel() {
    cancel.reset();
    showDialog({
      title: 'Desistir desta consulta?',
      message: `A consulta da placa ${plateLabel(item.placa)} é encerrada e o pagamento em aberto não deve mais ser feito.`,
      actions: [
        { label: 'Voltar', kind: 'cancel' },
        { label: 'Desistir', kind: 'destructive', onPress: () => cancel.mutate() },
      ],
    });
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
      <View style={[styles.head, { backgroundColor: colors.subtle }]}>
        <PlateChip plate={item.placa} />
        <View style={styles.flex}>
          <AppText variant="overline" color="muted">
            Consulta veicular completa
          </AppText>
          <AppText variant="caption" color="muted">
            Pedida em {formatDate(item.criadoEm)}
            {item.concluidoEm ? ` · concluída em ${formatDate(item.concluidoEm)}` : ''}
          </AppText>
        </View>
      </View>

      <View style={styles.status} accessibilityLiveRegion="polite">
        <FullReportStatusPill status={item.status} />
        <View style={styles.inline}>
          {open || item.status === 'PAGA' ? <ActivityIndicator color={colors.red} /> : null}
          <AppText color="muted" style={styles.flex}>
            {statusMessage(item)}
          </AppText>
        </View>
      </View>

      {cancel.isError ? <Notice tone="error" message={cancel.error.message} /> : null}
      {open ? <Button label="Desistir desta consulta" variant="ghost" loading={cancel.isPending} onPress={confirmCancel} /> : null}

      {running && !item.laudoDisponivel ? (
        <View style={[styles.bases, { borderColor: colors.border, backgroundColor: colors.surface }]} accessibilityLabel="Andamento das bases">
          {item.bases.map((base) => (
            <View key={base.base} style={styles.baseRow}>
              <BaseIcon status={base.status} />
              <AppText variant="bodyStrong" style={styles.flex}>
                {base.titulo}
              </AppText>
              <AppText variant="caption" color="muted">
                {baseText[base.status]}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {item.laudoDisponivel ? <FullReportLaudo id={item.id} placa={item.placa} /> : null}

      <SiteNotice />
      <AppText variant="caption" color="muted">
        {storeNote}
      </AppText>
      <SupportWhatsApp message={`Olá! Tenho uma dúvida sobre a consulta completa da placa ${plateLabel(item.placa)}.`} />
    </ScrollView>
  );
}

function BaseIcon({ status }: { status: FullReportBaseStatus }) {
  const { colors } = useTheme();
  const map: Record<FullReportBaseStatus, { icon: typeof CircleCheck; color: keyof Colors }> = {
    OK: { icon: CircleCheck, color: 'deal' },
    NAO_ENCONTRADO: { icon: SearchX, color: 'pending' },
    FALHOU: { icon: XCircle, color: 'red' },
    PENDENTE: { icon: LoaderCircle, color: 'muted' },
  };
  const { icon: Icon, color } = map[status];
  return <Icon size={18} color={colors[color]} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg },
  status: { gap: space.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bases: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.md },
  baseRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
