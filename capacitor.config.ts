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
  plugins: {
    // Full screen for racing: no status or navigation bar, and the page lays
    // out edge to edge with the safe areas as CSS variables (see style.css).
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      hidden: true,
      style: 'DARK',
    },
  },
};

export default config;
