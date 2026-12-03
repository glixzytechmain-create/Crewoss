import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.crewos.app',
  appName: 'CrewOS',
  webDir: 'dist',
  server: {
    url: 'https://gen-lang-client-0110886228.web.app',
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
