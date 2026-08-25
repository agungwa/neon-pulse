import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'Neon Pulse',
  short_name: 'Neon Pulse',
  version: '1.0.0',
  description:
    'Monitor NeonDB billing: per-project costs, projections, history, and suspicious-activity alerts.',
  action: {
    default_popup: 'src/popup/index.html',
    default_title: 'Neon Pulse',
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  options_page: 'src/dashboard/index.html',
  permissions: ['storage', 'alarms', 'notifications'],
  host_permissions: ['https://console.neon.tech/*'],
  icons: {
    '16': 'icons/icon16.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
});
