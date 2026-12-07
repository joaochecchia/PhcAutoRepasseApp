import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Camera, CameraOff, Hand, MapPin, MapPinOff, ShieldCheck } from 'lucide-react-native';
import { Alert, Linking, Platform } from 'react-native';

import { showPermissionSheet, type PermissionSheetOptions } from '@/components/permission-sheet';

type Status = { granted: boolean; canAskAgain: boolean };

type Explanation = {
  get: () => Promise<Status>;
  request: () => Promise<Status>;
  /** Antes do pedido do sistema, na interface do app. Só "Continuar": a Apple recusa pré-permissão com saída. */
  intro: Omit<PermissionSheetOptions, 'primary' | 'secondary' | 'note'>;
  /** Quando o sistema não pergunta mais: só os ajustes do aparelho liberam. */
  blocked: Pick<PermissionSheetOptions, 'icon' | 'title' | 'message'>;
};

const device = Platform.OS === 'ios' ? (Platform.isPad ? 'o iPad' : 'o iPhone') : 'o Android';

/** O sistema não pergunta mais: avisa e oferece os ajustes do aparelho, o único lugar que ainda libera. */
async function showBlocked(blocked: Explanation['blocked']) {
  const choice = await showPermissionSheet({ ...blocked, primary: 'Abrir ajustes', secondary: 'Agora não' });
  if (choice === 'primary') Linking.openSettings();
  // Sem a folha, o alerta do sistema ainda avisa e leva aos ajustes.
  if (choice === 'unshown') {
    Alert.alert(blocked.title, blocked.message, [
      { text: 'Agora não', style: 'cancel' },
      { text: 'Abrir ajustes', onPress: () => Linking.openSettings() },
    ]);
  }
}

/**
 * O pedido de permissão do sistema não aceita tema nem texto do app. Por isso a explicação vem antes, numa folha
 * do PHC Auto, e leva direto ao pedido do sistema, onde a pessoa permite ou não. Devolve true quando o recurso pode
 * ser usado agora.
 *
 * Todo toque mostra alguma coisa: enquanto o sistema ainda pergunta, a explicação e o pedido aparecem de novo; quando
 * ele não pergunta mais, a folha que leva aos ajustes. Isso vale também logo depois de "Não permitir", porque o iPhone
 * nunca repete o pedido e o Android, depois de duas recusas, devolve "negado" sem mostrar nada.
 */
async function askWithExplanation(options: Explanation): Promise<boolean> {
  const current = await options.get();
  if (current.granted) return true;
  if (!current.canAskAgain) {
    await showBlocked(options.blocked);
    return false;
  }
  const choice = await showPermissionSheet({
    ...options.intro,
    primary: 'Continuar',
    note: `Em seguida, ${device} pergunta se você permite.`,
  });
  // A explicação é opcional: se a folha não apareceu, segue direto para o pedido do sistema. Fechada pelo voltar do
  // Android, não pede nada agora; o próximo toque mostra a explicação outra vez.
  if (choice === 'secondary') return false;
  const answer = await options.request();
  if (answer.granted) return true;
  if (!answer.canAskAgain) await showBlocked(options.blocked);
  return false;
}

/** Câmera para fotografar. `purpose` completa a frase: "Para fotografar o veículo direto pelo app." */
export function ensureCameraPermission(purpose: string) {
  return askWithExplanation({
    get: ImagePicker.getCameraPermissionsAsync,
    request: ImagePicker.requestCameraPermissionsAsync,
    intro: {
      icon: Camera,
      title: 'Usar a câmera',
      message: `Para ${purpose} direto pelo app.`,
      points: [
        { icon: Hand, text: 'A câmera só abre quando você toca em "Tirar foto".' },
        { icon: ShieldCheck, text: 'Nenhuma foto é enviada antes de você confirmar.' },
      ],
    },
    blocked: {
      icon: CameraOff,
      title: 'Câmera desligada',
      message: `A câmera está desligada para o PHC Auto nos ajustes d${device}. Ative lá para ${purpose}.`,
    },
  });
}

/** Localização aproximada para "Perto de mim". */
export function ensureLocationPermission() {
  return askWithExplanation({
    get: Location.getForegroundPermissionsAsync,
    request: Location.requestForegroundPermissionsAsync,
    intro: {
      icon: MapPin,
      title: 'Usar sua localização',
      message: 'Para mostrar veículos e lojas perto de você.',
      points: [
        { icon: ShieldCheck, text: 'O PHC Auto usa só a região aproximada.' },
        { icon: Hand, text: 'Só quando você toca em "Perto de mim".' },
      ],
    },
    blocked: {
      icon: MapPinOff,
      title: 'Localização desligada',
      message: `A localização está desligada para o PHC Auto nos ajustes d${device}. Ative lá para buscar perto de você.`,
    },
  });
}
