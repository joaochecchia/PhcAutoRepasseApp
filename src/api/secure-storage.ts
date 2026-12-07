import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Tokens da sessão: Keychain (iOS) e Keystore (Android), só neste aparelho e disponíveis depois do primeiro
 * desbloqueio (o app pode renovar a sessão em segundo plano). Nunca em AsyncStorage, log ou URL.
 *
 * Na web (só usada para conferir telas em desenvolvimento) não há armazenamento seguro: fica só na memória.
 */
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
const memory = new Map<string, string>();
const web = Platform.OS === 'web';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** O Keystore ou o Keychain ainda não respondeu (logo após atualizar o app ou ligar o aparelho, por exemplo). */
export class StorageUnavailableError extends Error {}

export const secureStorage = {
  /**
   * Leitura que separa "não existe" (null) de "não deu para ler agora" (StorageUnavailableError). Tenta 3 vezes:
   * a primeira leitura depois de atualizar o app ou reiniciar o aparelho às vezes falha e a seguinte funciona.
   * Quem decide apagar a sessão precisa desta leitura: tratar a falha como vazio apagava a sessão boa.
   */
  async read(key: string): Promise<string | null> {
    if (web) return memory.get(key) ?? null;
    let last: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await SecureStore.getItemAsync(key, options);
      } catch (error) {
        last = error;
        await wait(300 * (attempt + 1));
      }
    }
    throw new StorageUnavailableError(last instanceof Error ? last.message : 'armazenamento seguro indisponível');
  },
  /** Leitura tolerante: falha vira null. Só para o que não apaga nada quando falta. */
  async get(key: string) {
    try {
      return await secureStorage.read(key);
    } catch {
      return null;
    }
  },
  async set(key: string, value: string) {
    if (web) {
      memory.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, options);
  },
  async remove(key: string) {
    if (web) {
      memory.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key, options).catch(() => undefined);
  },
};
