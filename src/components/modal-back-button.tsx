import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { touch } from '@/theme';

/**
 * Seta de sair no canto superior esquerdo das telas abertas como modal no iOS, onde o sistema não põe o voltar.
 * Faz o mesmo que arrastar a folha para baixo.
 */
export function ModalBackButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Voltar"
      accessibilityHint="Fecha esta tela"
      hitSlop={8}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <ChevronLeft size={28} color={colors.red} strokeWidth={2.4} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: touch, height: touch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.4 },
});
