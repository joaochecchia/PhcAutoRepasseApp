import { Globe } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { FullReport, FullReportStatus } from '@/api/full-reports';
import { AppText } from '@/components/app-text';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

export const statusLabels: Record<FullReportStatus, string> = {
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  PAGA: 'Consultando',
  CONCLUIDA: 'Concluída',
  ENCERRADA: 'Não paga',
};

/** "ABC1D23" → "ABC-1D23", como na placa. */
export const plateLabel = (plate: string) => (plate.length === 7 ? `${plate.slice(0, 3)}-${plate.slice(3)}` : plate);

/** Rodapé das duas plataformas: só diz que o laudo é da conta. */
export const storeNote = 'O laudo fica na sua conta e abre no site e no app.';

/**
 * Aviso em destaque de onde a consulta completa é feita, sem link nem botão (a Google Play permite informar, não levar
 * à compra fora do app). Aparece também no iPhone por decisão do usuário em 07/12/2026, ciente do risco de recusa pela
 * App Store 3.1.1/3.1.3; se a Apple recusar, volte a escondê-lo no iOS. Não pôr preço, "comprar" nem "desbloquear".
 */
export function SiteNotice() {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel="As consultas completas são feitas no site phcauto.com, com a mesma conta. Elas aparecem aqui com o laudo e o PDF."
      style={[styles.site, { backgroundColor: colors.redTint, borderColor: colors.redBorder }]}>
      <View style={[styles.siteIcon, { backgroundColor: colors.surface }]}>
        <Globe size={22} color={colors.red} />
      </View>
      <View style={styles.siteText}>
        <AppText variant="bodyStrong">As consultas completas são feitas no site</AppText>
        <AppText variant="title" color="red">
          phcauto.com
        </AppText>
        <AppText variant="caption" color="muted">
          Use a mesma conta do app. Elas aparecem aqui sozinhas, com o laudo e o PDF.
        </AppText>
      </View>
    </View>
  );
}

/**
 * Texto da situação. Com o pagamento em aberto, o backend convida a pagar ("Pague o Pix…"), o que o app não pode
 * mostrar; aí entra um texto neutro, só de acompanhamento.
 */
export function statusMessage(report: FullReport) {
  if (report.status !== 'AGUARDANDO_PAGAMENTO') return report.mensagem;
  return report.boleto
    ? 'Aguardando a compensação do boleto (até 3 dias úteis). A consulta começa sozinha depois disso.'
    : 'Aguardando a confirmação do pagamento. A consulta começa sozinha depois disso.';
}

/** Situação da consulta: verde concluída, vermelho em andamento, neutro não paga. */
export function FullReportStatusPill({ status }: { status: FullReportStatus }) {
  const { colors } = useTheme();
  const tone =
    status === 'CONCLUIDA'
      ? { bg: colors.dealTint, fg: 'deal' as const }
      : status === 'ENCERRADA'
        ? { bg: colors.subtle, fg: 'muted' as const }
        : { bg: colors.redTint, fg: 'red' as const };
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <AppText variant="label" color={tone.fg}>
        {statusLabels[status]}
      </AppText>
    </View>
  );
}

/** Placa no desenho Mercosul (faixa azul no alto), a mesma da Consulta por placa. */
export function PlateChip({ plate, small }: { plate: string; small?: boolean }) {
  return (
    <View style={[styles.chip, small && styles.chipSmall]} accessibilityLabel={`Placa ${plateLabel(plate)}`}>
      <AppText variant={small ? 'bodyStrong' : 'heading'} style={styles.chipText}>
        {plateLabel(plate)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  site: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1 },
  siteIcon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  siteText: { flex: 1, gap: 2 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.pill },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingTop: 4,
    paddingBottom: 2,
    borderWidth: 2,
    borderTopWidth: 7,
    borderColor: '#111',
    borderTopColor: '#1f4fa3',
    borderRadius: 6,
    backgroundColor: '#fff',
  },
  chipSmall: { paddingHorizontal: 6, borderTopWidth: 5 },
  chipText: { color: '#111', letterSpacing: 1.5 },
});
