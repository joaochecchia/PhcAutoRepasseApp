import { BadgeCheck, ListChecks, Square, SquareCheckBig } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { MotivoSemFipe, SituacaoAnaliseSemFipe } from '@/api/contracts';
import { AppText } from '@/components/app-text';
import { ChoiceRow } from '@/components/choice-row';
import { Notice } from '@/components/notice';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/hooks/use-theme';
import { radius, space, touch } from '@/theme';

/** Primeiro ano-modelo da tabela FIPE por tipo, enquanto o catálogo do formulário não chega (o backend decide). */
const INICIO_TABELA_PADRAO: Record<string, number> = { CARRO: 1985, CAMINHONETE: 1985, MOTO: 1990, CAMINHAO: 1981 };

export function inicioTabelaFipe(tipoVeiculo: string, inicio?: Record<string, number>) {
  return inicio?.[tipoVeiculo] ?? INICIO_TABELA_PADRAO[tipoVeiculo] ?? 1985;
}

/** Motivo sugerido ao abrir o modo: ano já digitado abaixo da tabela → clássico; senão, importado. */
export function motivoInicial(tipoVeiculo: string, anoModelo: string, inicio?: Record<string, number>): MotivoSemFipe {
  const ano = Number(anoModelo);
  return ano && ano < inicioTabelaFipe(tipoVeiculo, inicio) ? 'CLASSICO' : 'IMPORTADO';
}

/** Só formato e UX; o backend confere o corte do clássico e decide a análise. */
export function semFipeProblem(values: Record<string, string>, inicio?: Record<string, number>) {
  if (!values.motivoSemFipe) return '';
  if (!values.versao?.trim()) return 'Informe a versão (motor, câmbio, acabamento), como no documento.';
  const primeiro = inicioTabelaFipe(values.tipoVeiculo, inicio);
  if (values.motivoSemFipe === 'CLASSICO' && Number(values.anoModelo) >= primeiro)
    return `Clássico fora da FIPE vale só para ano-modelo até ${primeiro - 1}. Para ${primeiro} em diante, escolha o veículo na tabela FIPE ou marque "Importado".`;
  return '';
}

/**
 * Interruptor sempre à vista acima dos campos do veículo: liga o preenchimento à mão para quem não encontra o
 * veículo na tabela FIPE e, tocado de novo, volta para a tabela.
 */
export function SemFipeToggle({ tipoVeiculo, inicio, active, onChange }: {
  tipoVeiculo: string;
  inicio?: Record<string, number>;
  active: boolean;
  onChange: (active: boolean) => void;
}) {
  const { colors } = useTheme();
  const ultimo = inicioTabelaFipe(tipoVeiculo, inicio) - 1;
  const Icon = active ? SquareCheckBig : Square;
  return (
    <PressableScale
      accessibilityRole="switch"
      accessibilityState={{ checked: active }}
      accessibilityLabel="Meu veículo não está na tabela FIPE"
      accessibilityHint={
        active ? 'Volta para a escolha na tabela FIPE' : `Para clássico até ${ultimo} ou importado que não consta na tabela`
      }
      onPress={() => onChange(!active)}
      style={[
        styles.toggle,
        active
          ? { borderColor: colors.red, backgroundColor: colors.redTint, borderStyle: 'solid' }
          : { borderColor: colors.border, backgroundColor: colors.surface },
      ]}>
      <Icon size={20} color={colors.red} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong">Meu veículo não está na tabela FIPE</AppText>
        <AppText variant="caption" color="muted">
          {active ? 'Toque de novo para voltar e escolher na tabela FIPE' : `Clássico até ${ultimo} ou importado que não consta na tabela`}
        </AppText>
      </View>
    </PressableScale>
  );
}

/** Escolha do motivo e a explicação da análise, acima dos campos digitados à mão. */
export function SemFipeMotivo({ tipoVeiculo, inicio, value, onChange }: {
  tipoVeiculo: string;
  inicio?: Record<string, number>;
  value: string;
  onChange: (value: MotivoSemFipe) => void;
}) {
  const ultimo = inicioTabelaFipe(tipoVeiculo, inicio) - 1;
  return (
    <View style={styles.block}>
      <AppText variant="label">Por que o veículo não está na FIPE?</AppText>
      <ChoiceRow
        value={value}
        options={[
          { value: 'CLASSICO', label: `Clássico (até ${ultimo})` },
          { value: 'IMPORTADO', label: 'Importado fora da FIPE' },
        ]}
        onChange={(next) => onChange(next as MotivoSemFipe)}
      />
    </View>
  );
}

export function SemFipeNota() {
  const { colors } = useTheme();
  return (
    <View style={styles.note}>
      <ListChecks size={16} color={colors.muted} />
      <AppText variant="caption" color="muted" style={styles.flex}>
        Anúncios sem FIPE passam por uma análise antes de aparecer no site e no app: conferimos se o veículo, as fotos e
        o preço batem. Você recebe um aviso quando ele for publicado. Envie fotos de frente, traseira, lateral e painel.
      </AppText>
    </View>
  );
}

/** Situação da análise para o anunciante, na edição. */
export function AnaliseSemFipeAviso({ analise, publicado }: {
  analise: { situacao: SituacaoAnaliseSemFipe; motivoRecusa: string | null };
  publicado: boolean;
}) {
  if (analise.situacao === 'PENDENTE' || analise.situacao === 'REVISAO')
    return (
      <Notice
        title="Em análise"
        message="O anúncio aparece assim que a análise do veículo fora da tabela FIPE for concluída."
      />
    );
  if (analise.situacao === 'RECUSADA')
    return (
      <Notice
        tone="error"
        title="Não aprovado"
        message={`${analise.motivoRecusa ? `${analise.motivoRecusa} ` : ''}Corrija os dados ou as fotos e publique de novo para uma nova análise.`}
      />
    );
  if (!publicado)
    return (
      <Notice
        tone="success"
        title="Aprovado na análise"
        message="Publique quando quiser. Mudar marca, modelo, versão ou ano pede uma nova análise."
      />
    );
  return null;
}

/** Selo curto do card. */
export function SemFipeSelo({ motivo }: { motivo: MotivoSemFipe }) {
  const { colors } = useTheme();
  const label = motivo === 'CLASSICO' ? 'Clássico · sem FIPE' : 'Importado · sem FIPE';
  return (
    <View
      accessible
      accessibilityLabel={`${label}, aprovado na análise da PHC Auto`}
      style={[styles.seal, { borderColor: colors.border }]}>
      <BadgeCheck size={12} color={colors.muted} />
      <AppText variant="caption" style={styles.sealText}>{label}</AppText>
    </View>
  );
}

/** No lugar da comparação com a FIPE, na página do veículo. */
export function SemFipeInfo({ motivo }: { motivo: MotivoSemFipe }) {
  const { colors } = useTheme();
  return (
    <View style={styles.note}>
      <BadgeCheck size={16} color={colors.text} />
      <View style={styles.flex}>
        <AppText variant="bodyStrong">
          {motivo === 'CLASSICO' ? 'Clássico fora da tabela FIPE' : 'Importado fora da tabela FIPE'}
        </AppText>
        <AppText variant="caption" color="muted">
          {motivo === 'CLASSICO'
            ? 'A FIPE não cobre veículos deste ano, então não há comparação de preço.'
            : 'Este modelo não consta na FIPE, então não há comparação de preço.'}{' '}
          O anúncio passou pela análise da PHC Auto.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  toggle: {
    minHeight: touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.md,
  },
  block: { gap: space.sm },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  seal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'flex-start',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: radius.sm,
  },
  sealText: { fontSize: 11, lineHeight: 14 },
});
