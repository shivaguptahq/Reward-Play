import { lazy, Suspense } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { RewardProvider, useRewards } from './context/RewardContext.jsx';
import { FEATURE_FLAGS } from './config/featureFlags.js';
import { RP_PAGE_TRANSITION } from './styles/motion.js';
import BottomNav from './components/layout/BottomNav.jsx';
import Home from './pages/Home.jsx';
import Games from './pages/Games.jsx';
import GameScreen from './pages/GameScreen.jsx';
import Streak from './pages/Streak.jsx';
import Tasks from './pages/Tasks.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import Wallet from './pages/Wallet.jsx';
import Withdraw from './pages/Withdraw.jsx';
import Profile from './pages/Profile.jsx';
import History from './pages/History.jsx';
import Spin from './pages/Spin.jsx';
import WithdrawUpi from './pages/WithdrawUpi.jsx';
import WithdrawPlayStore from './pages/WithdrawPlayStore.jsx';
import WithdrawPayPal from './pages/WithdrawPayPal.jsx';
import SendDiamonds from './pages/SendDiamonds.jsx';
import ReceiveDiamonds from './pages/ReceiveDiamonds.jsx';
import Referral from './pages/Referral.jsx';
import Notifications from './pages/Notifications.jsx';

const AdminDashboard = lazy(() => import('./admin/AdminDashboard.jsx'));

function BrowserDemoBadge() {
  const { isBrowserDemo } = useRewards();
  const loc = useLocation();
  if (!isBrowserDemo || loc.pathname.startsWith('/game/') || loc.pathname.startsWith('/streak')) {
    return null;
  }
  return (
    <div className="browser-demo-bar" role="status" aria-label="Browser Demo Mode">
      <span className="browser-demo-pill">Browser Demo • LocalStorage</span>
    </div>
  );
}

function AppShell() {
  const loc = useLocation();
  const { state } = useRewards();
  const animationsEnabled = state.settings?.animations !== false;
  const isFullscreenGame = loc.pathname.startsWith('/game/');
  const isNoNavPage =
    isFullscreenGame ||
    loc.pathname.startsWith('/streak') ||
    loc.pathname.startsWith('/notifications');

  return (
    <MotionConfig reducedMotion={animationsEnabled ? 'user' : 'always'}>
      <div className={`app-shell ${isFullscreenGame ? 'app-shell--fullscreen' : ''}`.trim()}>
        <BrowserDemoBadge />
        <main className={`main-content ${isNoNavPage ? 'main-content--fullscreen' : ''}`.trim()}>
          <motion.div
            key={loc.pathname}
            initial={RP_PAGE_TRANSITION.initial}
            animate={RP_PAGE_TRANSITION.animate}
            transition={RP_PAGE_TRANSITION.transition}
          >
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/games" element={<Games />} />
              <Route path="/game/:gameId" element={<GameScreen />} />
              <Route path="/streak" element={<Streak />} />
              <Route path="/task" element={<Tasks />} />
              <Route path="/tasks" element={<Tasks />} />
              <Route
                path="/leaderboard"
                element={
                  FEATURE_FLAGS.showLeaderboard ? (
                    <Leaderboard />
                  ) : (
                    <Navigate to="/" replace />
                  )
                }
              />
              <Route path="/wallet" element={<Wallet />} />
              <Route path="/wallet/send" element={<SendDiamonds />} />
              <Route path="/wallet/receive" element={<ReceiveDiamonds />} />
              <Route path="/referral" element={<Referral />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/withdraw" element={<Withdraw />} />
              <Route path="/withdraw/upi" element={<WithdrawUpi />} />
              <Route path="/withdraw/playstore" element={<WithdrawPlayStore />} />
              <Route path="/withdraw/paypal" element={<WithdrawPayPal />} />
              <Route path="/history" element={<History />} />
              <Route path="/spin" element={<Spin />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Navigate to="/profile" replace />} />
              <Route
                path="/admin"
                element={
                  <Suspense fallback={<div className="card">Loading Admin...</div>}>
                    <AdminDashboard />
                  </Suspense>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </motion.div>
        </main>
        <BottomNav />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <RewardProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </RewardProvider>
  );
}
