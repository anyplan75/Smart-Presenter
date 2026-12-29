import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.anyplan75.smartpresenter.control',
  appName: '프리젠터 조종',
  webDir: 'client/dist',
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#070707',
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
  },
};

export default config;
