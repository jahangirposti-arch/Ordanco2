import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

/** Closes and opens the messages with the key of the code: AES-256-GCM, by the system of the phone. The computer has its own (desktop/main/sync.js). */
export async function createSeal(key) {
  const secret = await AESEncryptionKey.import(key.replace(/-/g, '+').replace(/_/g, '/') + '=', 'base64');
  const about = label => ({ additionalData: btoa(label) });
  return {
    close: async (bytes, label) => (await aesEncryptAsync(bytes, secret, about(label))).combined(),
    open: (bytes, label) => aesDecryptAsync(AESSealedData.fromCombined(bytes), secret, about(label)),
  };
}
