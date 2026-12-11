import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { RewardProvider, useRewards } from './context/RewardContext.jsx';
import { MiningProvider } from './context/MiningContext.jsx';
import BottomNav from './components/layout/BottomNav.jsx';
import Home from './pages/Home.jsx';
import Mining from './pages/Mining.jsx';
import Tasks from './pages/Tasks.jsx';
import Wallet from './pages/Wallet.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import History from './pages/History.jsx';
import Spin from './pages/Spin.jsx';
import MiningUpgrade from './pages/MiningUpgrade.jsx';
import WithdrawUpi from './pages/WithdrawUpi.jsx';
import WithdrawPlayStore from './pages/WithdrawPlayStore.jsx';
import WithdrawPayPal from './pages/WithdrawPayPal.jsx';
import SendDiamonds from './pages/SendDiamonds.jsx';
import ReceiveDiamonds from './pages/ReceiveDiamonds.jsx';
import Referral from './pages/Referral.jsx';

const AdminDashboard = lazy(() => import('./admin/AdminDashboard.jsx'));

export function BrowserDemoBadge() {
  const { isBrowserDemo } = useRewards();
  if (!isBrowserDemo) return null;
  return (
    <div className="browser-demo-bar" role="status" aria-label="Browser Demo Mode">
      <span className="browser-demo-pill">Browser Demo • LocalStorage</span>
    </div>
  );
}

export default function App() {
  return (
    <RewardProvider>
      <MiningProvider>
        <BrowserRouter>
          <div className="app-shell">
            <BrowserDemoBadge />
            <main className="main-content">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/task" element={<Tasks />} />
                <Route path="/tasks" element={<Tasks />} />
                <Route path="/wallet" element={<Wallet />} />
                <Route path="/wallet/send" element={<SendDiamonds />} />
                <Route path="/wallet/receive" element={<ReceiveDiamonds />} />
                <Route path="/referral" element={<Referral />} />
                <Route path="/withdraw/upi" element={<WithdrawUpi />} />
                <Route path="/withdraw/playstore" element={<WithdrawPlayStore />} />
                <Route path="/withdraw/paypal" element={<WithdrawPayPal />} />
                <Route path="/history" element={<History />} />
                <Route path="/spin" element={<Spin />} />
                <Route path="/mining-upgrade" element={<MiningUpgrade />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/settings" element={<Settings />} />
                <Route
                  path="/admin"
                  element={
                    <Suspense fallback={<div className="card">Loading Admin...</div>}>
                      <AdminDashboard />
                    </Suspense>
                  }
                />
              </Routes>
            </main>
            <BottomNav />
          </div>
        </BrowserRouter>
      </MiningProvider>
    </RewardProvider>
  );
}
