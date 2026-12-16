import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { useTheme } from '@/hooks/use-theme';
import { fonts, motion, radius, ring, space } from '@/theme';

type Props = {
  value: string;
  onChangeText: (digits: string) => void;
  /** Chamado quando a pessoa termina de digitar (ou o sistema preenche) todos os dígitos. */
  onComplete?: (digits: string) => void;
  length?: number;
  error?: boolean;
  /** Código completo sendo conferido no servidor: o brilho corre sobre os dígitos. */
  verifying?: boolean;
  editable?: boolean;
  autoFocus?: boolean;
  accessibilityLabel: string;
  ref?: Ref<TextInputInstance>;
};

const GAP = space.sm;
/** Mola curta do dígito que entra na caixa: um pouco de sobra, assenta rápido. */
const DIGIT_SPRING = { duration: 280, dampingRatio: 0.55 } as const;
/** Varredura do brilho: atravessa a fileira em 1,1 s e espera 0,7 s antes da próxima. */
const SWEEP_MS = 1_100;
const SWEEP_PAUSE_MS = 700;

/**
 * Código de verificação em caixas, uma por dígito. Um campo de texto invisível cobre a fileira e recebe o teclado,
 * o "colar" e o preenchimento automático do código do e-mail ou SMS; as caixas só desenham o que ele tem.
 *
 * Movimento: cada dígito entra na sua caixa com uma mola curta (sobe, cresce de 70% e assenta) e a caixa dá um
 * pulinho; a caixa da vez tem borda vermelha e cursor piscando. Vazio e à espera, um brilho discreto varre a fileira
 * em loop; com o código completo sendo conferido, o brilho fica avermelhado e corre sobre os dígitos. Com "reduzir
 * movimento", o dígito só aparece, o cursor fica parado e não há brilho.
 */
export function CodeInput({
  value,
  onChangeText,
  onComplete,
  length = 6,
  error,
  verifying,
  editable = true,
  autoFocus,
  accessibilityLabel,
  ref,
}: Props) {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const [focused, setFocused] = useState(false);
  const [rowWidth, setRowWidth] = useState(0);
  const sweep = useSharedValue(0);

  const idle = value.length === 0 && !error && editable;
  const shimmering = !reduced && rowWidth > 0 && (idle || Boolean(verifying));

  useEffect(() => {
    if (!shimmering) {
      cancelAnimation(sweep);
      sweep.set(0);
      return;
    }
    sweep.set(0);
    sweep.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: SWEEP_MS, easing: Easing.linear }),
          withDelay(SWEEP_PAUSE_MS, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(sweep);
  }, [shimmering, sweep]);

  const slotWidth = rowWidth > 0 ? (rowWidth - GAP * (length - 1)) / length : 0;
  const shine = verifying
    ? scheme === 'dark'
      ? 'rgba(237,66,75,0.22)'
      : 'rgba(205,25,35,0.12)'
    : scheme === 'dark'
      ? 'rgba(255,255,255,0.09)'
      : 'rgba(28,26,20,0.07)';
  const activeIndex = focused && editable ? Math.min(value.length, length - 1) : -1;

  return (
    <View>
      <View
        style={styles.row}
        onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {Array.from({ length }, (_, index) => (
          <Slot
            key={index}
            char={value[index] ?? ''}
            active={index === activeIndex && value.length < length}
            error={Boolean(error)}
            reduced={reduced}
            sweep={sweep}
            shimmering={shimmering}
            shine={shine}
            offset={index * (slotWidth + GAP)}
            rowWidth={rowWidth}
            slotWidth={slotWidth}
            colors={colors}
          />
        ))}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').slice(0, length);
          onChangeText(digits);
          if (digits.length === length) onComplete?.(digits);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        editable={editable}
        caretHidden
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={`${value.length} de ${length} dígitos`}
        style={styles.hidden}
      />
    </View>
  );
}

function Slot({
  char,
  active,
  error,
  reduced,
  sweep,
  shimmering,
  shine,
  offset,
  rowWidth,
  slotWidth,
  colors,
}: {
  char: string;
  active: boolean;
  error: boolean;
  reduced: boolean;
  sweep: SharedValue<number>;
  shimmering: boolean;
  shine: string;
  offset: number;
  rowWidth: number;
  slotWidth: number;
  colors: ReturnType<typeof useTheme>['colors'];
}) {
  const pop = useSharedValue(char ? 1 : 0);
  const bump = useSharedValue(1);
  const caret = useSharedValue(1);

  // Dígito novo: entra com mola e a caixa dá um pulinho. Apagado: some na hora.
  useEffect(() => {
    if (!char) {
      pop.set(0);
      return;
    }
    if (reduced) {
      pop.set(1);
      return;
    }
    pop.set(0);
    pop.set(withSpring(1, DIGIT_SPRING));
    bump.set(withSequence(withTiming(1.06, { duration: 90, easing: motion.easeOut }), withSpring(1, { duration: 300, dampingRatio: 0.5 })));
  }, [char, reduced, pop, bump]);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(caret);
      caret.set(1);
      return;
    }
    caret.set(1);
    caret.set(withRepeat(withSequence(withDelay(450, withTiming(0, { duration: 120 })), withDelay(330, withTiming(1, { duration: 120 }))), -1));
    return () => cancelAnimation(caret);
  }, [active, reduced, caret]);

  const band = slotWidth * 1.6;
  const boxStyle = useAnimatedStyle(() => ({ transform: [{ scale: bump.get() }] }));
  const digitStyle = useAnimatedStyle(() => {
    const p = pop.get();
    return {
      opacity: interpolate(p, [0, 0.35], [0, 1], 'clamp'),
      transform: [{ translateY: (1 - p) * 10 }, { scale: 0.7 + 0.3 * p }],
    };
  });
  const caretStyle = useAnimatedStyle(() => ({ opacity: caret.get() }));
  const shineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sweep.get() * (rowWidth + band) - band - offset }],
  }));

  const borderStyle = error
    ? { borderWidth: 1.5, borderColor: colors.red }
    : active
      ? { borderWidth: 1.5, borderColor: colors.red }
      : ring(colors);

  return (
    <Animated.View style={[styles.slot, { backgroundColor: colors.surface }, borderStyle, boxStyle]}>
      {shimmering ? (
        <Animated.View style={[styles.shine, { width: band }, shineStyle]}>
          <LinearGradient
            colors={['transparent', shine, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
      {char ? (
        <Animated.View style={digitStyle}>
          <AppText style={styles.digit} maxFontSizeMultiplier={1.3} color={error ? 'red' : 'text'}>
            {char}
          </AppText>
        </Animated.View>
      ) : active ? (
        <Animated.View style={[styles.caret, { backgroundColor: colors.red }, caretStyle]} />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP },
  slot: {
    flex: 1,
    height: 60,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shine: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  digit: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  caret: { width: 2, height: 26, borderRadius: 1 },
  // Cobre a fileira para o toque e o "colar" caírem nele, mas não aparece.
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.015, color: 'transparent', fontSize: 1 },
});
