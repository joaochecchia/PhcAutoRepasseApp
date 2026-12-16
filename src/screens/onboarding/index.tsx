import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { BadgeCheck, Bell, CarFront, Check, Handshake, Heart, MessageCircle, Plus, Search, TrendingDown } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedReaction,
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BrandLogo } from '@/components/brand-logo';
import { Button } from '@/components/button';
import { vehicleTypes } from '@/data/catalog';
import { useIntroProgress } from '@/hooks/use-intro';
import { useTheme } from '@/hooks/use-theme';
import { fonts, motion, palette, radius, space, type Colors } from '@/theme';

/** Troca de página: assenta sem sobra; ao soltar o dedo, herda a velocidade do gesto. */
const PAGE_SPRING = { duration: 450, dampingRatio: 0.86, reduceMotion: ReduceMotion.System } as const;
/** Peças que voam e se encaixam na ilustração (montagem, revelação, órbita). */
const PIECE_SPRING = { duration: 560, dampingRatio: 0.68 } as const;
/** Uma volta completa da órbita dos tipos de veículo. */
const ORBIT_MS = 14_000;
/** Velocidade (pt/s) a partir da qual um arraste curto já troca de página. */
const FLICK = 400;

type Stage = (props: StageProps) => ReactNode;
type StageProps = { active: boolean; reduced: boolean; colors: Colors; width: number };

const PAGES: { overline: string; strong: string; soft: string; Stage: Stage }[] = [
  {
    overline: 'Anunciar',
    strong: 'Anuncie em minutos.',
    soft: 'Fotos, preço e a FIPE do lado, num anúncio só.',
    Stage: AssembleStage,
  },
  {
    overline: 'Consulta por placa',
    strong: 'Digite a placa.',
    soft: 'Veja versão, preço FIPE e ficha técnica na hora.',
    Stage: RevealStage,
  },
  {
    overline: 'Favoritos',
    strong: 'Guarde os que interessam.',
    soft: 'Um toque no coração e eles ficam salvos na sua conta.',
    Stage: FavoriteStage,
  },
  {
    overline: 'Fila de espera',
    strong: 'Não achou o carro?',
    soft: 'Entre na fila e avisamos quando chegar um igual.',
    Stage: WaitlistStage,
  },
  {
    overline: 'Chat',
    strong: 'Fale direto com o vendedor.',
    soft: 'Tire dúvidas e combine a visita sem sair do app.',
    Stage: ChatStage,
  },
  {
    overline: 'Notificações',
    strong: 'Fique sabendo na hora.',
    soft: 'Mensagens, queda de preço e o seu anúncio no ar.',
    Stage: NotifyStage,
  },
  {
    overline: 'Repasse',
    strong: 'Do carro à linha amarela.',
    soft: 'Motos, caminhões, barcos e lotes de repasse entre lojistas.',
    Stage: OrbitStage,
  },
];
const LAST = PAGES.length - 1;

/**
 * Apresentação do primeiro acesso, uma vez por aparelho, antes da home ou do login (liga e desliga em
 * `ONBOARDING_ENABLED`, `use-onboarding.ts`).
 * Sete páginas num bloco escuro, deslizadas com o dedo ou pelo botão:
 *
 * 1. Anunciar: as peças de um anúncio (foto, título, preço, selos) voam de fora e se montam num card.
 * 2. Consulta por placa: um círculo se expande do centro e revela a placa e o que a consulta traz.
 * 3. Favoritos: os cards entram, o coração do primeiro enche com um pulo e um estouro, e o aviso "salvo" sobe.
 * 4. Fila de espera: o pedido se monta, um radar procura e o veículo que chegou cai encaixado, com um estouro.
 * 5. Chat: a pergunta sai, o vendedor "digita" (três pontos) e a resposta e a confirmação entram em seguida.
 * 6. Notificações: o sino balança e os avisos caem de cima, um sobre o outro.
 * 7. Repasse: os tipos de veículo giram numa órbita com profundidade em volta do selo de repasse.
 *
 * A primeira página entra quando a logo da abertura começa a sair, crescendo de 94% e aparecendo. Com "reduzir
 * movimento", as peças só aparecem, a órbita fica parada e a troca de página é imediata.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const intro = useIntroProgress();
  const page = useSharedValue(0);
  const start = useSharedValue(0);
  const welcome = useSharedValue(0);
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);

  useAnimatedReaction(
    () => intro.get() > 0.05,
    (on, previous) => {
      if (!on || previous) return;
      welcome.set(reduced ? withTiming(1, { duration: 200 }) : withTiming(1, { duration: 700, easing: motion.easeOut }));
      scheduleOnRN(setStarted, true);
    },
  );

  function settle(target: number) {
    if (target === index) return;
    Haptics.selectionAsync();
    setIndex(target);
  }

  function go(target: number) {
    page.set(withSpring(target, PAGE_SPRING));
    settle(target);
  }

  function finish() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onDone();
  }

  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onStart(() => {
      start.set(page.get());
    })
    .onUpdate((event) => {
      const raw = start.get() - event.translationX / width;
      // Além da primeira e da última página o arraste resiste (elástico), em vez de parar seco.
      page.set(raw < 0 ? raw * 0.3 : raw > LAST ? LAST + (raw - LAST) * 0.3 : raw);
    })
    .onEnd((event) => {
      const from = Math.round(start.get());
      let target = Math.round(page.get());
      if (event.velocityX < -FLICK) target = from + 1;
      else if (event.velocityX > FLICK) target = from - 1;
      target = Math.max(0, Math.min(LAST, target));
      page.set(withSpring(target, { ...PAGE_SPRING, velocity: -event.velocityX / width }));
      scheduleOnRN(settle, target);
    });

  const welcomeStyle = useAnimatedStyle(() => {
    const value = welcome.get();
    if (reduced) return { opacity: value };
    return { opacity: value, transform: [{ scale: 0.94 + 0.06 * value }] };
  });
  const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -page.get() * width }] }));

  return (
    <View style={[styles.root, { backgroundColor: colors.ink, paddingTop: insets.top, paddingBottom: insets.bottom + space.lg }]}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="PHC Auto">
          <BrandLogo size={32} />
          <Text style={[styles.wordmark, { color: colors.inkText }]} maxFontSizeMultiplier={1.4}>
            PHC Auto
          </Text>
        </View>
        <Pressable
          onPress={finish}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Pular apresentação"
          style={({ pressed }) => [styles.skip, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.skipText, { color: colors.inkMuted }]}>Pular</Text>
        </Pressable>
      </View>

      <Animated.View style={[styles.flex, welcomeStyle]}>
        <GestureDetector gesture={pan}>
          <View style={styles.viewport}>
            <Animated.View style={[styles.track, { width: width * PAGES.length }, trackStyle]}>
              {PAGES.map((item, i) => (
                <Page key={item.overline} item={item} i={i} page={page} width={width} active={started && index === i} reduced={reduced} colors={colors} />
              ))}
            </Animated.View>
          </View>
        </GestureDetector>
      </Animated.View>

      <View style={styles.footer}>
        <Dots page={page} colors={colors} />
        <Button
          label={index === LAST ? 'Começar' : 'Continuar'}
          accessibilityHint={index === LAST ? 'Fecha a apresentação e abre o app' : `Página ${index + 2} de ${PAGES.length}`}
          onPress={() => (index === LAST ? finish() : go(index + 1))}
        />
      </View>
    </View>
  );
}

function Page({
  item,
  i,
  page,
  width,
  active,
  reduced,
  colors,
}: {
  item: (typeof PAGES)[number];
  i: number;
  page: SharedValue<number>;
  width: number;
  active: boolean;
  reduced: boolean;
  colors: Colors;
}) {
  const { Stage } = item;
  // O texto corre um pouco mais rápido que a página e some nas bordas (paralaxe).
  const copyStyle = useAnimatedStyle(() => {
    const distance = page.get() - i;
    const opacity = interpolate(distance, [-1, 0, 1], [0, 1, 0], 'clamp');
    if (reduced) return { opacity };
    return { opacity, transform: [{ translateX: interpolate(distance, [-1, 0, 1], [width * 0.25, 0, -width * 0.25], 'clamp') }] };
  });
  return (
    <View style={[styles.page, { width }]} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}>
      <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Stage active={active} reduced={reduced} colors={colors} width={width} />
      </View>
      <Animated.View style={[styles.copy, copyStyle]}>
        <Text style={[styles.overline, { color: colors.red }]} maxFontSizeMultiplier={1.4}>
          {item.overline}
        </Text>
        {/* Título em duas vozes: a primeira frase forte, o resto apagado. */}
        <Text style={[styles.title, { color: colors.inkText }]} accessibilityRole="header" maxFontSizeMultiplier={1.4}>
          {item.strong} <Text style={{ color: colors.inkMuted }}>{item.soft}</Text>
        </Text>
      </Animated.View>
    </View>
  );
}

/** Pontos das páginas: a pílula vermelha corre entre eles junto com o dedo. */
function Dots({ page, colors }: { page: SharedValue<number>; colors: Colors }) {
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: page.get() * DOT_STEP }] }));
  return (
    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {PAGES.map((item) => (
        <View key={item.overline} style={styles.dotSlot}>
          <View style={[styles.dot, { backgroundColor: colors.inkLine }]} />
        </View>
      ))}
      <Animated.View style={[styles.dotActive, { backgroundColor: colors.red }, pill]} />
    </View>
  );
}

type From = { x?: number; y?: number; s?: number; r?: number };

/**
 * Peça da ilustração: parte de `from` (deslocada, girada, menor e invisível) e assenta com mola depois de `delay`
 * ms quando a página fica ativa. Ao sair, volta ao início depois que a página já deslizou para fora.
 */
function Piece({
  active,
  delay,
  from,
  reduced,
  style,
  children,
}: {
  active: boolean;
  delay: number;
  from: From;
  reduced: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      progress.set(withDelay(450, withTiming(0, { duration: 0 })));
      return;
    }
    progress.set(reduced ? withDelay(delay * 0.3, withTiming(1, { duration: 220 })) : withDelay(delay, withSpring(1, PIECE_SPRING)));
  }, [active, delay, reduced, progress]);
  const x = from.x ?? 0;
  const y = from.y ?? 0;
  const s = from.s ?? 1;
  const r = from.r ?? 0;
  const animated = useAnimatedStyle(() => {
    const value = progress.get();
    const opacity = interpolate(value, [0, 0.3], [0, 1], 'clamp');
    if (reduced) return { opacity };
    const rest = 1 - value;
    return {
      opacity,
      transform: [{ translateX: rest * x }, { translateY: rest * y }, { rotate: `${rest * r}deg` }, { scale: s + (1 - s) * value }],
    };
  });
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Anel que se expande e some quando uma peça "pousa" (o estouro do encaixe). */
function Burst({ active, delay, reduced, color, size }: { active: boolean; delay: number; reduced: boolean; color: string; size: number }) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(0);
    if (!active || reduced) return;
    progress.set(withDelay(delay, withTiming(1, { duration: 650, easing: motion.easeOut })));
  }, [active, delay, reduced, progress]);
  const style = useAnimatedStyle(() => {
    const value = progress.get();
    return {
      opacity: interpolate(value, [0, 0.08, 1], [0, 0.75, 0]),
      transform: [{ scale: 0.6 + 1.3 * value }],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, style]}
    />
  );
}

/** Página 1: o anúncio se monta a partir das peças que chegam de fora da tela. */
function AssembleStage({ active, reduced, colors, width }: StageProps) {
  const cardWidth = Math.min(width - 72, 300);
  const deal = palette.dark;
  return (
    <Piece active={active} delay={0} from={{ y: 40, s: 0.92 }} reduced={reduced} style={[styles.adCard, { width: cardWidth, backgroundColor: colors.inkRaised, borderColor: colors.inkLine }]}>
      <Piece active={active} delay={60} from={{ x: -120, y: -90, r: -10, s: 0.8 }} reduced={reduced}>
        <LinearGradient colors={['#2a2a2f', '#3b1a1f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.adPhoto}>
          <CarFront size={48} color={colors.inkMuted} strokeWidth={1.4} />
        </LinearGradient>
      </Piece>
      <Piece active={active} delay={150} from={{ x: -160 }} reduced={reduced} style={styles.adLine}>
        <Text style={[styles.adTitle, { color: colors.inkText }]}>Seu veículo</Text>
        <Text style={[styles.adMeta, { color: colors.inkMuted }]}>2024 · Campinas, SP</Text>
      </Piece>
      <Piece active={active} delay={220} from={{ x: 160 }} reduced={reduced}>
        <Text style={[styles.adPrice, { color: colors.inkText }]}>R$ 89.900</Text>
      </Piece>
      <Piece active={active} delay={300} from={{ y: 80, s: 0.6 }} reduced={reduced} style={styles.adChips}>
        <View style={[styles.adChip, { backgroundColor: deal.dealTint, borderColor: deal.dealBorder }]}>
          <Text style={[styles.adChipText, { color: deal.deal }]}>Abaixo da FIPE</Text>
        </View>
        <View style={[styles.adChip, { backgroundColor: colors.ink, borderColor: colors.inkLine }]}>
          <Text style={[styles.adChipText, { color: colors.inkMuted }]}>8 fotos</Text>
        </View>
      </Piece>
      <View style={styles.plusSpot}>
        <Burst active={active} delay={760} reduced={reduced} color={colors.red} size={46} />
        <Piece active={active} delay={420} from={{ x: 110, y: -110, s: 0.4, r: 60 }} reduced={reduced} style={[styles.plus, { backgroundColor: colors.red }]}>
          <Plus size={24} color="#ffffff" strokeWidth={2.8} />
        </Piece>
      </View>
    </Piece>
  );
}

/** Página 2: um círculo se abre do centro (máscara radial) e revela a placa e o resultado da consulta. */
function RevealStage({ active, reduced, colors, width }: StageProps) {
  const size = Math.min(width - 80, 270);
  const open = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      open.set(withDelay(450, withTiming(0, { duration: 0 })));
      return;
    }
    open.set(0);
    open.set(withTiming(1, { duration: reduced ? 200 : 650, easing: motion.easeOut }));
  }, [active, reduced, open]);
  const circleStyle = useAnimatedStyle(() => {
    const value = open.get();
    if (reduced) return { opacity: value };
    return { opacity: interpolate(value, [0, 0.2], [0, 1], 'clamp'), transform: [{ scale: 0.15 + 0.85 * value }] };
  });
  return (
    <View style={styles.center}>
      <Animated.View
        style={[
          styles.circle,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.inkRaised, borderColor: colors.inkLine },
          circleStyle,
        ]}
      />
      <Burst active={active} delay={380} reduced={reduced} color={colors.red} size={size * 0.7} />
      <View style={styles.revealContent}>
        <Piece active={active} delay={240} from={{ y: 24, s: 0.85 }} reduced={reduced} style={styles.plate}>
          <View style={styles.plateBand}>
            <Text style={styles.plateBandText}>BRASIL</Text>
          </View>
          <Text style={styles.plateText}>PHC2E26</Text>
        </Piece>
        {['Versão', 'Preço FIPE', 'Ficha técnica'].map((label, i) => (
          <Piece
            key={label}
            active={active}
            delay={380 + i * 80}
            from={{ y: 14, s: 0.92 }}
            reduced={reduced}
            style={[styles.result, { backgroundColor: colors.ink, borderColor: colors.inkLine }]}>
            <Check size={14} color={colors.red} strokeWidth={3} />
            <Text style={[styles.resultText, { color: colors.inkText }]}>{label}</Text>
          </Piece>
        ))}
      </View>
    </View>
  );
}

/** Página 3: dois anúncios na lista; o coração do primeiro enche com um pulo e o aviso de salvo sobe. */
function FavoriteStage({ active, reduced, colors, width }: StageProps) {
  const cardWidth = Math.min(width - 64, 310);
  const fill = useSharedValue(0);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (!active) {
      fill.set(withDelay(450, withTiming(0, { duration: 0 })));
      return;
    }
    fill.set(0);
    pop.set(1);
    fill.set(withDelay(reduced ? 150 : 560, withTiming(1, { duration: reduced ? 150 : 120 })));
    if (!reduced) {
      pop.set(withDelay(560, withSequence(withTiming(1.3, { duration: 110, easing: motion.easeOut }), withSpring(1, { duration: 360, dampingRatio: 0.5 }))));
    }
  }, [active, reduced, fill, pop]);
  const filledStyle = useAnimatedStyle(() => ({ opacity: fill.get(), transform: [{ scale: pop.get() }] }));
  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - fill.get() }));
  const rows = [
    { title: 'Onix LTZ 1.4', meta: '2022 · Campinas, SP', price: 'R$ 74.900', saved: true },
    { title: 'Hilux SRV 2.8', meta: '2021 · Jundiaí, SP', price: 'R$ 219.000', saved: false },
  ];
  return (
    <View style={[styles.center, { gap: space.sm }]}>
      {rows.map((row, i) => (
        <Piece
          key={row.title}
          active={active}
          delay={i * 90}
          from={{ y: 36, s: 0.94 }}
          reduced={reduced}
          style={[styles.favRow, { width: cardWidth, backgroundColor: colors.inkRaised, borderColor: colors.inkLine }]}>
          <LinearGradient colors={['#2a2a2f', '#3b1a1f']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.favThumb}>
            <CarFront size={22} color={colors.inkMuted} strokeWidth={1.6} />
          </LinearGradient>
          <View style={styles.flex}>
            <Text style={[styles.favTitle, { color: colors.inkText }]} numberOfLines={1}>
              {row.title}
            </Text>
            <Text style={[styles.adMeta, { color: colors.inkMuted }]} numberOfLines={1}>
              {row.meta}
            </Text>
            <Text style={[styles.favPrice, { color: colors.inkText }]}>{row.price}</Text>
          </View>
          <View style={styles.heartSpot}>
            {row.saved ? (
              <>
                <Burst active={active} delay={600} reduced={reduced} color={colors.red} size={40} />
                <Animated.View style={[styles.heartLayer, outlineStyle]}>
                  <Heart size={22} color={colors.inkMuted} strokeWidth={2} />
                </Animated.View>
                <Animated.View style={[styles.heartLayer, filledStyle]}>
                  <Heart size={22} color={colors.red} fill={colors.red} strokeWidth={2} />
                </Animated.View>
              </>
            ) : (
              <Heart size={22} color={colors.inkMuted} strokeWidth={2} />
            )}
          </View>
        </Piece>
      ))}
      <Piece active={active} delay={820} from={{ y: 30, s: 0.9 }} reduced={reduced} style={[styles.toast, { backgroundColor: colors.inkText }]}>
        <Heart size={14} color={colors.red} fill={colors.red} strokeWidth={2} />
        <Text style={[styles.toastText, { color: colors.ink }]}>Salvo nos favoritos</Text>
      </Piece>
    </View>
  );
}

/** Página 4: o pedido da fila se monta, um radar procura e o veículo que chegou cai encaixado logo abaixo. */
function WaitlistStage({ active, reduced, colors, width }: StageProps) {
  const boxWidth = Math.min(width - 56, 320);
  return (
    <View style={[styles.center, { gap: space.md }]}>
      <Piece active={active} delay={0} from={{ y: 30, s: 0.94 }} reduced={reduced} style={[styles.request, { width: boxWidth, backgroundColor: colors.inkRaised, borderColor: colors.inkLine }]}>
        <Text style={[styles.requestLabel, { color: colors.inkMuted }]}>Seu pedido</Text>
        <Text style={[styles.adTitle, { color: colors.inkText }]}>Corolla XEi 2.0</Text>
        <View style={styles.adChips}>
          {['2020 a 2022', 'Campinas, SP'].map((label, i) => (
            <Piece key={label} active={active} delay={160 + i * 90} from={{ y: 12, s: 0.7 }} reduced={reduced} style={[styles.adChip, { backgroundColor: colors.ink, borderColor: colors.inkLine }]}>
              <Text style={[styles.adChipText, { color: colors.inkText }]}>{label}</Text>
            </Piece>
          ))}
        </View>
      </Piece>
      <View style={styles.radar}>
        {[0, 1].map((i) => (
          <RadarRing key={i} i={i} active={active && !reduced} color={colors.red} />
        ))}
        <Piece active={active} delay={320} from={{ s: 0.4 }} reduced={reduced} style={[styles.radarCore, { backgroundColor: colors.red }]}>
          <Search size={18} color="#ffffff" strokeWidth={2.6} />
        </Piece>
      </View>
      <View style={styles.matchSpot}>
        <Burst active={active} delay={1500} reduced={reduced} color={colors.red} size={56} />
        <Piece
          active={active}
          delay={reduced ? 300 : 1300}
          from={{ y: -60, s: 0.9 }}
          reduced={reduced}
          style={[styles.notice, { width: boxWidth, backgroundColor: colors.inkRaised, borderColor: colors.red }]}>
          <View style={[styles.noticeIcon, { backgroundColor: colors.red }]}>
            <Check size={16} color="#ffffff" strokeWidth={3} />
          </View>
          <View style={styles.flex}>
            <View style={styles.noticeTop}>
              <Text style={[styles.noticeTitle, { color: colors.inkText }]} numberOfLines={1}>
                Chegou um Corolla 2021
              </Text>
              <Text style={[styles.noticeTime, { color: colors.inkMuted }]}>agora</Text>
            </View>
            <Text style={[styles.adMeta, { color: colors.inkMuted }]} numberOfLines={1}>
              Campinas, SP · R$ 112.900
            </Text>
          </View>
        </Piece>
      </View>
    </View>
  );
}

/** Onda do radar: sai do centro, cresce e some, em loop; a segunda vai meio ciclo depois da primeira. */
function RadarRing({ i, active, color }: { i: number; active: boolean; color: string }) {
  const wave = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(wave);
      wave.set(0);
      return;
    }
    wave.set(0);
    wave.set(withDelay(400 + i * 800, withRepeat(withTiming(1, { duration: 1_600, easing: motion.easeOut }), -1)));
    return () => cancelAnimation(wave);
  }, [active, i, wave]);
  const style = useAnimatedStyle(() => {
    const value = wave.get();
    return { opacity: interpolate(value, [0, 0.1, 1], [0, 0.6, 0]), transform: [{ scale: 0.5 + 1.6 * value }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.radarRing, { borderColor: color }, style]} />;
}

/** Página 5: a pergunta sai, o vendedor "digita" e a resposta e a confirmação entram uma depois da outra. */
function ChatStage({ active, reduced, colors, width }: StageProps) {
  const boxWidth = Math.min(width - 56, 320);
  const typing = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      typing.set(0);
      return;
    }
    typing.set(0);
    if (reduced) return;
    typing.set(withSequence(withDelay(420, withTiming(1, { duration: 140 })), withDelay(520, withTiming(0, { duration: 120 }))));
  }, [active, reduced, typing]);
  const typingStyle = useAnimatedStyle(() => ({ opacity: typing.get(), transform: [{ scale: 0.85 + 0.15 * typing.get() }] }));
  return (
    <View style={styles.center}>
      <View style={[styles.chat, { width: boxWidth }]}>
        <Piece active={active} delay={0} from={{ y: -16 }} reduced={reduced} style={[styles.chatHeader, { borderColor: colors.inkLine }]}>
          <View style={[styles.avatar, { backgroundColor: colors.red }]}>
            <Text style={styles.avatarText}>AC</Text>
          </View>
          <View style={styles.flex}>
            <Text style={[styles.favTitle, { color: colors.inkText }]}>Auto Center</Text>
            <Text style={[styles.adMeta, { color: colors.inkMuted }]}>Onix LTZ 2022</Text>
          </View>
          <MessageCircle size={18} color={colors.inkMuted} strokeWidth={2} />
        </Piece>
        <Piece active={active} delay={120} from={{ x: 60, y: 10, s: 0.8 }} reduced={reduced} style={[styles.bubble, styles.bubbleMe, { backgroundColor: colors.red }]}>
          <Text style={[styles.bubbleText, { color: '#ffffff' }]}>Oi! O Onix ainda está à venda?</Text>
        </Piece>
        <View>
          <Animated.View style={[styles.typing, { backgroundColor: colors.inkRaised, borderColor: colors.inkLine }, typingStyle]}>
            {[0, 1, 2].map((i) => (
              <TypingDot key={i} i={i} active={active && !reduced} color={colors.inkMuted} />
            ))}
          </Animated.View>
          <Piece
            active={active}
            delay={reduced ? 200 : 1100}
            from={{ x: -60, y: 10, s: 0.8 }}
            reduced={reduced}
            style={[styles.bubble, styles.bubbleThem, { backgroundColor: colors.inkRaised, borderColor: colors.inkLine }]}>
            <Text style={[styles.bubbleText, { color: colors.inkText }]}>Está sim! Quer ver amanhã?</Text>
          </Piece>
        </View>
        <Piece active={active} delay={reduced ? 300 : 1550} from={{ x: 60, y: 10, s: 0.8 }} reduced={reduced} style={[styles.bubble, styles.bubbleMe, { backgroundColor: colors.red }]}>
          <Text style={[styles.bubbleText, { color: '#ffffff' }]}>Combinado, às 10h 👍</Text>
        </Piece>
      </View>
    </View>
  );
}

/** Um dos três pontos do "digitando": sobe e desce em loop, cada um um pouco depois do anterior. */
function TypingDot({ i, active, color }: { i: number; active: boolean; color: string }) {
  const bounce = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      cancelAnimation(bounce);
      bounce.set(0);
      return;
    }
    bounce.set(
      withDelay(
        i * 120,
        withRepeat(withSequence(withTiming(1, { duration: 240, easing: motion.easeOut }), withTiming(0, { duration: 240, easing: motion.easeInOut })), -1),
      ),
    );
    return () => cancelAnimation(bounce);
  }, [active, i, bounce]);
  const style = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * bounce.get(), transform: [{ translateY: -4 * bounce.get() }] }));
  return <Animated.View style={[styles.typingDot, { backgroundColor: color }, style]} />;
}

/** Página 6: o sino balança e os avisos caem de cima, um sobre o outro. */
function NotifyStage({ active, reduced, colors, width }: StageProps) {
  const boxWidth = Math.min(width - 56, 320);
  const swing = useSharedValue(0);
  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(swing);
      swing.set(0);
      return;
    }
    const ring = withSequence(
      withTiming(1, { duration: 80 }),
      withTiming(-0.85, { duration: 90 }),
      withTiming(0.6, { duration: 80 }),
      withTiming(-0.35, { duration: 70 }),
      withTiming(0, { duration: 60 }),
    );
    swing.set(withDelay(320, withRepeat(withSequence(ring, withTiming(0, { duration: 1_900 })), -1)));
    return () => cancelAnimation(swing);
  }, [active, reduced, swing]);
  const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${swing.get() * 16}deg` }] }));
  const items = [
    { Icon: MessageCircle, title: 'Nova mensagem', body: 'Auto Center: “Quer ver amanhã?”' },
    { Icon: TrendingDown, title: 'Queda de preço', body: 'Um favorito baixou para R$ 71.500' },
    { Icon: BadgeCheck, title: 'Anúncio no ar', body: 'Fotos aprovadas, já aparece na busca' },
  ];
  return (
    <View style={[styles.center, { gap: space.md }]}>
      <Piece active={active} delay={0} from={{ s: 0.4 }} reduced={reduced} style={[styles.bell, { backgroundColor: colors.red }]}>
        <Animated.View style={bellStyle}>
          <Bell size={28} color="#ffffff" strokeWidth={2.2} />
        </Animated.View>
      </Piece>
      <View style={{ width: boxWidth, gap: space.sm }}>
        {items.map(({ Icon, title, body }, i) => (
          <Piece
            key={title}
            active={active}
            delay={360 + i * 170}
            from={{ y: -70, s: 0.92 }}
            reduced={reduced}
            style={[styles.notice, { backgroundColor: colors.inkRaised, borderColor: colors.inkLine }]}>
            <View style={[styles.noticeIcon, { backgroundColor: colors.ink }]}>
              <Icon size={16} color={colors.red} strokeWidth={2.2} />
            </View>
            <View style={styles.flex}>
              <View style={styles.noticeTop}>
                <Text style={[styles.noticeTitle, { color: colors.inkText }]} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={[styles.noticeTime, { color: colors.inkMuted }]}>agora</Text>
              </View>
              <Text style={[styles.adMeta, { color: colors.inkMuted }]} numberOfLines={1}>
                {body}
              </Text>
            </View>
          </Piece>
        ))}
      </View>
    </View>
  );
}

/** Página 7: os tipos de veículo giram numa órbita com profundidade (atrás menores e apagados) em volta do selo. */
function OrbitStage({ active, reduced, colors, width }: StageProps) {
  const turn = useSharedValue(0);
  const rx = Math.min(width / 2 - 72, 130);
  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(turn);
      return;
    }
    // Recomeça de onde parou; a volta inteira (1) é igual ao começo, então o loop não pula.
    const from = turn.get() % 1;
    turn.set(from);
    turn.set(withRepeat(withTiming(from + 1, { duration: ORBIT_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [active, reduced, turn]);
  return (
    <View style={styles.center}>
      <Piece active={active} delay={80} from={{ y: 30, s: 0.8 }} reduced={reduced} style={styles.orbit}>
        {vehicleTypes.map((type, i) => (
          <OrbitItem key={type.key} i={i} count={vehicleTypes.length} turn={turn} rx={rx} label={type.label} Icon={type.icon} colors={colors} />
        ))}
      </Piece>
      <Burst active={active} delay={420} reduced={reduced} color={colors.red} size={72} />
      <Piece active={active} delay={200} from={{ s: 0.4 }} reduced={reduced} style={[styles.hub, { backgroundColor: colors.red }]}>
        <Handshake size={30} color="#ffffff" strokeWidth={2.2} />
      </Piece>
    </View>
  );
}

const ORBIT_RY = 58;

function OrbitItem({
  i,
  count,
  turn,
  rx,
  label,
  Icon,
  colors,
}: {
  i: number;
  count: number;
  turn: SharedValue<number>;
  rx: number;
  label: string;
  Icon: (typeof vehicleTypes)[number]['icon'];
  colors: Colors;
}) {
  const style = useAnimatedStyle(() => {
    const angle = (turn.get() + i / count) * 2 * Math.PI;
    const z = Math.cos(angle);
    const depth = (z + 1) / 2;
    return {
      opacity: 0.28 + 0.72 * depth,
      transform: [
        { perspective: 700 },
        { translateX: Math.sin(angle) * rx },
        { translateY: z * ORBIT_RY },
        { rotateY: `${-Math.sin(angle) * 35}deg` },
        { scale: 0.68 + 0.32 * depth },
      ],
    };
  });
  return (
    <Animated.View style={[styles.orbitItem, { backgroundColor: colors.inkRaised, borderColor: colors.inkLine }, style]}>
      <Icon size={16} color={colors.red} strokeWidth={2.2} />
      <Text style={[styles.orbitText, { color: colors.inkText }]} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

const DOT_STEP = 22;
const ORBIT_ITEM = { width: 136, height: 40 };

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, minHeight: 56 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wordmark: { fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.3 },
  skip: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skipText: { fontFamily: fonts.semibold, fontSize: 15 },
  viewport: { flex: 1, overflow: 'hidden' },
  track: { flex: 1, flexDirection: 'row' },
  page: { flex: 1 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  copy: { paddingHorizontal: space.xxl, paddingBottom: space.lg, gap: space.sm },
  overline: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 34, letterSpacing: -1.1 },
  footer: { paddingHorizontal: space.lg, gap: space.lg },
  dots: { flexDirection: 'row', alignSelf: 'center', height: 8, alignItems: 'center' },
  dotSlot: { width: DOT_STEP, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotActive: { position: 'absolute', left: (DOT_STEP - 18) / 2, width: 18, height: 6, borderRadius: 3 },
  center: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  // Página 1
  adCard: { borderRadius: radius.xxl, borderWidth: 1, padding: space.md, gap: space.sm },
  adPhoto: { height: 128, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  adLine: { gap: 2, paddingTop: space.xs },
  adTitle: { fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.35 },
  adMeta: { fontFamily: fonts.medium, fontSize: 13 },
  adPrice: { fontFamily: fonts.heading, fontSize: 24, letterSpacing: -0.7 },
  adChips: { flexDirection: 'row', gap: space.sm },
  adChip: { paddingHorizontal: space.md, paddingVertical: 5, borderRadius: radius.pill, borderWidth: 1 },
  adChipText: { fontFamily: fonts.semibold, fontSize: 12 },
  plusSpot: { position: 'absolute', top: -16, right: -16, width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  // Página 2
  circle: { position: 'absolute', borderWidth: 1 },
  revealContent: { alignItems: 'center', gap: space.sm },
  plate: {
    width: 176,
    height: 56,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#1b1b1d',
    backgroundColor: '#ffffff',
    overflow: 'hidden',
    alignItems: 'center',
    marginBottom: space.sm,
  },
  plateBand: { alignSelf: 'stretch', height: 13, backgroundColor: '#1f4aa8', alignItems: 'center', justifyContent: 'center' },
  plateBandText: { fontFamily: fonts.bold, fontSize: 8, letterSpacing: 1.5, color: '#ffffff' },
  plateText: { fontFamily: fonts.heading, fontSize: 25, letterSpacing: 2, color: '#1b1b1d', lineHeight: 38 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  resultText: { fontFamily: fonts.semibold, fontSize: 13 },
  // Página 3
  favRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm, paddingRight: space.md, borderRadius: radius.xl, borderWidth: 1 },
  favThumb: { width: 64, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  favTitle: { fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.3 },
  favPrice: { fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.3, marginTop: 2 },
  heartSpot: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  heartLayer: { position: 'absolute' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, paddingHorizontal: space.md, paddingVertical: 8, borderRadius: radius.pill, marginTop: space.sm },
  toastText: { fontFamily: fonts.semibold, fontSize: 13 },
  // Página 4
  request: { borderRadius: radius.xl, borderWidth: 1, padding: space.md, gap: space.xs + 2 },
  requestLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  radar: { width: 120, height: 64, alignItems: 'center', justifyContent: 'center' },
  radarRing: { position: 'absolute', width: 56, height: 56, borderRadius: 28, borderWidth: 2 },
  radarCore: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  matchSpot: { alignItems: 'center', justifyContent: 'center' },
  // Página 5
  chat: { gap: space.sm },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingBottom: space.sm, marginBottom: space.xs, borderBottomWidth: 1 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.bold, fontSize: 12, color: '#ffffff' },
  bubble: { maxWidth: '82%', paddingHorizontal: space.md, paddingVertical: 9, borderRadius: 18 },
  bubbleMe: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  bubbleThem: { alignSelf: 'flex-start', borderBottomLeftRadius: 6, borderWidth: 1 },
  bubbleText: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  typing: {
    position: 'absolute',
    left: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 38,
    paddingHorizontal: space.md,
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
  },
  typingDot: { width: 7, height: 7, borderRadius: 3.5 },
  // Página 6
  bell: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm + 2, borderRadius: radius.lg, borderWidth: 1 },
  noticeIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  noticeTop: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  noticeTitle: { flex: 1, fontFamily: fonts.heading, fontSize: 14, letterSpacing: -0.25 },
  noticeTime: { fontFamily: fonts.medium, fontSize: 11 },
  // Página 7
  orbit: { position: 'absolute', width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  orbitItem: {
    position: 'absolute',
    left: -ORBIT_ITEM.width / 2,
    top: -ORBIT_ITEM.height / 2,
    width: ORBIT_ITEM.width,
    height: ORBIT_ITEM.height,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  orbitText: { fontFamily: fonts.semibold, fontSize: 13 },
  hub: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
});
