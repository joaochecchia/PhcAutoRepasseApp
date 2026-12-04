import * as Haptics from 'expo-haptics';
import { Car, Motorbike, Sailboat, Tractor, Truck, Van, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { useTheme } from '@/hooks/use-theme';
import { radius, space } from '@/theme';
import { vehicleTypes, type VehicleType } from './fields';

const icons: Record<VehicleType, LucideIcon> = {
  CARRO: Car,
  MOTO: Motorbike,
  CAMINHAO: Truck,
  CAMINHONETE: Van,
  BARCO: Sailboat,
  LINHA_AMARELA: Tractor,
};

/** Os seis tipos de anúncio em grade de ícones: todas as opções à vista, sem rolar nem ler uma lista. */
export function VehicleTypeGrid({ value, onChange }: { value: VehicleType; onChange: (value: VehicleType) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de veículo" style={styles.grid}>
      {vehicleTypes.map((item) => {
        const selected = value === item.value;
        const Icon = icons[item.value];
        return (
          <PressableScale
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
              styles.tile,
              {
                borderColor: selected ? colors.red : colors.border,
                backgroundColor: selected ? colors.redTint : colors.surface,
              },
            ]}>
            <Icon size={26} color={selected ? colors.red : colors.text} strokeWidth={selected ? 2.2 : 1.8} />
            <AppText variant="label" color={selected ? 'red' : 'text'} style={styles.label}>
              {item.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  // Três por linha; com fonte grande ou tela estreita, cai para duas.
  tile: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
    minHeight: 76,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  label: { textAlign: 'center' },
});
