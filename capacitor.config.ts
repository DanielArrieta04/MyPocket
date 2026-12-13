import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.mypocket.app',
  appName: 'MyPocket',
  webDir: 'www',
  plugins: {
    CapacitorSQLite: {
      // The existing ledger uses no-encryption. No Android Keystore passphrase is required.
      androidIsEncryption: false,
    },
  },
};

export default config;
