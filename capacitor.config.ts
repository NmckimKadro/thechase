import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Change before any store release; this is fine for installing on your own phones.
  appId: 'com.nmckimkadro.thechase',
  appName: 'The Chase',
  webDir: 'dist',
  backgroundColor: '#141619',
  ios: {
    contentInset: 'never',
  },
  android: {
    backgroundColor: '#141619',
  },
};

export default config;
