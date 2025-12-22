import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: '',
  projectId: '3f6b0f2c9c3a431fa0c1a5c2edc6d9ab',
  chains: [sepolia],
  ssr: false,
});
