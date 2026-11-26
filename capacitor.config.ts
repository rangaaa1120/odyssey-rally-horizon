import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.odyssey.rallyhorizon',
  appName: 'Odyssey Rally Horizon',
  webDir: 'out',
  // Keep the existing HTTPS storage origin; only the LAN client uses private-IP ws://.
  android: { allowMixedContent: true },
};

export default config;
