import { Text, type TextProps } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { fonts, tracking, type Colors } from '@/theme';

const variants = {
  display: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 33, letterSpacing: tracking.display },
  title: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 26, letterSpacing: tracking.title },
  heading: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: tracking.heading },
  price: { fontFamily: fonts.heading, fontSize: 18, lineHeight: 22, letterSpacing: tracking.heading },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
  caption: { fontFamily: fonts.body, fontSize: 13, lineHeight: 17 },
  /** Sobretítulo: 11px, maiúsculas espaçadas. Use com `color="muted"` (ou `inkMuted` em bloco escuro). */
  overline: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: 'uppercase' },
} as const;

export type TextVariant = keyof typeof variants;

type Props = TextProps & { variant?: TextVariant; color?: keyof Colors };

export function AppText({ variant = 'body', color = 'text', style, ...rest }: Props) {
  const { colors } = useTheme();
  return <Text {...rest} style={[variants[variant], { color: colors[color] }, style]} />;
}
