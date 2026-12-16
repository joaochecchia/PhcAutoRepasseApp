import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { ChevronRight, MessagesSquare, Search, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchHome, fetchHomeBanners, fetchPlatformNumbers, searchAds, type HomeBanner } from '@/api/ads';
import { useChatUnread } from '@/api/chat-socket';
import { apiOrigin, mediaUrl } from '@/api/client';
import type { SearchAd } from '@/api/contracts';
import { AppText } from '@/components/app-text';
import { Chip } from '@/components/chip';
import { HeroCarousel } from '@/components/hero-carousel';
import { PlateBadge } from '@/components/plate-field';
import { PressableScale } from '@/components/pressable-scale';
import { Shimmer } from '@/components/shimmer';
import { SectionHeader } from '@/components/section-header';
import { ShowcaseTabs } from '@/components/showcase-tabs';
import { Skeleton } from '@/components/skeleton';
import { StateView } from '@/components/state-view';
import { VehicleCard, VehicleCardSkeleton } from '@/components/vehicle-card';
import { useTabBarInset } from '@/components/tab-bar';
import { fallbackBanners, type Banner } from '@/data/banners';
import { priceRanges, showcaseTabs, SOLD_TAB, vehicleTypes } from '@/data/catalog';
import { useIntroProgress } from '@/hooks/use-intro';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useTheme } from '@/hooks/use-theme';
import { formatCount } from '@/utils/format';
import { openSearch } from '@/utils/navigation';
import { leadsToPlans } from '@/utils/site-link';
import { radius, ring, space } from '@/theme';

export function Home() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarInset = useTabBarInset();
  const intro = useIntroProgress();
  const [showcase, setShowcase] = useState('');

  const pull = usePullRefresh();
  const home = useQuery({ queryKey: ['home'], queryFn: ({ signal }) => fetchHome(signal) });
  const numbers = useQuery({ queryKey: ['numbers'], queryFn: ({ signal }) => fetchPlatformNumbers(signal) });
  const unread = useChatUnread();
  // Banners cadastrados no painel; sem eles (ou com falha), os locais seguram o espaço.
  const banners = useQuery({ queryKey: ['home-banners'], queryFn: ({ signal }) => fetchHomeBanners(signal) });
  const serverBanners = (banners.data ?? [])
    .filter((banner) => banner.exibirEm !== 'COMPUTADOR' && !leadsToPlans(banner.link))
    .map(toBanner);
  const heroItems = serverBanners.length ? serverBanners : fallbackBanners;
  const condition = showcase && showcase !== SOLD_TAB ? showcase : null;
  const byCondition = useQuery({
    queryKey: ['showcase', condition],
    queryFn: ({ signal }) => searchAds({ condicao: condition!, ordenacao: 'MAIS_RECENTES' }, 0, 20, signal),
    enabled: Boolean(condition),
  });
  const latest = useQuery({
    queryKey: ['latest'],
    queryFn: ({ signal }) => searchAds({ ordenacao: 'MAIS_RECENTES' }, 0, 6, signal),
  });

  const showcaseItems: SearchAd[] | undefined = condition
    ? byCondition.data?.carros
    : showcase === SOLD_TAB
      ? home.data?.vendidos ?? []
      : home.data?.carros;
  const showcaseLoading = condition ? byCondition.isPending : home.isPending;
  const showcaseError = condition ? byCondition.error : home.error;
  const showcaseTotal = condition ? byCondition.data?.total : showcase === SOLD_TAB ? showcaseItems?.length : numbers.data?.anunciados;

  function refresh() {
    void pull.run(() =>
      Promise.all([home.refetch(), numbers.refetch(), latest.refetch(), condition ? byCondition.refetch() : null]),
    );
  }

  // A tela sobe e aparece enquanto a abertura sai (splash-overlay.tsx).
  const enter = useAnimatedStyle(() => ({
    opacity: intro.get(),
    transform: [{ translateY: interpolate(intro.get(), [0, 1], [28, 0]) }],
  }));

  const offline = home.isError && !home.data;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <Animated.View style={[styles.root, enter]}>
        <View style={[styles.header, { paddingTop: insets.top + space.sm, backgroundColor: colors.bg }]}>
          <View style={styles.searchRow}>
            <PressableScale
              scaleTo={0.985}
              onPress={() => openSearch({ focus: '1' })}
              accessibilityRole="search"
              accessibilityLabel="Buscar veículos por marca ou modelo"
              style={[styles.search, { backgroundColor: colors.surface }, ring(colors)]}>
              <Search size={20} color={colors.text} />
              <AppText color="muted" numberOfLines={1} style={styles.flex}>
                Busque por marca ou modelo
              </AppText>
            </PressableScale>
            <PressableScale
              onPress={() => router.push('/mensagens' as Href)}
              accessibilityRole="button"
              accessibilityLabel={unread ? `Mensagens, ${unread} não lidas` : 'Mensagens'}
              style={[styles.roundButton, { backgroundColor: colors.surface }, ring(colors)]}>
              <MessagesSquare size={22} color={colors.text} />
              {unread ? (
                <View style={[styles.unread, { backgroundColor: colors.red, borderColor: colors.bg }]}>
                  <AppText variant="label" color="onRed" style={styles.unreadText}>
                    {unread > 99 ? '99+' : unread}
                  </AppText>
                </View>
              ) : null}
            </PressableScale>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: tabBarInset }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={refresh} tintColor={colors.red} colors={[colors.red]} />}>
          <HeroCarousel items={heroItems} />

          <Numbers loading={numbers.isPending} anunciados={numbers.data?.anunciados} vendidos={numbers.data?.vendidos} />

          <PressableScale
            scaleTo={0.985}
            onPress={() => router.push('/consulta-placa' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Consulta por placa: veja versão, preço FIPE e ficha técnica"
            style={[styles.plateCard, { backgroundColor: colors.surface }, ring(colors)]}>
            <PlateBadge />
            <View style={styles.flex}>
              <AppText variant="heading">Consulta por placa</AppText>
              <AppText variant="caption" color="muted">
                Versão, preço FIPE e ficha técnica pela placa
              </AppText>
            </View>
            <ChevronRight size={20} color={colors.muted} />
            {/* Reflexo metálico de tempos em tempos, como o da placa e do código de verificação. */}
            <Shimmer tone={scheme === 'dark' ? 'dark' : 'light'} pause={3200} delay={900} />
          </PressableScale>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {vehicleTypes.map(({ key, label, icon: Icon }) => (
              <Chip
                key={key}
                label={label}
                icon={<Icon size={17} color={colors.text} strokeWidth={1.9} />}
                onPress={() => openSearch({ tipoVeiculo: key })}
              />
            ))}
          </ScrollView>

          {offline ? (
            <StateView
              icon={WifiOff}
              title="Não conseguimos carregar os veículos"
              message={__DEV__ ? `${home.error.message}\nServidor: ${apiOrigin}` : home.error.message}
              actionLabel="Tentar de novo"
              onAction={refresh}
            />
          ) : (
            <>
              <View style={styles.section}>
                <ShowcaseTabs tabs={showcaseTabs} selected={showcase} onSelect={setShowcase} />
                <SectionHeader
                  title={showcase === SOLD_TAB ? 'Vendidos pelo PHC' : 'Recomendados'}
                  count={showcaseTotal}
                  actionLabel={showcase === SOLD_TAB ? undefined : 'Ver todos'}
                  onAction={() => openSearch(condition ? { condicao: condition } : {})}
                />
                <Showcase items={showcaseItems} loading={showcaseLoading} error={showcaseError} onRetry={refresh} sold={showcase === SOLD_TAB} />
              </View>

              <View style={styles.section}>
                <SectionHeader title="Pesquise por preço" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {priceRanges.map((range) => (
                    <PressableScale
                      key={range.key}
                      onPress={() => openSearch({ precoMinimo: range.min?.toString(), precoMaximo: range.max?.toString() })}
                      accessibilityRole="button"
                      accessibilityLabel={`Veículos ${range.label.toLocaleLowerCase('pt-BR')}`}
                      style={[styles.pricePill, { backgroundColor: colors.red }]}>
                      <AppText variant="bodyStrong" color="onRed">
                        {range.label}
                      </AppText>
                    </PressableScale>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.section}>
                <SectionHeader title="Acabaram de chegar" actionLabel="Ver todos" onAction={() => openSearch({ ordenacao: 'MAIS_RECENTES' })} />
                <View style={styles.tiles}>
                  {latest.isPending
                    ? [0, 1].map((i) => <VehicleCardSkeleton key={i} />)
                    : latest.data?.carros.map((ad) => <VehicleCard key={ad.anuncioId} ad={ad} />)}
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

function Numbers({ loading, anunciados, vendidos }: { loading: boolean; anunciados?: number; vendidos?: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.numbers, ring(colors), { backgroundColor: colors.ink }]}>
      <Stat loading={loading} value={anunciados} label="veículos à venda agora" />
      <View style={[styles.divider, { backgroundColor: colors.inkLine }]} />
      <Stat loading={loading} value={vendidos} label="vendidos pelo PHC" />
    </View>
  );
}

function Stat({ loading, value, label }: { loading: boolean; value?: number; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stat} accessible accessibilityLabel={value == null ? label : `${value} ${label}`}>
      {loading ? (
        <Skeleton width={48} height={26} style={{ backgroundColor: colors.inkLine }} />
      ) : (
        <AppText variant="display" color="inkText">
          {value == null ? '—' : formatCount(value)}
        </AppText>
      )}
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

/** Recomendados em colunas de dois cards, roláveis na horizontal (como pedido nas referências). */
function Showcase({
  items,
  loading,
  error,
  onRetry,
  sold,
}: {
  items?: SearchAd[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  sold: boolean;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(width * 0.84, 380);
  if (loading) {
    return (
      <View style={styles.columnsLoading}>
        <VehicleCardSkeleton layout="row" width={cardWidth} />
        <VehicleCardSkeleton layout="row" width={cardWidth} />
      </View>
    );
  }
  if (error && !items) {
    return <StateView compact icon={WifiOff} title="Não foi possível carregar" message={error.message} actionLabel="Tentar de novo" onAction={onRetry} />;
  }
  if (!items?.length) {
    return (
      <StateView
        compact
        icon={Search}
        title={sold ? 'Nenhuma venda recente' : 'Nenhum veículo nesta vitrine'}
        message={sold ? 'Os vendidos dos últimos 14 dias aparecem aqui.' : 'Veja as outras abas ou faça uma busca.'}
      />
    );
  }
  const columns: SearchAd[][] = [];
  for (let i = 0; i < items.length; i += 2) columns.push(items.slice(i, i + 2));
  return (
    <FlatList
      data={columns}
      horizontal
      keyExtractor={(column) => column[0].anuncioId}
      showsHorizontalScrollIndicator={false}
      snapToInterval={cardWidth + space.md}
      decelerationRate="fast"
      contentContainerStyle={styles.columns}
      renderItem={({ item }) => (
        <View style={styles.column}>
          {item.map((ad) => (
            <VehicleCard key={ad.anuncioId} ad={ad} layout="row" width={cardWidth} />
          ))}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  plateCard: {
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: space.lg,
    padding: space.md,
    borderRadius: radius.lg,
  },
  unread: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadText: { fontSize: 10, lineHeight: 12 },
  root: { flex: 1 },
  flex: { flex: 1 },
  header: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.md },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
  },
  roundButton: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingTop: space.xs, paddingBottom: space.xxxl, gap: space.xxl },
  numbers: {
    marginHorizontal: space.lg,
    borderRadius: radius.xl,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xl,
  },
  stat: { flex: 1, paddingHorizontal: space.lg, gap: 2 },
  divider: { width: 1, alignSelf: 'stretch' },
  chips: { paddingHorizontal: space.lg, gap: space.sm },
  section: { gap: space.lg },
  columns: { paddingHorizontal: space.lg, gap: space.md },
  columnsLoading: { paddingHorizontal: space.lg, gap: space.md },
  column: { gap: space.md },
  pricePill: { paddingHorizontal: space.xl, minHeight: 48, justifyContent: 'center', borderRadius: radius.pill },
  tiles: { paddingHorizontal: space.lg, gap: space.lg },
});

function toBanner(banner: HomeBanner): Banner {
  const mobile = Boolean(banner.imagemCelularUrl);
  const x = mobile ? banner.focoXCelular : banner.focoX;
  const y = mobile ? banner.focoYCelular : banner.focoY;
  return {
    id: banner.id,
    image: { uri: mediaUrl(banner.imagemCelularUrl ?? banner.imagemUrl)! },
    showText: banner.exibirTexto,
    title: banner.titulo ?? undefined,
    subtitle: banner.subtitulo ?? undefined,
    cta: banner.textoBotao ?? (banner.link ? 'Saiba mais' : undefined),
    link: banner.link,
    fit: banner.ajuste === 'INTEIRA' ? 'contain' : 'cover',
    focus: { left: `${x}%`, top: `${y}%` },
    duration: Math.min(20, Math.max(3, banner.duracaoSegundos || 5)),
    accessibilityLabel: banner.textoAlternativo || banner.titulo || 'Banner',
  };
}
