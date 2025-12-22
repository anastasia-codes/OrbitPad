import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="brand">
          <div className="logo-mark">OP</div>
          <div>
            <p className="eyebrow">OrbitPad</p>
            <h1 className="brand-title">Confidential Launchpad</h1>
            <p className="muted">Encrypted ETH raises with OrbitCoin rewards</p>
          </div>
        </div>
        <div className="header-actions">
          <span className="pill">1 ETH → 100,000 ORBIT</span>
          <ConnectButton />
        </div>
      </div>
    </header>
  );
}
