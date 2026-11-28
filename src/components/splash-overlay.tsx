import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { BRAND_CORNER } from '@/components/brand-logo';
import { useIntroProgress } from '@/hooks/use-intro';
import { useTheme } from '@/hooks/use-theme';
import { fonts, motion } from '@/theme';

/** Mesmas imagens e largura da splash nativa (app.json › expo-splash-screen) para a passagem não pular. */
const LOGO_LIGHT = require('@/assets/images/logo-light.png');
const LOGO_DARK = require('@/assets/images/logo-dark.png');
const LOGO = 168;
const CORNER = Math.round(LOGO * BRAND_CORNER);

/** Momentos da abertura (ms). */
const T = { press: 150, ring: 150, ring2: 290, shine: 300, tagline: 340, exit: 980 } as const;

/**
 * Abertura animada. A splash nativa mostra a marca parada, no tema do sistema; esta camada assume no mesmo lugar e:
 * 1. a marca "engata": afunda de leve e volta com uma mola curta;
 * 2. dois contornos vermelhos no formato do ícone se expandem e somem, como o giro do motor;
 * 3. um reflexo atravessa o ícone e a frase aparece embaixo;
 * 4. tudo dissolve enquanto a tela inicial sobe (useIntroProgress).
 * Cerca de 1,4 s. Com "reduzir movimento", só esmaece.
 */
export function SplashOverlay({ ready }: { ready: boolean }) {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const intro = useIntroProgress();
  const [visible, setVisible] = useState(true);
  const [laidOut, setLaidOut] = useState(false);

  const press = useSharedValue(1);
  const ring1 = useSharedValue(0);
  const ring2 = useSharedValue(0);
  const shine = useSharedValue(0);
  const tagline = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    if (!ready || !laidOut) return;
    SplashScreen.hideAsync().catch(() => undefined);

    const finish = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(setVisible, false);
    };

    if (reduced) {
      intro.set(withTiming(1, { duration: 250 }));
      exit.set(withTiming(1, { duration: 250 }, finish));
      return;
    }

    press.set(
      withSequence(withTiming(0.92, { duration: T.press, easing: motion.easeOut }), withSpring(1, motion.pop)),
    );
    ring1.set(withDelay(T.ring, withTiming(1, { duration: 760, easing: motion.easeOut })));
    ring2.set(withDelay(T.ring2, withTiming(1, { duration: 760, easing: motion.easeOut })));
    shine.set(withDelay(T.shine, withTiming(1, { duration: 620, easing: motion.easeInOut })));
    tagline.set(withDelay(T.tagline, withTiming(1, { duration: 320, easing: motion.easeOut })));
    intro.set(withDelay(T.exit - 20, withTiming(1, { duration: 520, easing: motion.easeOut })));
    exit.set(withDelay(T.exit, withTiming(1, { duration: 380, easing: motion.easeOut }, finish)));
  }, [ready, laidOut, reduced, intro, exit, press, ring1, ring2, shine, tagline]);

  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const logo = useAnimatedStyle(() => ({
    opacity: interpolate(exit.get(), [0, 0.7], [1, 0], 'clamp'),
    transform: [{ scale: press.get() * interpolate(exit.get(), [0, 1], [1, 1.12]) }],
  }));
  const shineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(shine.get(), [0, 1], [-LOGO * 0.9, LOGO * 1.1]) }, { rotate: '20deg' }],
  }));
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: tagline.get() * (1 - exit.get()),
    transform: [{ translateY: interpolate(tagline.get(), [0, 1], [8, 0]) }],
  }));

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.root, { backgroundColor: colors.bg }, backdrop]}
      onLayout={() => setLaidOut(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.center}>
        <Ring progress={ring1} color={colors.red} peak={scheme === 'dark' ? 0.55 : 0.4} />
        <Ring progress={ring2} color={colors.red} peak={scheme === 'dark' ? 0.35 : 0.25} />
        <Animated.View style={[styles.logo, logo]}>
          <Image source={scheme === 'dark' ? LOGO_DARK : LOGO_LIGHT} style={styles.logoImage} contentFit="contain" />
          <Animated.View style={[styles.shine, shineStyle]}>
            <LinearGradient
              colors={['rgba(255,255,255,0)', scheme === 'dark' ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.tagline, taglineStyle]}>
        <AppText style={[styles.taglineText, { color: colors.muted }]}>Repasse de veículos</AppText>
      </Animated.View>
    </Animated.View>
  );
}

/** Contorno no formato do ícone que cresce e some. */
function Ring({ progress, color, peak }: { progress: SharedValue<number>; color: string; peak: number }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 0.12, 1], [0, peak, 0]),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [1, 1.6]) }],
  }));
  return <Animated.View style={[styles.ring, { borderColor: color }, style]} />;
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  center: { width: LOGO, height: LOGO, alignItems: 'center', justifyContent: 'center' },
  logo: { width: LOGO, height: LOGO, borderRadius: CORNER, overflow: 'hidden' },
  logoImage: { width: LOGO, height: LOGO },
  shine: { position: 'absolute', top: -LOGO * 0.3, left: 0, width: LOGO * 0.42, height: LOGO * 1.6 },
  ring: { position: 'absolute', width: LOGO, height: LOGO, borderRadius: CORNER, borderWidth: 2 },
  tagline: { position: 'absolute', top: '50%', marginTop: LOGO / 2 + 28, left: 0, right: 0, alignItems: 'center' },
  taglineText: { fontFamily: fonts.medium, fontSize: 14, letterSpacing: 0.4 },
});
