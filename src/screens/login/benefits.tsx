import { CirclePlus, Handshake, ScanSearch, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { fonts, space } from '@/theme';

type Benefit = { icon: LucideIcon; title: string };

export const BENEFITS: Benefit[] = [
  { icon: CirclePlus, title: 'Anuncie seu veículo' },
  { icon: ScanSearch, title: 'Consulta por placa' },
  { icon: Handshake, title: 'Repasse entre lojistas' },
];

/** Altura de um card mais o espaço até o próximo: o Billboard mostra só os que cabem. */
export const BENEFIT_STEP = 44;

/** Deslocamento de cada card para a pilha parecer solta sobre a foto, sem formar coluna. */
const OFFSETS = [0, 28, 10];

/** Mola do "pop" de cada card: sobra visível, assenta em meio segundo. */
export const BENEFIT_SPRING = { duration: 520, dampingRatio: 0.62 } as const;
/** Intervalo entre um card e o seguinte. */
export const BENEFIT_STAGGER_MS = 110;
/** Espera depois de a frase e os números começarem a subir. */
export const BENEFIT_DELAY_MS = 380;

/**
 * Cards dos benefícios sobre a foto do login, em pílulas escuras translúcidas com o ícone num círculo vermelho.
 * Entram um depois do outro com um "pop" de mola (escala de 90% a 100%, subindo 12 pt e aparecendo). O progresso de
 * cada card vem de fora (Billboard), para não repetir a entrada quando o teclado abre e fecha. Mostra os `count`
 * primeiros, os que cabem entre a marca e os números.
 */
export function Benefits({ progress, reduced, count }: { progress: SharedValue<number>[]; reduced: boolean; count: number }) {
  const shown = BENEFITS.slice(0, Math.max(0, count));
  if (shown.length === 0) return null;
  return (
    <View
      style={styles.root}
      accessible
      accessibilityLabel={`Na PHC Auto: ${shown.map((item) => item.title.toLocaleLowerCase('pt-BR')).join(', ')}`}>
      {shown.map((item, index) => (
        <Card key={item.title} benefit={item} progress={progress[index]} offset={OFFSETS[index] ?? 0} reduced={reduced} />
      ))}
    </View>
  );
}

function Card({ benefit, progress, offset, reduced }: { benefit: Benefit; progress: SharedValue<number>; offset: number; reduced: boolean }) {
  const Icon = benefit.icon;
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const opacity = interpolate(p, [0, 0.35], [0, 1], 'clamp');
    if (reduced) return { opacity };
    return { opacity, transform: [{ translateY: (1 - p) * 12 }, { scale: 0.9 + 0.1 * p }] };
  });
  return (
    <Animated.View style={[styles.card, { marginLeft: offset }, style]}>
      <View style={styles.icon}>
        <Icon size={16} color="#ffffff" strokeWidth={2.4} />
      </View>
      <Text style={styles.title} maxFontSizeMultiplier={1.2} numberOfLines={1}>
        {benefit.title}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { gap: BENEFIT_STEP - 38, alignItems: 'flex-start' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm + 2,
    height: 38,
    paddingLeft: 5,
    paddingRight: space.lg,
    borderRadius: 999,
    backgroundColor: 'rgba(17,17,19,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    maxWidth: '88%',
  },
  icon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#cd1923', alignItems: 'center', justifyContent: 'center' },
  title: { flexShrink: 1, fontFamily: fonts.heading, fontSize: 14, lineHeight: 18, letterSpacing: -0.2, color: '#ffffff' },
});
