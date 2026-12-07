import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { BadgeCheck, ChevronsLeftRight, ExternalLink, FileText } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type ScrollViewInstance,
  StyleSheet,
  Switch,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureDetector, ScrollView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  FadeIn,
  ReduceMotion,
  useAnimatedKeyboard,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { accountApi, registrationPayload, type AccountDraft } from '@/api/account';
import type { UploadFile } from '@/api/announce';
import { authApi } from '@/api/auth';
import { authHandoff } from '@/api/auth-handoff';
import { sessionStore } from '@/api/session-store';
import { AddressFields, PasswordCriteria, validateAccount } from '@/components/account-fields';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { showDialog } from '@/components/dialog';
import { Notice } from '@/components/notice';
import { ProfilePhotoPicker } from '@/components/profile-photo';
import { Skeleton } from '@/components/skeleton';
import { ProgressSegment, resist, StagePage } from '@/components/stage-pager';
import { TextField } from '@/components/text-field';
import { useTheme } from '@/hooks/use-theme';
import { motion, radius, space, touch } from '@/theme';
import { documentError, documentKind } from '@/utils/document';
import { cleanMasked, displayMasked } from '@/utils/masks';

import { AppleAccessStep } from './apple-access-step';
import { IdentityStep } from './identity-step';

const TERMS_URL = 'https://phcauto.com/termos-de-uso';
const PRIVACY_URL = 'https://phcauto.com/politica-de-privacidade';

type Errors = Record<string, string>;

type Step = { title: string; lead: string; keys: string[] };

/** As cinco etapas; a última troca a senha pelos termos no cadastro com Google ou Apple. */
function stepsFor(social: boolean): Step[] {
  return [
    { title: 'Quem é você', lead: 'CPF para conta pessoal, CNPJ para empresa.', keys: ['documento', 'nome', 'dataNascimento', 'razaoSocial'] },
    { title: 'Contato', lead: 'Compradores falam com você por aqui, e os códigos de acesso chegam no e-mail.', keys: ['email', 'telefone'] },
    { title: 'Endereço', lead: 'Comece pelo CEP: buscamos rua, bairro e cidade.', keys: ['endereco.cep', 'endereco.uf', 'endereco.cidade', 'endereco.bairro', 'endereco.rua'] },
    { title: 'Foto', lead: 'Opcional. Ela aparece nos seus anúncios e nas conversas.', keys: [] },
    social
      ? { title: 'Termos', lead: 'Último passo: leia e aceite para criar a conta.', keys: [] }
      : { title: 'Senha', lead: 'Use uma senha só para a PHC Auto.', keys: ['senha', 'confirmacaoSenha'] },
  ];
}

/** Erros de formato de uma etapa. Antes de o documento fechar, só ele conta: os campos seguintes ainda não apareceram. */
function stepErrors(values: AccountDraft, step: Step, social: boolean): Errors {
  const { cpf: _cpf, cnpj: _cnpj, ...all } = validateAccount(values, { address: true, password: !social });
  const doc = documentError(values.documento ?? '');
  if (step.keys.includes('documento') && doc) return { documento: doc };
  return Object.fromEntries(Object.entries(all).filter(([key]) => step.keys.includes(key)));
}

/**
 * Criar conta em cinco etapas, de deslizar para o lado como o Anunciar: quem é você (CPF ou CNPJ num campo só),
 * contato, endereço a partir do CEP, foto e senha com o aceite dos termos. O arraste segue o dedo e só avança com a
 * etapa completa; voltar é sempre livre. Vindo do Google ou da Apple (conta nova), não pede senha: o e-mail vem
 * confirmado por eles, e o nome também, salvo quando a Apple não o envia. Depois de criar, já entra; se o servidor
 * pedir o código por e-mail, a tela de login abre direto no código.
 */
export function Register() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [social] = useState(() => authHandoff.peekSocial());
  const steps = stepsFor(Boolean(social));
  const lastStep = steps.length - 1;
  const [values, setValues] = useState<AccountDraft>({ tipoPessoa: 'PF' });
  const [photo, setPhoto] = useState<UploadFile | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [stage, setStage] = useState(0);
  /** Etapas em que a pessoa tentou seguir com pendência: mostram os erros e ganham o ponto na barra. */
  const [shown, setShown] = useState<ReadonlySet<number>>(() => new Set());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Conta já criada, mas o login seguinte falhou: não cria de novo, só leva ao login.
  const [created, setCreated] = useState(false);
  // Conta Apple criada: etapa final opcional (criar senha, trocar o e-mail oculto).
  const [accessStep, setAccessStep] = useState(false);

  // Android desenha atrás das barras (edge-to-edge) e não encolhe a janela com o teclado: a tela sobe pela altura
  // dele, o rodapé fica à vista e a página, menor, rola até o campo em foco. No iPhone quem faz isso é o
  // KeyboardAvoidingView. A altura do teclado inclui a barra de navegação, que o rodapé já reserva.
  const keyboard = useAnimatedKeyboard();
  const bottomInset = insets.bottom;
  const keyboardSpace = useAnimatedStyle(() => ({
    paddingBottom: Platform.OS === 'android' ? Math.max(keyboard.height.get() - bottomInset, 0) : 0,
  }));

  const versions = useQuery({ queryKey: ['terms-versions'], queryFn: ({ signal }) => accountApi.termsVersions(signal) });
  const socialInfo = useQuery({
    queryKey: ['social-registration', social?.ticket],
    queryFn: async ({ signal }) => {
      const info = await authApi.socialRegistrationInfo(social!.ticket, signal);
      setValues((current) => ({ ...current, nome: current.nome || info.nome, email: info.email }));
      return info;
    },
    enabled: Boolean(social),
    retry: false,
    staleTime: Infinity,
  });

  const errorsByStep = steps.map((step) => stepErrors(values, step, Boolean(social)));
  const complete = (index: number) => Object.keys(errorsByStep[index]).length === 0;

  // Paginador: `position` é a etapa visível em páginas, contínua durante o arraste e as transições.
  const position = useSharedValue(0);
  const pageWidth = useSharedValue(windowWidth);
  const canForward = useSharedValue(false);
  const canBack = useSharedValue(false);
  const dragStart = useSharedValue(0);
  const dragOrigin = useSharedValue(0);
  const pageScrolls = useRef(new Map<number, ScrollViewInstance>());
  const stageRef = useRef(stage);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  const forwardOpen = stage < lastStep && complete(stage) && !busy;
  useEffect(() => {
    canForward.set(forwardOpen);
    canBack.set(stage > 0 && !busy);
  }, [forwardOpen, stage, busy, canForward, canBack]);

  function change(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setError('');
  }

  /** O documento decide o tipo de pessoa e para qual campo do servidor ele vai. */
  function changeDocument(doc: string) {
    const kind = documentKind(doc);
    setValues((current) => ({
      ...current,
      documento: doc,
      tipoPessoa: kind === 'cnpj' ? 'PJ' : 'PF',
      cpf: kind === 'cnpj' ? '' : doc,
      cnpj: kind === 'cnpj' ? doc : '',
    }));
    setError('');
  }

  function fail(message: string) {
    setError(message);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }

  /** Ao fim da transição, as páginas fora da tela voltam ao topo: a próxima etapa sempre chega pelo começo. */
  function resetHiddenPages() {
    for (const [index, scroll] of pageScrolls.current)
      if (index !== stageRef.current) scroll.scrollTo({ y: 0, animated: false });
  }

  function goTo(target: number) {
    Keyboard.dismiss();
    setError('');
    position.set(
      withTiming(target, { duration: 340, easing: motion.easeInOut, reduceMotion: ReduceMotion.System }, (finished) => {
        if (finished) scheduleOnRN(resetHiddenPages);
      }),
    );
    setStage(target);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }

  /** Etapa com pendência: a página balança de leve contra a borda, os erros aparecem e o rodapé diz quantos. */
  function refuse(index: number) {
    const count = Object.keys(errorsByStep[index]).length;
    setShown((current) => new Set(current).add(index));
    position.set(
      withSequence(
        withTiming(index + 0.05, { duration: 110, easing: motion.easeOut, reduceMotion: ReduceMotion.System }),
        withSpring(index, { duration: 420, dampingRatio: 0.45, reduceMotion: ReduceMotion.System }),
      ),
    );
    fail(count === 1 ? 'Confira o campo destacado.' : `Confira os ${count} campos destacados.`);
  }

  function advance() {
    if (!complete(stage)) return refuse(stage);
    goTo(stage + 1);
  }

  /** O arraste já levou a página até o destino; aqui só se registra a troca. */
  function onSwiped(to: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Keyboard.dismiss();
    setError('');
    setStage(to);
  }

  const pan = usePanGesture({
    enabled: !busy && !created,
    // Vence o eixo que andar primeiro: o deslize lateral, mesmo inclinado, ganha da rolagem da página.
    activeOffsetX: [-8, 8],
    failOffsetY: [-10, 10],
    onActivate: (event) => {
      'worklet';
      cancelAnimation(position);
      dragStart.set(position.get());
      dragOrigin.set(event.translationX);
    },
    onUpdate: (event) => {
      'worklet';
      const width = pageWidth.get();
      if (!width) return;
      const base = Math.round(dragStart.get());
      const min = canBack.get() ? base - 1 : base;
      const max = canForward.get() ? base + 1 : base;
      const next = dragStart.get() - (event.translationX - dragOrigin.get()) / width;
      position.set(next > max ? max + resist(next - max) : next < min ? min - resist(min - next) : next);
    },
    onDeactivate: (event) => {
      'worklet';
      const width = pageWidth.get();
      const base = Math.round(dragStart.get());
      const moved = position.get() - base;
      // Velocidade em páginas por segundo: um gesto rápido basta, mesmo curto.
      const velocity = width ? -event.velocityX / width : 0;
      let target = base;
      if (!event.canceled) {
        if (canForward.get() && moved > 0 && (velocity > 0.6 || (moved > 0.4 && velocity > -0.6))) target = base + 1;
        else if (canBack.get() && moved < 0 && (velocity < -0.6 || (moved < -0.4 && velocity < 0.6))) target = base - 1;
      }
      position.set(
        withSpring(
          target,
          target === base
            ? { duration: 400, dampingRatio: 0.8, velocity, reduceMotion: ReduceMotion.System }
            : { duration: 380, dampingRatio: 1, velocity, reduceMotion: ReduceMotion.System },
          (finished) => {
            'worklet';
            if (finished) scheduleOnRN(resetHiddenPages);
          },
        ),
      );
      if (target !== base) scheduleOnRN(onSwiped, target);
      // Puxou para a frente com pendência: explica o que falta em vez de só ceder e voltar.
      else if (!canForward.get() && moved > 0.08 && base < lastStep) scheduleOnRN(advance);
    },
  });

  async function submit() {
    if (created) {
      router.back();
      return;
    }
    const pending = steps.findIndex((_, index) => !complete(index));
    if (pending !== -1) {
      // Só acontece se uma etapa anterior mudou depois de vencida: a página pendente surge no lugar e balança.
      if (pending !== stage) {
        Keyboard.dismiss();
        cancelAnimation(position);
        position.set(pending);
        setStage(pending);
      }
      refuse(pending);
      return;
    }
    if (!accepted) return fail('Para criar a conta, aceite os Termos de Uso e a Política de Privacidade.');
    if (!versions.data) return fail('Os documentos vigentes ainda não carregaram. Tente de novo.');
    Keyboard.dismiss();
    setBusy(true);
    setError('');
    try {
      if (social) {
        await authApi.socialRegister(social.ticket, social.verifier, registrationPayload(values, versions.data, false));
        authHandoff.clearSocial();
        const state = sessionStore.getState();
        if (photo && state.status === 'authenticated') {
          try {
            await accountApi.uploadPhoto(state.user.usuarioId, photo);
          } catch {
            // A conta já existe: avisa em vez de descartar a foto em silêncio.
            showDialog({ title: 'Conta criada', message: 'A foto não foi salva. Envie de novo em Menu › Minha conta.' });
          }
        }
        // Com a Apple, a conta nasce sem senha e às vezes com o e-mail oculto: oferece, sem obrigar, o acesso pelo
        // site e por outros aparelhos antes de fechar.
        if (socialInfo.data?.provedor === 'APPLE') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setAccessStep(true);
          return;
        }
        finish();
        return;
      }
      await accountApi.register(values, versions.data, photo);
      setCreated(true);
      const outcome = await authApi.login(values.email ?? '', values.senha ?? '');
      if (outcome.kind === 'second-factor') {
        authHandoff.setPendingCode({ challengeId: outcome.challengeId, email: outcome.email });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.back();
        return;
      }
      finish();
    } catch (reason) {
      fail(
        reason instanceof Error
          ? created
            ? `Sua conta foi criada, mas não conseguimos entrar agora: ${reason.message} Toque em "Ir para o login".`
            : reason.message
          : 'Não foi possível criar sua conta.',
      );
    } finally {
      setBusy(false);
    }
  }

  /** Com a sessão aberta, a tela de login por baixo se fecha sozinha. */
  function finish() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  }

  if (accessStep) return <AppleAccessStep onDone={finish} />;

  if (social && socialInfo.isError)
    return (
      <View style={[styles.root, styles.center, { backgroundColor: colors.bg }]}>
        <Notice
          tone="error"
          title="O cadastro expirou"
          message="Volte e entre de novo com Google ou Apple."
          actionLabel="Voltar"
          onAction={() => {
            authHandoff.clearSocial();
            router.back();
          }}
        />
      </View>
    );

  const visibleErrors = (index: number) => (shown.has(index) ? errorsByStep[index] : {});

  function stepBody(index: number) {
    const errors = visibleErrors(index);
    switch (index) {
      case 0:
        return social && socialInfo.isPending ? (
          <View style={styles.group}>
            <Skeleton height={52} />
            <Skeleton height={52} />
          </View>
        ) : (
          <IdentityStep values={values} errors={errors} onDocument={changeDocument} onChange={change} />
        );
      case 1:
        return (
          <View style={styles.group}>
            <View style={styles.field}>
              <TextField
                label="E-mail *"
                value={values.email ?? ''}
                onChangeText={(v) => change('email', v.trim())}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                editable={!social}
              />
              {social ? (
                <AppText variant="caption" color="muted">
                  Confirmado pela {socialInfo.data?.provedor === 'APPLE' ? 'Apple' : 'Google'}. Dá para trocar depois em
                  Minha conta.
                </AppText>
              ) : null}
            </View>
            <PhoneField value={values.telefone ?? ''} error={errors.telefone} onChange={(v) => change('telefone', v)} />
          </View>
        );
      case 2:
        return (
          <View style={styles.group}>
            <AddressFields values={values} errors={errors} onChange={change} />
            <AppText variant="caption" color="muted">
              O endereço completo não aparece nos anúncios; a vitrine mostra só a cidade.
            </AppText>
          </View>
        );
      case 3:
        return (
          <ProfilePhotoPicker file={photo} onChange={setPhoto} hint="Bem iluminada, sem filtro. Dá para trocar depois em Minha conta." />
        );
      default:
        return (
          <View style={styles.group}>
            {social ? null : (
              <View style={styles.group}>
                <TextField
                  label="Senha *"
                  value={values.senha ?? ''}
                  onChangeText={(v) => change('senha', v)}
                  error={errors.senha}
                  secure
                  autoComplete="new-password"
                  textContentType="newPassword"
                />
                <PasswordCriteria value={values.senha ?? ''} />
                <TextField
                  label="Confirme a senha *"
                  value={values.confirmacaoSenha ?? ''}
                  onChangeText={(v) => change('confirmacaoSenha', v)}
                  error={errors.confirmacaoSenha}
                  secure
                  autoComplete="new-password"
                  textContentType="newPassword"
                />
              </View>
            )}
            <Terms
              accepted={accepted}
              onAccept={(next) => {
                setAccepted(next);
                setError('');
              }}
              versions={versions.data}
              versionsError={versions.isError}
              onRetry={() => versions.refetch()}
            />
          </View>
        );
    }
  }

  const pendingSteps = steps.map((_, index) => shown.has(index) && !complete(index));
  const last = stage === lastStep;

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Animated.View style={[styles.root, keyboardSpace]}>
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <AppText variant="label" color="muted" style={styles.flex}>
            CRIAR CONTA · {stage + 1} DE {steps.length}
          </AppText>
          {/* Quem usa leitor de tela troca de etapa pelos botões; a dica do gesto só confundiria. */}
          <View style={styles.swipeHint} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <ChevronsLeftRight size={16} color={colors.muted} strokeWidth={2.2} />
            <AppText variant="caption" color="muted">
              Deslize entre as etapas
            </AppText>
          </View>
        </View>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Etapa ${stage + 1} de ${steps.length}: ${steps[stage].title}`}
          accessibilityValue={{ min: 1, max: steps.length, now: stage + 1 }}
          style={styles.progress}>
          {steps.map((step, index) => (
            <ProgressSegment key={step.title} index={index} position={position} pending={pendingSteps[index]} />
          ))}
        </View>
        {social ? (
          <View style={styles.socialRow}>
            <BadgeCheck size={16} color={colors.deal} />
            <AppText variant="caption" color="deal" style={styles.flex}>
              {socialInfo.data?.provedor === 'APPLE' ? 'Conta Apple confirmada' : 'Conta Google confirmada'}: você não
              precisa criar senha agora.
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.pager} onLayout={(event) => pageWidth.set(event.nativeEvent.layout.width)}>
        <GestureDetector gesture={pan}>
          <Animated.View style={styles.pager}>
            {[stage - 1, stage, stage + 1]
              .filter((index) => index >= 0 && index <= lastStep)
              .map((index) => (
                <StagePage key={index} index={index} position={position} width={pageWidth} current={index === stage}>
                  <ScrollView
                    ref={(node: ScrollViewInstance | null) => {
                      if (node) pageScrolls.current.set(index, node);
                      else pageScrolls.current.delete(index);
                    }}
                    // A rolagem espera o arraste horizontal desistir, senão uma página rolada prende o toque.
                    requireToFail={pan}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.page}>
                    <View style={styles.heading}>
                      <AppText variant="display" accessibilityRole="header">
                        {steps[index].title}
                      </AppText>
                      <AppText color="muted">{steps[index].lead}</AppText>
                    </View>
                    {stepBody(index)}
                  </ScrollView>
                </StagePage>
              ))}
          </Animated.View>
        </GestureDetector>
      </View>

      <View style={[styles.footer, { borderTopColor: colors.border, paddingBottom: insets.bottom + space.md }]}>
        {error ? (
          <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}>
            <Notice tone="error" message={error} />
          </Animated.View>
        ) : null}
        <View style={styles.footerRow}>
          {stage > 0 && !created ? (
            <Button label="Voltar" variant="secondary" disabled={busy} style={styles.backButton} onPress={() => goTo(stage - 1)} />
          ) : null}
          <Button
            label={
              created
                ? 'Ir para o login'
                : last
                  ? social
                    ? 'Criar conta'
                    : 'Criar conta e entrar'
                  : stage === 3 && !photo
                    ? 'Pular por agora'
                    : 'Continuar'
            }
            variant={stage === 3 && !photo && !created ? 'secondary' : 'primary'}
            onPress={last || created ? submit : advance}
            loading={busy}
            disabled={last && !created && (!versions.data || (Boolean(social) && !socialInfo.data))}
            style={styles.nextButton}
          />
        </View>
        {stage === 0 && !social ? (
          <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={8} style={styles.switch}>
            <AppText color="muted">
              Já tem conta? <AppText color="red" variant="bodyStrong">Entrar</AppText>
            </AppText>
          </Pressable>
        ) : null}
      </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

function PhoneField({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  return (
    <TextField
      label="Telefone de contato *"
      value={displayMasked('phone', value)}
      onChangeText={(text) => onChange(cleanMasked('phone', text))}
      error={error}
      keyboardType="phone-pad"
      maxLength={15}
      autoComplete="tel"
      textContentType="telephoneNumber"
      placeholder="(00) 00000-0000"
    />
  );
}

function Terms({
  accepted,
  onAccept,
  versions,
  versionsError,
  onRetry,
}: {
  accepted: boolean;
  onAccept: (next: boolean) => void;
  versions?: { versaoTermosUso: string; versaoPoliticaPrivacidade: string };
  versionsError: boolean;
  onRetry: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.terms, { backgroundColor: colors.subtle }]}>
      <View style={styles.termsHead}>
        <FileText size={20} color={colors.text} />
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Termos de uso e privacidade</AppText>
          <AppText variant="caption" color="muted">
            {versions
              ? `Em vigor: Termos ${versions.versaoTermosUso} · Privacidade ${versions.versaoPoliticaPrivacidade}`
              : versionsError
                ? 'Versões em vigor: não carregou'
                : 'Versões em vigor: carregando…'}
          </AppText>
        </View>
      </View>
      <Pressable
        onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)}
        accessibilityRole="link"
        accessibilityHint="Abre os Termos de Uso no navegador"
        hitSlop={8}
        style={styles.termsLink}>
        <AppText variant="label" color="red">
          Ler os Termos de Uso
        </AppText>
        <ExternalLink size={14} color={colors.red} />
      </Pressable>
      <Pressable
        onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)}
        accessibilityRole="link"
        accessibilityHint="Abre a Política de Privacidade no navegador"
        hitSlop={8}
        style={styles.termsLink}>
        <AppText variant="label" color="red">
          Ler a Política de Privacidade
        </AppText>
        <ExternalLink size={14} color={colors.red} />
      </Pressable>
      <View style={styles.accept}>
        <AppText style={styles.flex}>Li e aceito os Termos de Uso e a Política de Privacidade vigentes.</AppText>
        <Switch
          value={accepted}
          onValueChange={onAccept}
          trackColor={{ true: colors.red, false: colors.border }}
          thumbColor="#ffffff"
          accessibilityLabel="Aceito os Termos de Uso e a Política de Privacidade"
        />
      </View>
      <AppText variant="caption" color="muted">
        O momento do aceite e a versão dos documentos são registrados junto com o cadastro.
      </AppText>
      {versionsError ? (
        <Notice tone="error" message="Não carregamos os documentos vigentes." actionLabel="Tentar de novo" onAction={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { justifyContent: 'center', padding: space.lg },
  flex: { flex: 1 },
  header: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs, gap: space.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  swipeHint: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 },
  progress: { flexDirection: 'row', gap: space.xs },
  socialRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pager: { flex: 1, overflow: 'hidden' },
  page: { paddingHorizontal: space.lg, paddingTop: space.lg, paddingBottom: space.xxl, gap: space.xl },
  heading: { gap: space.xs },
  group: { gap: space.lg },
  field: { gap: space.sm },
  terms: { gap: space.md, padding: space.lg, borderRadius: radius.lg },
  termsHead: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  termsLink: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 32 },
  accept: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, gap: space.sm },
  footerRow: { flexDirection: 'row', gap: space.sm },
  backButton: { flex: 1 },
  nextButton: { flex: 2 },
  switch: { alignSelf: 'center', minHeight: touch, justifyContent: 'center' },
});
