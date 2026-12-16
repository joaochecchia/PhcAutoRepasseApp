import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

/** Superfície por baixo do brilho: muda as cores da faixa para ela aparecer sem manchar. */
type Tone = 'light' | 'dark' | 'color';

const BANDS: Record<Tone, readonly [string, string, ...string[]]> = {
  // Fundo branco/bege: bordas um pouco mais escuras e o miolo claro, como um reflexo em metal escovado.
  light: ['rgba(255,255,255,0)', 'rgba(28,26,20,0.05)', 'rgba(255,255,255,0.95)', 'rgba(28,26,20,0.05)', 'rgba(255,255,255,0)'],
  dark: ['rgba(255,255,255,0)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0.16)', 'rgba(255,255,255,0.03)', 'rgba(255,255,255,0)'],
  // Etiqueta colorida (vermelha, preta): reflexo branco mais forte.
  color: ['rgba(255,255,255,0)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'],
};

/**
 * Brilho metálico que atravessa uma superfície em diagonal, o mesmo do código de verificação: a faixa cruza da esquerda
 * para a direita em `duration` ms (linear) e espera `pause` ms antes da próxima. Fica por cima de tudo, sem receber
 * toque; o pai precisa de `overflow: 'hidden'` e dos cantos dele. Com "reduzir movimento" (ou `active` falso), não
 * aparece.
 */
export function Shimmer({
  active = true,
  tone = 'light',
  duration = 1_100,
  pause = 700,
  delay = 0,
}: {
  active?: boolean;
  tone?: Tone;
  duration?: number;
  pause?: number;
  /** Espera antes da primeira passada (para várias etiquetas na tela não brilharem juntas). */
  delay?: number;
}) {
  const reduced = useReducedMotion();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const sweep = useSharedValue(0);
  const running = active && !reduced && size.width > 0;

  useEffect(() => {
    if (!running) {
      cancelAnimation(sweep);
      sweep.set(0);
      return;
    }
    sweep.set(0);
    sweep.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(withTiming(1, { duration, easing: Easing.linear }), withDelay(pause, withTiming(0, { duration: 0 }))),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(sweep);
  }, [running, duration, pause, delay, sweep]);

  const width = size.width;
  const band = Math.max(48, Math.min(140, width * 0.4));
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -band * 1.5 + sweep.get() * (width + band * 2) }, { rotate: '18deg' }],
  }));

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {running ? (
        <Animated.View style={[styles.band, { width: band, top: -size.height, height: size.height * 3 }, style]}>
          <LinearGradient colors={BANDS[tone]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', left: 0 },
});
