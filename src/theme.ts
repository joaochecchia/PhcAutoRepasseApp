import { Easing } from 'react-native-reanimated';

/**
 * Mesma paleta do site (frontend/src/styles/base.css, visual "showroom editorial"): fundo quente, cartões brancos
 * com anel fino no lugar de borda e blocos escuros (`ink`) de alto contraste com o vermelho como acento.
 */
export const palette = {
  light: {
    bg: '#fbfaf7',
    surface: '#ffffff',
    subtle: '#f4f2ee',
    elevated: '#ffffff',
    text: '#1d1d1f',
    muted: '#6f6d68',
    border: '#e4e1d9',
    /** Contorno de 1px do anel dos cartões. */
    ring: 'rgba(28,26,20,0.08)',
    ringShadow: '0px 1px 2px rgba(28,26,20,0.05)',
    ink: '#111113',
    inkRaised: '#1b1b1e',
    inkLine: '#2a2a2f',
    inkText: '#f2f2f3',
    inkMuted: '#a3a3a9',
    red: '#cd1923',
    redPressed: '#af111b',
    redTint: '#fff2f2',
    redBorder: '#f5cfd1',
    onRed: '#ffffff',
    deal: '#28704a',
    dealTint: '#f2f8f4',
    dealBorder: '#d8ebdf',
    skeleton: '#ebe8e1',
    scrim: 'rgba(18,19,21,0.45)',
    /** Marca de etapa com pendência no formulário: âmbar, para não se confundir com o vermelho de ação. */
    pending: '#b45309',
  },
  dark: {
    bg: '#121315',
    surface: '#1c1d20',
    subtle: '#17181b',
    elevated: '#232428',
    text: '#f1f1f2',
    muted: '#a4a5ac',
    border: '#323339',
    ring: 'rgba(255,255,255,0.08)',
    ringShadow: '0px 1px 2px rgba(0,0,0,0.25)',
    ink: '#0a0a0b',
    inkRaised: '#161618',
    inkLine: '#26262b',
    inkText: '#f2f2f3',
    inkMuted: '#a3a3a9',
    red: '#ed424b',
    redPressed: '#ce2b35',
    redTint: '#342025',
    redBorder: '#5c2a31',
    onRed: '#ffffff',
    deal: '#8bd4aa',
    dealTint: '#17271e',
    dealBorder: '#294b39',
    skeleton: '#2a2b30',
    scrim: 'rgba(0,0,0,0.6)',
    pending: '#f5b544',
  },
} as const;

export type Colors = { [K in keyof typeof palette.light]: string };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

/** Cantos do visual editorial: campos 14, cartões 16, blocos 20–24, botões e abas em pílula. */
export const radius = { sm: 10, md: 14, lg: 16, xl: 20, xxl: 24, pill: 999 } as const;

/**
 * Anel dos cartões e campos, como no site: contorno de 1px quase transparente e uma sombra curta, no lugar da borda
 * cinza. Use em vez de `borderWidth` + `colors.border` em superfícies brancas.
 */
export function ring(colors: Colors) {
  return { borderWidth: 1, borderColor: colors.ring, boxShadow: colors.ringShadow } as const;
}

/** Espaçamento das letras dos títulos em Manrope (apertado, como no site). */
export const tracking = { display: -1.1, title: -0.7, heading: -0.35 } as const;

export const fonts = {
  heading: 'Manrope_800ExtraBold',
  headingBold: 'Manrope_700Bold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
} as const;

/** Curvas e durações da skill expo-animation. Nunca ease-in em UI. */
export const motion = {
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
  easeInOut: Easing.bezier(0.77, 0, 0.175, 1),
  press: 120,
  small: 180,
  settle: { duration: 400, dampingRatio: 1 },
  pop: { duration: 350, dampingRatio: 0.55 },
} as const;

/** Alvo mínimo de toque (pt). */
export const touch = 44;
