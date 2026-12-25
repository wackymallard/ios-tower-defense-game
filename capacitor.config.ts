import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // Change this to your own id before the first upload. It can never be changed after that.
  appId: 'com.example.hivehold',
  appName: 'Hivehold',
  webDir: 'dist',
  backgroundColor: '#3a2315',
  ios: { contentInset: 'never', scrollEnabled: false },
};
export default config;
