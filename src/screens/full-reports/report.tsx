import { useMutation, useQuery } from '@tanstack/react-query';
import * as Sharing from 'expo-sharing';
import { CircleAlert, Download } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import {
  fullReportsApi,
  type ReportParagraph,
  type ReportTable,
  type ReportTone,
  type VehicleReport,
} from '@/api/full-reports';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { useTheme } from '@/hooks/use-theme';
import type { Colors } from '@/theme';
import { radius, space } from '@/theme';

const toneColor: Record<ReportTone, keyof Colors> = { OK: 'deal', ATENCAO: 'pending', CRITICO: 'red', NEUTRO: 'text' };

const verdictColors: Record<VehicleReport['parecer']['nivel'], { fg: keyof Colors; bg: keyof Colors; border: keyof Colors }> = {
  LIBERADO: { fg: 'deal', bg: 'dealTint', border: 'dealBorder' },
  PENDENTE: { fg: 'pending', bg: 'subtle', border: 'border' },
  RESTRICAO: { fg: 'red', bg: 'redTint', border: 'redBorder' },
  INCOMPLETO: { fg: 'muted', bg: 'subtle', border: 'border' },
};

/** Laudo da consulta concluída (ReportSection do site), com o PDF para salvar ou compartilhar. */
export function FullReportLaudo({ id, placa }: { id: string; placa: string }) {
  const { colors } = useTheme();
  const laudo = useQuery({
    queryKey: ['full-report-laudo', id],
    queryFn: ({ signal }) => fullReportsApi.report(id, signal),
    // O backend manda no-store: o laudo tem dados do veículo e só fica na memória enquanto a tela está aberta.
    gcTime: 0,
  });
  const pdf = useMutation({
    mutationFn: async () => {
      const uri = await fullReportsApi.pdf(id, placa);
      if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não permite salvar ou compartilhar o arquivo.');
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `Laudo da placa ${placa}` });
    },
  });

  if (laudo.isPending)
    return (
      <View style={styles.block} accessibilityLabel="Carregando o laudo">
        <Skeleton height={120} rounded={radius.lg} />
        <Skeleton height={220} rounded={radius.lg} />
      </View>
    );
  if (laudo.isError)
    return <Notice tone="error" message={laudo.error.message} actionLabel="Tentar de novo" onAction={() => laudo.refetch()} />;

  const data = laudo.data;
  return (
    <View style={styles.block} accessibilityLabel={`Laudo ${data.titulo}`}>
      <Button
        label={pdf.isPending ? 'Gerando o PDF…' : 'Baixar laudo em PDF'}
        icon={<Download size={18} color={colors.onRed} />}
        loading={pdf.isPending}
        onPress={() => {
          pdf.reset();
          pdf.mutate();
        }}
        accessibilityHint="Gera o PDF e abre as opções para salvar ou compartilhar"
      />
      {pdf.isError ? <Notice tone="error" message={pdf.error.message} /> : null}

      <View style={styles.heading}>
        <AppText variant="overline" color="muted">
          Consulta veicular completa · Consulta documental
        </AppText>
        <AppText variant="title" accessibilityRole="header">
          {data.titulo}
        </AppText>
        <AppText variant="caption" color="muted">
          {data.subtitulo}
        </AppText>
      </View>

      <Verdict parecer={data.parecer} />
      <TableView table={data.resumo} />

      {data.secoes.map((secao) => (
        <Section key={secao.titulo} title={secao.titulo}>
          {secao.introducao.map((p, i) => (
            <Paragraph key={i} value={p} />
          ))}
          {secao.tabela ? <TableView table={secao.tabela} /> : null}
          {secao.notas.map((p, i) => (
            <Paragraph key={i} value={p} muted />
          ))}
        </Section>
      ))}

      <Section title="Bases consultadas e secretarias">
        {data.bases.map((base) => (
          <View key={base.nome} style={styles.source}>
            <View style={styles.sourceHead}>
              <AppText variant="bodyStrong" style={styles.flex}>
                {base.nome}
              </AppText>
              <AppText variant="label" color={toneColor[base.tom] === 'text' ? 'muted' : toneColor[base.tom]}>
                {base.situacao}
              </AppText>
            </View>
            <AppText variant="caption" color="muted">
              {base.fontes}
            </AppText>
            {base.comprovante ? (
              <AppText variant="caption" color="muted" selectable>
                {base.comprovante}
              </AppText>
            ) : null}
          </View>
        ))}
      </Section>

      {data.checklistVistoria.length > 0 ? (
        <Section title="Checklist da vistoria física">
          {data.checklistVistoria.map((item) => (
            <Bullet key={item} text={item} />
          ))}
        </Section>
      ) : null}

      <Section title="Fontes e observações">
        {data.observacoes.map((item) => (
          <Bullet key={item} text={item} muted />
        ))}
      </Section>
    </View>
  );
}

function Verdict({ parecer }: { parecer: VehicleReport['parecer'] }) {
  const { colors } = useTheme();
  const tone = verdictColors[parecer.nivel];
  return (
    <View
      style={[styles.verdict, { backgroundColor: colors[tone.bg], borderColor: colors[tone.border] }]}
      accessibilityLabel={`Parecer documental: ${parecer.rotulo}`}>
      <View style={styles.verdictHead}>
        {parecer.nivel === 'RESTRICAO' || parecer.nivel === 'PENDENTE' ? <CircleAlert size={18} color={colors[tone.fg]} /> : null}
        <AppText variant="heading" color={tone.fg} style={styles.flex}>
          Parecer documental: {parecer.rotulo}
        </AppText>
      </View>
      {parecer.paragrafos.map((p, i) => (
        <Paragraph key={i} value={p} />
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.section, { borderTopColor: colors.border }]}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Paragraph({ value, muted }: { value: ReportParagraph; muted?: boolean }) {
  return (
    <AppText variant={muted ? 'caption' : 'body'} color={muted ? 'muted' : 'text'}>
      {value.trechos.map((t, i) => (
        <AppText key={i} variant={t.destaque ? (muted ? 'label' : 'bodyStrong') : muted ? 'caption' : 'body'} color={muted ? 'muted' : 'text'}>
          {t.texto}
        </AppText>
      ))}
    </AppText>
  );
}

function Bullet({ text, muted }: { text: string; muted?: boolean }) {
  return (
    <View style={styles.bullet}>
      <AppText variant={muted ? 'caption' : 'body'} color="muted">
        •
      </AppText>
      <AppText variant={muted ? 'caption' : 'body'} color={muted ? 'muted' : 'text'} style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

/**
 * Tabela do laudo no celular. Duas colunas (item e valor) viram linhas "rótulo … valor"; mais colunas viram um bloco
 * por linha, com a primeira célula como título e as outras com o nome da coluna antes, como o site faz no celular.
 */
function TableView({ table }: { table: ReportTable }) {
  const { colors } = useTheme();
  const pairs = table.colunas.length === 2;
  return (
    <View style={[styles.table, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      {table.linhas.map((linha, r) => {
        const total = linha[0]?.texto === 'Total';
        const border = r > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null;
        if (pairs) {
          const [label, value] = linha;
          return (
            <View key={r} style={[styles.pairRow, border]}>
              <Cell text={label?.texto} tone={label?.tom} strong={total} style={styles.flex} />
              <Cell text={value?.texto} tone={value?.tom} strong style={styles.pairValue} />
            </View>
          );
        }
        const [head, ...rest] = linha;
        return (
          <View key={r} style={[styles.blockRow, border]}>
            <Cell text={head?.texto} tone={head?.tom} strong />
            {rest.map((cell, i) =>
              cell.texto ? (
                <View key={i} style={styles.inlinePair}>
                  <AppText variant="caption" color="muted" style={styles.flex}>
                    {table.colunas[i + 1]}
                  </AppText>
                  <Cell text={cell.texto} tone={cell.tom} strong={total} style={styles.pairValue} />
                </View>
              ) : null,
            )}
          </View>
        );
      })}
    </View>
  );
}

function Cell({ text, tone = 'NEUTRO', strong, style }: { text?: string; tone?: ReportTone; strong?: boolean; style?: object }) {
  const { colors } = useTheme();
  const critical = tone === 'CRITICO';
  return (
    <View style={[styles.cell, style]}>
      {critical ? <CircleAlert size={13} color={colors.red} /> : null}
      <AppText variant={strong || tone !== 'NEUTRO' ? 'bodyStrong' : 'body'} color={toneColor[tone]} style={styles.cellText}>
        {text || '—'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: space.lg },
  heading: { gap: space.xs },
  verdict: { padding: space.lg, borderRadius: radius.lg, borderWidth: 1, gap: space.sm },
  verdictHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  section: { gap: space.sm, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  table: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  pairRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.sm, paddingHorizontal: space.md },
  pairValue: { flexShrink: 1, maxWidth: '55%', justifyContent: 'flex-end' },
  inlinePair: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  blockRow: { paddingVertical: space.sm, paddingHorizontal: space.md, gap: 2 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cellText: { flexShrink: 1 },
  source: { gap: 2, paddingVertical: space.xs },
  sourceHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bullet: { flexDirection: 'row', gap: space.sm },
});
