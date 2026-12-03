import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';

export type DialogAction = {
  label: string;
  /** cancel fecha sem agir; destructive é a ação principal, em vermelho. */
  kind?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type DialogOptions = { title: string; message?: string; actions?: DialogAction[] };

/** Hosts montados, do mais antigo ao mais novo. O último é o da tela no topo. */
const presenters: ((options: DialogOptions) => void)[] = [];

/** Tempo para o iOS confirmar que o diálogo apareceu (onShow). */
const SHOW_TIMEOUT = 1500;

/**
 * Substitui o Alert nativo, que no Android sai branco e ignora o tema escolhido no app.
 * Uso igual ao Alert: showDialog({ title, message, actions }). Sem actions, mostra só "Entendi".
 */
export function showDialog(options: DialogOptions) {
  presenters.at(-1)?.(options);
}

/**
 * Um fica na raiz, dentro do AppThemeProvider. No iOS, cada tela aberta como folha (modal) monta o seu: o Modal do
 * React Native se apresenta a partir da tela onde está, e o da raiz não abre enquanto uma folha está na frente
 * (o toque parecia não fazer nada). showDialog usa sempre o host montado por último.
 */
export function DialogHost() {
  const { colors } = useTheme();
  const [dialog, setDialog] = useState<DialogOptions | null>(null);
  const pending = useRef<(() => void) | null>(null);
  // No iOS, fechar um Modal que ainda está abrindo é ignorado pelo sistema e deixa uma camada invisível que engole
  // os toques (o app parece congelado). O fechamento espera o onShow.
  const shown = useRef(false);
  const pendingClose = useRef<{ action?: DialogAction } | null>(null);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const present = (options: DialogOptions) => {
      setDialog(options);
      if (Platform.OS !== 'ios' || shown.current) return;
      // Se o iOS não confirmar a abertura, o diálogo não está na tela: solta o estado para o próximo poder abrir.
      if (watchdog.current) clearTimeout(watchdog.current);
      watchdog.current = setTimeout(() => {
        watchdog.current = null;
        if (shown.current) return;
        pendingClose.current = null;
        setDialog(null);
      }, SHOW_TIMEOUT);
    };
    presenters.push(present);
    return () => {
      presenters.splice(presenters.indexOf(present), 1);
      if (watchdog.current) clearTimeout(watchdog.current);
    };
  }, []);

  function runPending() {
    shown.current = false;
    const run = pending.current;
    pending.current = null;
    run?.();
  }

  function onShow() {
    shown.current = true;
    if (watchdog.current) clearTimeout(watchdog.current);
    watchdog.current = null;
    const queued = pendingClose.current;
    pendingClose.current = null;
    if (queued) finish(queued.action);
  }

  const actions: DialogAction[] = dialog?.actions?.length ? dialog.actions : [{ label: 'Entendi' }];
  const cancel = actions.find((action) => action.kind === 'cancel');
  const stacked = actions.length > 2;

  function close(action?: DialogAction) {
    if (pendingClose.current) return;
    if (Platform.OS === 'ios' && !shown.current) {
      pendingClose.current = { action };
      return;
    }
    finish(action);
  }

  function finish(action?: DialogAction) {
    setDialog(null);
    if (action?.kind === 'destructive') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (!action?.onPress) return;
    if (Platform.OS !== 'ios') {
      action.onPress();
      return;
    }
    // No iOS, uma tela nativa (galeria, câmera, compartilhar) aberta enquanto o Modal ainda fecha é descartada sem
    // aviso. A ação espera o Modal sumir (onDismiss); o tempo limite só cobre o caso de onDismiss não chegar.
    pending.current = action.onPress;
    setTimeout(runPending, 1000);
  }

  // Tocar fora ou no voltar do Android só fecha quando existe um caminho neutro (cancelar ou aviso simples).
  const dismissible = Boolean(cancel) || actions.length === 1;
  const dismiss = () => {
    if (dismissible) close(cancel ?? actions[0]);
  };

  return (
    <Modal
      visible={Boolean(dialog)}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onDismiss={runPending}
      onRequestClose={dismiss}>
      <View style={styles.center}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
          onPress={dismiss}
          accessible={false}
          importantForAccessibility="no"
        />
        {dialog ? (
          <View
            accessibilityViewIsModal
            accessibilityRole="alert"
            style={[styles.card, { backgroundColor: colors.elevated, borderColor: colors.border }]}>
            <View style={styles.text}>
              <AppText variant="title" accessibilityRole="header">
                {dialog.title}
              </AppText>
              {dialog.message ? <AppText color="muted">{dialog.message}</AppText> : null}
            </View>
            <View style={[styles.actions, stacked && styles.stacked]}>
              {actions.map((action, index) => {
                const main = action.kind === 'destructive' || (action.kind !== 'cancel' && index === actions.length - 1);
                return (
                  <Button
                    key={action.label}
                    label={action.label}
                    variant={main ? 'primary' : 'secondary'}
                    onPress={() => close(action)}
                    style={stacked ? undefined : styles.flex}
                  />
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.xxl,
    gap: space.xl,
  },
  text: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  stacked: { flexDirection: 'column-reverse' },
  flex: { flex: 1 },
});
