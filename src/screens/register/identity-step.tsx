import * as Haptics from 'expo-haptics';
import { BadgeCheck, Building2, Keyboard as KeyboardIcon, UserRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import type { AccountDraft } from '@/api/account';
import { AppText } from '@/components/app-text';
import { TextField } from '@/components/text-field';
import { useTheme } from '@/hooks/use-theme';
import { motion, radius, space, touch } from '@/theme';
import { cleanDocument, documentStatus, formatDocument } from '@/utils/document';
import { displayMasked, cleanMasked } from '@/utils/masks';

type Errors = Record<string, string>;

const enter = (delay: number) =>
  FadeInDown.duration(320).delay(delay).easing(motion.easeOut).reduceMotion(ReduceMotion.System);
const leave = FadeOut.duration(140).reduceMotion(ReduceMotion.System);
const reflow = LinearTransition.duration(260).easing(motion.easeInOut).reduceMotion(ReduceMotion.System);

/**
 * Etapa 1 do cadastro: um campo só para CPF ou CNPJ. O tipo sai do documento e aparece logo abaixo dele; só então
 * surgem os dois campos que dependem dele (nome completo e nascimento, ou nome fantasia e razão social). Assim os
 * rótulos nunca mudam depois de preenchidos e quem digita um CNPJ não passa por um "CPF inválido" no meio.
 *
 * Teclado numérico por padrão; o CNPJ alfanumérico (letras desde julho de 2026) pede o teclado com letras, que a
 * pessoa liga num toque.
 */
export function IdentityStep({
  values,
  errors,
  onDocument,
  onChange,
}: {
  values: AccountDraft;
  errors: Errors;
  onDocument: (doc: string) => void;
  onChange: (key: string, value: string) => void;
}) {
  const { colors } = useTheme();
  const [letters, setLetters] = useState(() => /[A-Z]/.test(values.documento ?? ''));
  const doc = values.documento ?? '';
  const status = documentStatus(doc);
  const kind = status.state === 'valid' ? status.kind : null;

  // Um toque leve quando o documento fecha: o tipo apareceu e os próximos campos chegaram.
  const lastKind = useRef(kind);
  useEffect(() => {
    if (kind && kind !== lastKind.current) Haptics.selectionAsync();
    lastKind.current = kind;
  }, [kind]);

  const hint =
    status.state === 'invalid-cpf-or-partial-cnpj'
      ? 'Esse número não fecha como CPF. Se for CNPJ, continue digitando.'
      : status.state === 'typing' && status.kind === 'cnpj'
        ? 'Parece um CNPJ. Continue até as 14 posições.'
        : null;

  return (
    <Animated.View style={styles.group} layout={reflow}>
      <View style={styles.field}>
        <TextField
          label="CPF ou CNPJ *"
          value={formatDocument(doc)}
          onChangeText={(text) => onDocument(cleanDocument(text))}
          error={errors.documento}
          keyboardType={letters ? 'default' : 'number-pad'}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={18}
          placeholder="000.000.000-00"
          accessibilityHint="Digite o CPF para conta pessoal ou o CNPJ para empresa"
        />
        {kind ? (
          <Animated.View
            key={kind}
            entering={FadeIn.duration(220).reduceMotion(ReduceMotion.System)}
            style={[styles.badge, { backgroundColor: colors.dealTint, borderColor: colors.dealBorder }]}
            accessibilityLiveRegion="polite"
            accessible
            accessibilityLabel={kind === 'cpf' ? 'Reconhecido: conta pessoal, CPF' : 'Reconhecido: conta de empresa, CNPJ'}>
            {kind === 'cpf' ? <UserRound size={16} color={colors.deal} /> : <Building2 size={16} color={colors.deal} />}
            <AppText variant="label" color="deal">
              {kind === 'cpf' ? 'Conta pessoal · CPF' : 'Conta de empresa · CNPJ'}
            </AppText>
            <BadgeCheck size={16} color={colors.deal} />
          </Animated.View>
        ) : hint && !errors.documento ? (
          <AppText variant="caption" color="muted" accessibilityLiveRegion="polite">
            {hint}
          </AppText>
        ) : null}
      </View>

      {kind ? null : (
        <Animated.View entering={enter(0)} exiting={leave} style={[styles.tip, { backgroundColor: colors.subtle }]}>
          <AppText variant="caption" color="muted">
            Lojista ou revenda? Use o CNPJ da empresa: a conta e os anúncios saem no nome dela.
          </AppText>
          <Pressable
            onPress={() => setLetters((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={letters ? 'Voltar ao teclado numérico' : 'Usar teclado com letras para CNPJ alfanumérico'}
            hitSlop={8}
            style={styles.keyboardToggle}>
            <KeyboardIcon size={16} color={colors.red} />
            <AppText variant="label" color="red">
              {letters ? 'Voltar ao teclado numérico' : 'Meu CNPJ tem letras'}
            </AppText>
          </Pressable>
        </Animated.View>
      )}

      {kind === 'cpf' ? (
        <Animated.View key="pf" style={styles.group} layout={reflow}>
          <Animated.View entering={enter(40)} exiting={leave}>
            <TextField
              label="Nome completo *"
              value={values.nome ?? ''}
              onChangeText={(v) => onChange('nome', v)}
              error={errors.nome}
              autoComplete="name"
              textContentType="name"
              autoCapitalize="words"
              maxLength={120}
            />
          </Animated.View>
          <Animated.View entering={enter(110)} exiting={leave}>
            <TextField
              label="Data de nascimento *"
              value={displayMasked('date', values.dataNascimento ?? '')}
              onChangeText={(v) => onChange('dataNascimento', cleanMasked('date', v))}
              error={errors.dataNascimento}
              keyboardType="number-pad"
              maxLength={10}
              placeholder="DD/MM/AAAA"
              autoComplete="birthdate-full"
            />
          </Animated.View>
        </Animated.View>
      ) : kind === 'cnpj' ? (
        <Animated.View key="pj" style={styles.group} layout={reflow}>
          <Animated.View entering={enter(40)} exiting={leave}>
            <TextField
              label="Nome fantasia *"
              value={values.nome ?? ''}
              onChangeText={(v) => onChange('nome', v)}
              error={errors.nome}
              autoComplete="organization"
              textContentType="organizationName"
              autoCapitalize="words"
              maxLength={120}
            />
            <AppText variant="caption" color="muted" style={styles.below}>
              É o nome que aparece nos anúncios e na página da loja.
            </AppText>
          </Animated.View>
          <Animated.View entering={enter(110)} exiting={leave}>
            <TextField
              label="Razão social *"
              value={values.razaoSocial ?? ''}
              onChangeText={(v) => onChange('razaoSocial', v)}
              error={errors.razaoSocial}
              autoCapitalize="words"
              maxLength={160}
            />
          </Animated.View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.lg },
  field: { gap: space.sm },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  tip: { gap: space.sm, padding: space.lg, borderRadius: radius.lg },
  keyboardToggle: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: touch, alignSelf: 'flex-start' },
  below: { marginTop: space.xs },
});
