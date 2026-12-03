import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

export type PermissionSheetOptions = {
  icon: LucideIcon;
  title: string;
  message: string;
  /** O que a pessoa precisa saber antes de decidir: quando o recurso é usado e o que sai do aparelho. */
  points?: { icon: LucideIcon; text: string }[];
  /** Linha final, em letra menor. */
  note?: string;
  primary: string;
  /** Só fora da pré-permissão (ex.: recurso desligado nos ajustes). A Apple recusa pré-permissão com saída. */
  secondary?: string;
};

type Answer = 'primary' | 'secondary' | 'unshown';

/** Hosts montados, do mais antigo ao mais novo. O último é o da tela no topo. */
const presenters: ((options: PermissionSheetOptions) => Promise<Answer>)[] = [];

/**
 * Mostra a folha e devolve 'primary' ou 'secondary' conforme o botão. Devolve 'unshown' quando o iOS não conseguiu
 * apresentar a folha; quem chama segue sem ela, em vez de deixar a pessoa sem resposta.
 */
export function showPermissionSheet(options: PermissionSheetOptions): Promise<Answer> {
  const present = presenters.at(-1);
  return present ? present(options) : Promise.resolve('unshown');
}

/** Tempo para o iOS confirmar que a folha apareceu (onShow). */
const SHOW_TIMEOUT = 1500;

/**
 * Folha no rodapé que explica uma permissão antes do pedido do sistema. Uma fica na raiz, dentro do
 * AppThemeProvider; no iOS, cada tela aberta como folha (modal) monta a sua, porque o Modal da raiz não abre por
 * cima de uma folha. showPermissionSheet usa sempre a montada por último.
 *
 * Cuidados do iOS, onde um Modal transparente que não fecha vira uma camada invisível que engole os toques:
 * - a folha já nasce visível e quem anima é o próprio Modal (fade), sem depender de animação em JS;
 * - só fecha depois de o iOS confirmar que abriu (onShow); fechar no meio da abertura é ignorado pelo sistema;
 * - se o iOS não confirmar a abertura, desiste e devolve 'unshown';
 * - só responde depois de sumir (onDismiss): a câmera aberta enquanto um Modal ainda fecha é descartada.
 */
export function PermissionSheetHost() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<PermissionSheetOptions | null>(null);
  const [visible, setVisible] = useState(false);
  const resolver = useRef<((answer: Answer) => void) | null>(null);
  const answer = useRef<Answer>('unshown');
  const shown = useRef(false);
  const pendingClose = useRef<Answer | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);

  function deliver() {
    if (watchdog.current) clearTimeout(watchdog.current);
    watchdog.current = null;
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(answer.current);
  }

  function hide(result: Answer) {
    answer.current = result;
    setVisible(false);
    if (Platform.OS === 'ios' && result !== 'unshown') setTimeout(deliver, 1000);
    else deliver();
  }

  // O iOS não confirmou a abertura: a folha não está na tela, então não deixa a pessoa esperando.
  const giveUp = useEffectEvent(() => {
    if (!shown.current) hide('unshown');
  });

  useEffect(() => {
    const present = (options: PermissionSheetOptions) =>
      new Promise<Answer>((resolve) => {
        resolver.current?.('unshown');
        resolver.current = resolve;
        answer.current = 'unshown';
        shown.current = false;
        pendingClose.current = null;
        setSheet(options);
        setVisible(true);
        if (watchdog.current) clearTimeout(watchdog.current);
        watchdog.current = setTimeout(giveUp, SHOW_TIMEOUT);
      });
    presenters.push(present);
    return () => {
      presenters.splice(presenters.indexOf(present), 1);
    };
  }, []);

  function onShow() {
    shown.current = true;
    if (watchdog.current) clearTimeout(watchdog.current);
    watchdog.current = null;
    if (pendingClose.current) hide(pendingClose.current);
  }

  function close(result: Answer) {
    if (!visible || pendingClose.current) return;
    pendingClose.current = result;
    if (shown.current || Platform.OS !== 'ios') hide(result);
  }

  const Icon = sheet?.icon;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onDismiss={deliver}
      onRequestClose={() => close('secondary')}>
      <View style={[styles.root, { backgroundColor: colors.scrim }]}>
        {sheet && Icon ? (
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              { backgroundColor: colors.elevated, borderColor: colors.border, paddingBottom: insets.bottom + space.lg },
            ]}>
            <View style={[styles.badge, { backgroundColor: colors.redTint, borderColor: colors.redBorder }]}>
              <Icon size={30} color={colors.red} strokeWidth={1.75} />
            </View>
            <View style={styles.text}>
              <AppText variant="title" accessibilityRole="header" style={styles.center}>
                {sheet.title}
              </AppText>
              <AppText color="muted" style={styles.center}>
                {sheet.message}
              </AppText>
            </View>
            {sheet.points?.length ? (
              <View style={[styles.points, { backgroundColor: colors.subtle, borderColor: colors.border }]}>
                {sheet.points.map(({ icon: PointIcon, text }) => (
                  <View key={text} style={styles.point}>
                    <PointIcon size={18} color={colors.muted} strokeWidth={2} />
                    <AppText style={styles.pointText}>{text}</AppText>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.actions}>
              <Button label={sheet.primary} onPress={() => close('primary')} />
              {sheet.secondary ? <Button label={sheet.secondary} variant="ghost" onPress={() => close('secondary')} /> : null}
            </View>
            {sheet.note ? (
              <AppText variant="caption" color="muted" style={styles.center}>
                {sheet.note}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    paddingTop: space.xxxl,
    paddingHorizontal: space.xxl,
    gap: space.xl,
  },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  text: { gap: space.sm },
  center: { textAlign: 'center' },
  points: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  point: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  pointText: { flex: 1 },
  actions: { gap: space.xs },
});
