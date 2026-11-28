import { Image } from 'expo-image';

import { useTheme } from '@/hooks/use-theme';

const dark = require('@/assets/images/logo-dark.png');
const light = require('@/assets/images/logo-light.png');

/** Raio dos cantos da marca, proporcional ao lado (o mesmo recorte de logo-light.png e logo-dark.png). */
export const BRAND_CORNER = 0.225;

/**
 * Marca PHC Auto (ícone de 27/11/2026): branca no tema claro e preta no escuro, como as duas artes de
 * assets/images/brand. É quadrada; recebe só o lado. `variant` força uma versão.
 */
export function BrandLogo({ size, variant }: { size: number; variant?: 'dark' | 'light' }) {
  const { scheme } = useTheme();
  const version = variant ?? scheme;
  return (
    <Image
      source={version === 'dark' ? dark : light}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityRole="image"
      accessibilityLabel="PHC Auto"
      accessibilityIgnoresInvertColors
    />
  );
}
