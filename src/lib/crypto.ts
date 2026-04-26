import CryptoJS from 'crypto-js';

const SALT = 'vault_password_manager_salt_012';

export const encryptData = (text: string, key: string): string => {
  return CryptoJS.AES.encrypt(text, key + SALT).toString();
};

export const decryptData = (cipherText: string, key: string): string | null => {
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, key + SALT);
    const decryptedText = bytes.toString(CryptoJS.enc.Utf8);
    return decryptedText || null;
  } catch (error) {
    return null;
  }
};
