import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: '레포 3줄 요약',
    description: 'GitHub 트렌딩·피드에서 레포를 문제·해결·대상 세 줄로 요약해요.',
    permissions: ['storage'],
    host_permissions: ['https://api.github.com/*', 'https://generativelanguage.googleapis.com/*'],
  },
});
