import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { useTheme } from '@/hooks/use-theme';
import { radius, space, touch } from '@/theme';

export type SegmentOption = { value: string; label: string };

/**
 * Poucas opções excludentes lado a lado, como o controle segmentado do iOS: a escolhida fica destacada dentro do
 * trilho. Com fonte grande, o rótulo quebra linha em vez de cortar.
 */
export function SegmentedControl({
  label,
  value,
  options,
  onChange,
}: {
  /** Nome do grupo para o leitor de tela ("Condição"). */
  label: string;
  value: string | undefined;
  options: SegmentOption[];
  onChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.track, { backgroundColor: colors.subtle, borderColor: colors.border }]}>
      {options.map((item) => {
        const selected = value === item.value;
        return (
          <Pressable
            key={item.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={item.label}
            onPress={() => {
              if (selected) return;
              Haptics.selectionAsync();
              onChange(item.value);
            }}
            style={[
              styles.segment,
              selected && {
                backgroundColor: colors.surface,
                borderColor: colors.red,
              },
            ]}>
            <AppText variant="label" color={selected ? 'red' : 'muted'} style={styles.text}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    minHeight: touch - 6,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.md - 3,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { textAlign: 'center' },
});
