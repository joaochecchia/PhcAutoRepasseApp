import { useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { AtSign, CheckCircle2, MailCheck, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accountApi, isHiddenAppleEmail } from '@/api/account';
import type { UserProfile } from '@/api/contracts';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Skeleton } from '@/components/skeleton';
import { StateView } from '@/components/state-view';
import { TextField } from '@/components/text-field';
import { accountQueryKey, useAccount } from '@/hooks/use-account';
import { useTheme } from '@/hooks/use-theme';
import { fonts, radius, space } from '@/theme';

type Step = 'form' | 'code' | 'done';

/**
 * Trocar o e-mail de acesso: o código vai para o e-mail novo, para provar que ele é da pessoa. Quem já tem senha
 * confirma com ela antes. Serve sobretudo a quem entrou com a Apple e ficou com o e-mail oculto, que não dá para
 * usar no site. A sessão continua depois da troca.
 */
export function ChangeEmailScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const account = useAccount();
  const [step, setStep] = useState<Step>('form');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [masked, setMasked] = useState('');
  const [codigo, setCodigo] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const profile = account.data;
  const hasPassword = Boolean(profile?.possuiSenhaLocal);

  function fail(message: string) {
    setError(message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }

  async function sendCode() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return fail('Informe um e-mail válido.');
    if (hasPassword && !senha) return fail('Informe a senha atual da conta.');
    setBusy(true);
    setError('');
    try {
      const response = await accountApi.requestEmailChange(email, hasPassword ? senha : undefined);
      if (!response.challengeId) throw new Error('Não foi possível enviar o código. Tente de novo.');
      setChallengeId(response.challengeId);
      setMasked(response.emailMascarado || email.trim());
      setCodigo('');
      setStep('code');
    } catch (reason) {
      setStep('form');
      fail(reason instanceof Error ? reason.message : 'Não foi possível enviar o código.');
    } finally {
      setBusy(false);
    }
  }

  async function checkCode(value = codigo) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await accountApi.confirmEmailChange(challengeId, value);
      // O perfil em cache já passa a mostrar o e-mail novo em Minha conta e no fim do cadastro.
      queryClient.setQueryData<UserProfile>(accountQueryKey(account.usuarioId), (current) =>
        current ? { ...current, email: response.email } : current,
      );
      await queryClient.invalidateQueries({ queryKey: accountQueryKey(account.usuarioId) });
      setSaved(response.email);
      setSenha('');
      setCodigo('');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStep('done');
    } catch (reason) {
      setCodigo('');
      fail(reason instanceof Error ? reason.message : 'Código inválido ou expirado.');
    } finally {
      setBusy(false);
    }
  }

  if (account.isError && !profile)
    return (
      <View style={[styles.root, { backgroundColor: colors.bg }]}>
        <StateView
          icon={WifiOff}
          title="Não carregamos sua conta"
          message={account.error.message}
          actionLabel="Tentar de novo"
          onAction={() => account.refetch()}
        />
      </View>
    );
  if (!profile)
    return (
      <View style={[styles.root, styles.content, { backgroundColor: colors.bg }]}>
        <Skeleton width={56} height={56} rounded={28} />
        <Skeleton height={52} />
        <Skeleton height={52} />
      </View>
    );

  const hidden = isHiddenAppleEmail(profile.email);

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl }]}>
        {step === 'form' ? (
          <Animated.View key="form" entering={FadeIn.duration(200)} style={styles.step}>
            <Icon icon={AtSign} />
            <Heading
              title="Trocar e-mail"
              text="O e-mail novo passa a ser o de acesso à conta e recebe os avisos e os códigos. Enviamos um código para ele antes da troca."
            />
            <View style={[styles.current, { backgroundColor: colors.subtle }]}>
              <AppText variant="caption" color="muted">
                E-mail atual
              </AppText>
              <AppText variant="bodyStrong" selectable>
                {profile.email}
              </AppText>
              {hidden ? (
                <AppText variant="caption" color="muted">
                  Criado pela Apple para esconder o seu e-mail. Ele só funciona para entrar com a Apple.
                </AppText>
              ) : null}
            </View>
            <TextField
              label="E-mail novo"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setError('');
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType={hasPassword ? 'next' : 'send'}
              onSubmitEditing={hasPassword ? undefined : sendCode}
            />
            {hasPassword ? (
              <TextField
                label="Senha atual"
                value={senha}
                onChangeText={(v) => {
                  setSenha(v);
                  setError('');
                }}
                secure
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="send"
                onSubmitEditing={sendCode}
              />
            ) : null}
            <Button label="Enviar código" onPress={sendCode} loading={busy} />
          </Animated.View>
        ) : null}

        {step === 'code' ? (
          <Animated.View key="code" entering={SlideInRight.duration(260).reduceMotion(ReduceMotion.System)} style={styles.step}>
            <Icon icon={MailCheck} />
            <Heading title="Confira o e-mail novo" text={`Digite o código de 6 dígitos enviado para ${masked}.`} />
            <TextInput
              value={codigo}
              onChangeText={(text) => {
                const digits = text.replace(/\D/g, '').slice(0, 6);
                setCodigo(digits);
                setError('');
                if (digits.length === 6) checkCode(digits);
              }}
              autoFocus
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              placeholderTextColor={colors.border}
              accessibilityLabel="Código de verificação de 6 dígitos"
              editable={!busy}
              style={[styles.code, { color: colors.text, borderColor: error ? colors.red : colors.border, backgroundColor: colors.surface }]}
            />
            <Button label="Confirmar e trocar" onPress={() => checkCode()} loading={busy} disabled={codigo.length !== 6} />
            <Button label="Enviar outro código" variant="ghost" onPress={sendCode} disabled={busy} />
            <Button
              label="Usar outro e-mail"
              variant="ghost"
              onPress={() => {
                setStep('form');
                setError('');
              }}
            />
          </Animated.View>
        ) : null}

        {step === 'done' ? (
          <Animated.View key="done" entering={FadeIn.duration(220)} style={styles.step}>
            <View style={[styles.icon, { backgroundColor: colors.dealTint }]}>
              <CheckCircle2 size={28} color={colors.deal} />
            </View>
            <Heading
              title="E-mail trocado"
              text={
                hasPassword
                  ? `Agora você entra com ${saved} e a sua senha.`
                  : `O e-mail da conta agora é ${saved}. Crie uma senha para entrar com ele também no site e em outros aparelhos.`
              }
            />
            <Button label="Concluir" onPress={() => router.back()} />
          </Animated.View>
        ) : null}

        {error ? <Notice tone="error" message={error} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Icon({ icon: Glyph }: { icon: typeof AtSign }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.icon, { backgroundColor: colors.redTint }]}>
      <Glyph size={26} color={colors.red} />
    </View>
  );
}

function Heading({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.heading}>
      <AppText variant="display" accessibilityRole="header">
        {title}
      </AppText>
      <AppText color="muted">{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.lg, gap: space.xl },
  step: { gap: space.lg },
  heading: { gap: space.xs },
  current: { gap: 2, padding: space.lg, borderRadius: radius.md },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  code: {
    fontFamily: fonts.heading,
    fontSize: 32,
    letterSpacing: 14,
    textAlign: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: space.lg,
  },
});
