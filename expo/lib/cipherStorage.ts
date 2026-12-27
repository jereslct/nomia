import AsyncStorage from "@react-native-async-storage/async-storage";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const hexEnvelope = /^(?:[0-9a-f]{2})+$/;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  if (!hexEnvelope.test(hex)) throw new Error("Invalid hex envelope");
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

// React Native's TS lib omits TextEncoder/TextDecoder even though Hermes provides them.
declare const TextEncoder: new () => { encode(input: string): Uint8Array };
declare const TextDecoder: new () => { decode(input: Uint8Array): string };

// Stores AES-256-GCM key in Keychain/Keystore and ciphertext in AsyncStorage to bypass 2KB caps.
export function createCipherStorage(): KeyValueStorage {
  if (Platform.OS === "web") {
    return AsyncStorage;
  }

  const cipherKeys = new Map<string, Promise<AESEncryptionKey>>();
  const queues = new Map<string, Promise<unknown>>();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const keychain = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

  function serialized<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const run = (queues.get(key) ?? Promise.resolve()).then(operation, operation);
    queues.set(key, run.catch(() => undefined));
    return run;
  }

  function cipherKey(storageKey: string): Promise<AESEncryptionKey> {
    let pending = cipherKeys.get(storageKey);
    if (!pending) {
      pending = (async () => {
        const stored = await SecureStore.getItemAsync(`${storageKey}.key`, keychain);
        if (stored) return AESEncryptionKey.import(stored, "base64");
        const created = await AESEncryptionKey.generate();
        await SecureStore.setItemAsync(`${storageKey}.key`, await created.encoded("base64"), keychain);
        return created;
      })();
      cipherKeys.set(storageKey, pending);
      pending.catch(() => cipherKeys.delete(storageKey));
    }
    return pending;
  }

  async function seal(key: string, value: string): Promise<void> {
    const sealed = await aesEncryptAsync(encoder.encode(value), await cipherKey(key));
    await AsyncStorage.setItem(key, bytesToHex(await sealed.combined()));
  }

  return {
    getItem: (key: string) =>
      serialized(key, async () => {
        const stored = await AsyncStorage.getItem(key);
        if (!stored) return null;
        if (!hexEnvelope.test(stored)) {
          await seal(key, stored).catch(() => undefined);
          return stored;
        }
        const aesKey = await cipherKey(key).catch(() => null);
        if (!aesKey) return null;
        try {
          const sealed = AESSealedData.fromCombined(hexToBytes(stored));
          return decoder.decode(await aesDecryptAsync(sealed, aesKey));
        } catch {
          await AsyncStorage.removeItem(key);
          return null;
        }
      }),
    setItem: (key: string, value: string) => serialized(key, () => seal(key, value)),
    removeItem: (key: string) =>
      serialized(key, async () => {
        cipherKeys.delete(key);
        await AsyncStorage.removeItem(key);
        await SecureStore.deleteItemAsync(`${key}.key`, keychain);
      }),
  };
}

export const encryptedStorage = createCipherStorage();
