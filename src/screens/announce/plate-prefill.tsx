import { useMutation } from '@tanstack/react-query';
import { CircleCheck, PencilLine, ScanSearch } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { ApiError } from '@/api/client';
import { normalizePlate, platesApi, type PlateSuggestion } from '@/api/plates';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

const unavailableMessage = 'Não foi possível buscar o veículo pela placa. Preencha os dados manualmente.';

/**
 * Fornecedor da placa fora do ar, erro do servidor, demora ou sem conexão: uma frase só, sem "tente de novo".
 * Placa não encontrada, placa inválida e limite do dia mantêm a mensagem do servidor, que diz o que fazer.
 */
function lookupMessage(error: Error) {
  return error instanceof ApiError && (error.status === null || error.status >= 500)
    ? unavailableMessage
    : error.message;
}

/** Tipos de anúncio com placa (os que têm o campo "Placa completa"); barco e linha amarela não têm. */
export const plateVehicleTypes = ['CARRO', 'MOTO', 'CAMINHAO', 'CAMINHONETE'];

/**
 * Valores do formulário a partir da sugestão (chaves do rascunho: comuns sem prefixo, específicas com "TIPO.").
 * Só entra o que veio preenchido; o resto continua como está. Igual ao site (PlatePrefill.tsx).
 */
export function plateSuggestionValues(suggestion: PlateSuggestion, tipo: string): Record<string, string> {
  const filled: Record<string, string> = {};
  const put = (key: string, value: string | number | boolean | null | undefined) => {
    if (value != null && value !== '' && value !== false) filled[key] = String(value);
  };
  put('fabricante', suggestion.fabricante);
  put('modelo', suggestion.modelo);
  put('versao', suggestion.versao);
  put('anoFabricacao', suggestion.anoFabricacao);
  put('anoModelo', suggestion.anoModelo);
  put('cor', suggestion.cor);
  const p = `${tipo}.`;
  put(`${p}placa`, suggestion.placa);
  put(`${p}combustivel`, suggestion.combustivel);
  put(`${p}cambio`, suggestion.cambio);
  put(`${p}carroceria`, suggestion.carroceria);
  put(`${p}motorizacao`, suggestion.motorizacao);
  put(`${p}turbo`, suggestion.turbo);
  put(`${p}numeroPortas`, suggestion.numeroPortas);
  put(`${p}numeroLugares`, suggestion.numeroLugares);
  put(`${p}cilindradas`, suggestion.cilindradas);
  put(`${p}numeroEixos`, suggestion.numeroEixos);
  put(`${p}pesoBrutoTotalKg`, suggestion.pesoBrutoTotalKg);
  return filled;
}

/** "Honda Civic · 2021 · Prata": o que a placa revelou, numa linha. */
function vehicleSummary(applied: PlateSuggestion) {
  const name = [applied.fabricante, applied.modelo].filter(Boolean).join(' ');
  const year =
    applied.anoFabricacao && applied.anoModelo && applied.anoFabricacao !== applied.anoModelo
      ? `${applied.anoFabricacao}/${applied.anoModelo}`
      : applied.anoModelo ?? applied.anoFabricacao;
  return [name, year, applied.cor].filter(Boolean).join(' · ');
}

/**
 * Placa do veículo, logo depois do tipo e da condição. Dois caminhos lado a lado: buscar os dados pela placa ou
 * preencher à mão. Quando a busca acha o veículo, ele aparece logo abaixo da placa para a pessoa reconhecer o carro
 * antes de seguir. A base pode errar, então tudo continua editável. O preenchimento não conta no limite mensal da
 * consulta por placa (só tem um teto diário contra abuso).
 */
export function PlatePrefillCard({ plateField, plate, applied, onSuggestion, onClear, onManual }: {
  /** Campo "Placa completa" do formulário (PlateField compacto), já ligado ao valor e à validação. */
  plateField: ReactNode;
  plate: string;
  applied: PlateSuggestion | null;
  onSuggestion: (suggestion: PlateSuggestion) => void;
  onClear: () => void;
  /** Segue para a próxima etapa sem buscar; a placa continua obrigatória. */
  onManual: () => void;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const lookup = useMutation({ mutationFn: platesApi.suggestion, onSuccess: onSuggestion });
  const normalized = normalizePlate(plate);
  const summary = applied ? vehicleSummary(applied) : '';
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <AppText variant="heading" accessibilityRole="header">
          Placa do veículo
        </AppText>
        <AppText variant="caption" color="muted">
          Pela placa, preenchemos marca, modelo, anos, cor e FIPE.
        </AppText>
      </View>
      {plateField}
      {applied ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(240)}
          accessible
          accessibilityLabel={`Veículo encontrado: ${summary || 'dados preenchidos'}`}
          style={[styles.found, { backgroundColor: colors.dealTint, borderColor: colors.dealBorder }]}>
          <CircleCheck size={22} color={colors.deal} />
          <View style={styles.flex}>
            <AppText variant="bodyStrong">{summary || 'Dados preenchidos pela placa'}</AppText>
            <AppText variant="caption" color="muted">
              {[
                'Confira cada campo nas próximas etapas.',
                applied.fipeProvavel && applied.versoesPossiveis.length
                  ? `Versão provável; outras possíveis: ${applied.versoesPossiveis.join(' · ')}.`
                  : '',
                applied.fipe ? '' : 'A FIPE é escolhida na próxima etapa.',
              ]
                .filter(Boolean)
                .join(' ')}
            </AppText>
          </View>
        </Animated.View>
      ) : null}
      {lookup.isError ? <Notice tone="error" message={lookupMessage(lookup.error)} /> : null}
      <View style={styles.actions}>
        <Button
          label={applied ? 'Buscar de novo' : 'Buscar dados pela placa'}
          variant={applied ? 'secondary' : 'primary'}
          icon={<ScanSearch size={18} color={applied ? colors.text : colors.onRed} />}
          loading={lookup.isPending}
          disabled={!normalized}
          onPress={() => lookup.mutate(normalized)}
        />
        <Button
          label={applied ? 'Limpar e preencher manualmente' : 'Preencher manualmente'}
          variant={applied ? 'ghost' : 'secondary'}
          icon={applied ? undefined : <PencilLine size={18} color={colors.text} />}
          onPress={applied ? onClear : onManual}
        />
      </View>
      <AppText variant="caption" color="muted" style={styles.center}>
        A consulta não mostra dados do proprietário.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { padding: space.lg, borderRadius: radius.lg, borderWidth: 1, gap: space.md },
  head: { gap: space.xs },
  actions: { gap: space.sm },
  found: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  center: { textAlign: 'center' },
});
