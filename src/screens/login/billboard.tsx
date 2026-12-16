import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  ReduceMotion,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchPlatformNumbers } from '@/api/ads';
import { BrandLogo } from '@/components/brand-logo';
import { useIntroProgress } from '@/hooks/use-intro';
import { formatCount } from '@/utils/format';
import { fonts, motion, space } from '@/theme';

/** A mesma foto do banner da home: é a única foto de veículo do app. */
const PHOTO = require('@/assets/images/hero.jpg');

/** Quanto a folha do formulário sobe por cima da foto. */
export const SHEET_OVERLAP = 24;

/** Sobre a foto o texto é sempre claro, nos dois temas: o escurecimento embaixo garante o contraste. */
const ON_PHOTO = '#ffffff';
const ON_PHOTO_MUTED = 'rgba(255,255,255,0.86)';

/**
 * Topo da tela de login, a vitrine da marca: a foto do carro preto com a lanterna acesa, a marca e os números da
 * plataforma (à venda agora e vendidos). Ocupa só o espaço que o formulário deixa (flex), para a tela caber sem rolar;
 * em tela baixa fica no mínimo e a tela rola. A foto se move devagar (aproximação lenta, ida e volta) e, na entrada,
 * um rastro de luz vermelha atravessa a foto na altura da lanterna enquanto os números sobem. Com "reduzir
 * movimento", a foto fica parada e tudo só aparece. Com o teclado aberto ou no código de verificação, encolhe para a
 * faixa da marca.
 */
export function Billboard({ compact }: { compact: boolean }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const intro = useIntroProgress();
  const numbers = useQuery({ queryKey: ['numbers'], queryFn: ({ signal }) => fetchPlatformNumbers(signal) });

  const drift = useSharedValue(0);
  const enter = useSharedValue(0);
  const trail = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    drift.set(withRepeat(withTiming(1, { duration: 18_000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [reduced, drift]);

  // Entra quando a logo da abertura começa a sair (ou na hora, se a abertura já passou, como depois de sair da conta).
  useAnimatedReaction(
    () => intro.get() > 0.05,
    (started, previous) => {
      if (!started || previous) return;
      if (reduced) {
        enter.set(withTiming(1, { duration: 200 }));
        return;
      }
      enter.set(withTiming(1, { duration: 700, easing: motion.easeOut }));
      trail.set(withDelay(120, withTiming(1, { duration: 1_100, easing: motion.easeInOut })));
    },
  );

  const photoStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: reduced ? 1.04 : interpolate(drift.get(), [0, 1], [1.12, 1.03]) },
      { translateX: reduced ? 0 : interpolate(drift.get(), [0, 1], [-12, 12]) },
    ],
  }));

  const trailWidth = width * 0.7;
  const trailStyle = useAnimatedStyle(() => ({
    opacity: interpolate(trail.get(), [0, 0.15, 0.75, 1], [0, 1, 1, 0]),
    transform: [{ translateX: interpolate(trail.get(), [0, 1], [-trailWidth, width]) }],
  }));

  const anunciados = numbers.data?.anunciados;
  const vendidos = numbers.data?.vendidos;
  const minHeight = insets.top + (compact ? 72 : 168) + SHEET_OVERLAP;

  return (
    <Animated.View
      layout={LinearTransition.duration(320).easing(motion.easeOut).reduceMotion(ReduceMotion.System)}
      style={[styles.root, compact ? null : styles.grow, { minHeight, paddingTop: insets.top + space.sm }]}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[StyleSheet.absoluteFill, photoStyle]}>
          <Image source={PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="center" transition={0} />
        </Animated.View>
        {/* Escurece o céu claro da foto para a barra de status e a marca, e o asfalto para os números. */}
        <LinearGradient
          colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0.12)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.86)']}
          locations={[0, 0.3, 0.5, 1]}
          style={StyleSheet.absoluteFill}
        />
        {compact ? null : (
          <Animated.View style={[styles.trail, { width: trailWidth }, trailStyle]}>
            <LinearGradient
              colors={['rgba(237,66,75,0)', 'rgba(237,66,75,0.85)', 'rgba(255,214,214,0.95)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
      </View>

      <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="PHC Auto">
        <BrandLogo size={36} />
        <Text style={styles.wordmark} maxFontSizeMultiplier={1.4}>
          PHC Auto
        </Text>
      </View>

      {compact || anunciados == null || vendidos == null ? null : (
        <Animated.View
          entering={FadeIn.duration(240).reduceMotion(ReduceMotion.System)}
          exiting={FadeOut.duration(140)}
          style={[styles.stats, { paddingBottom: SHEET_OVERLAP + space.lg }]}
          accessible
          accessibilityLabel={`${formatCount(anunciados)} veículos à venda agora, ${formatCount(vendidos)} vendidos pelo PHC`}>
          <Rise progress={enter} from={0}>
            <Stat value={anunciados} label="à venda agora" />
          </Rise>
          <View style={styles.divider} />
          <Rise progress={enter} from={0.2}>
            <Stat value={vendidos} label="vendidos pelo PHC" />
          </Rise>
        </Animated.View>
      )}
    </Animated.View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View>
      <Text style={styles.statValue} maxFontSizeMultiplier={1.4}>
        {formatCount(value)}
      </Text>
      <Text style={styles.statLabel} maxFontSizeMultiplier={1.6}>
        {label}
      </Text>
    </View>
  );
}

/** Sobe e aparece conforme o progresso da entrada, a partir de `from` (0 a 1), para escalonar os blocos. */
function Rise({ progress, from, children }: { progress: SharedValue<number>; from: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    const local = interpolate(progress.get(), [from * 0.6, from * 0.6 + 0.6], [0, 1], 'clamp');
    return { opacity: local, transform: [{ translateY: (1 - local) * 14 }] };
  });
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    backgroundColor: '#0d0d0f',
  },
  grow: { flexGrow: 1 },
  trail: { position: 'absolute', left: 0, top: '47%', height: 2, borderRadius: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start', minHeight: 44 },
  wordmark: { fontFamily: fonts.heading, fontSize: 18, letterSpacing: -0.3, color: ON_PHOTO },
  stats: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xl, paddingTop: space.lg },
  divider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.35)' },
  statValue: { fontFamily: fonts.heading, fontSize: 32, lineHeight: 36, letterSpacing: -1, color: ON_PHOTO },
  statLabel: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: ON_PHOTO_MUTED },
});
