import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/auth/ProtectedRoute';
import MainLayout from './layouts/MainLayout';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import IndexDetails from './pages/IndexDetails';
import Learning from './pages/Learning';
import Markets from './pages/Markets';
import Options from './pages/Options';
import Orders from './pages/Orders';
import Portfolio from './pages/Portfolio';
import Profile from './pages/Profile';
import RollingSimulation from './pages/RollingSimulation';
import Settings from './pages/Settings';
import Simulation from './pages/Simulation';
import StockDetails from './pages/StockDetails';
import Trade from './pages/Trade';
import Watchlist from './pages/Watchlist';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage initialMode="login" />} />
        <Route path="/register" element={<AuthPage initialMode="register" />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/markets" element={<Markets />} />
            <Route path="/indices/:indexId" element={<IndexDetails />} />
            <Route path="/stocks/:symbol" element={<StockDetails />} />
            <Route path="/trade" element={<Trade />} />
            <Route path="/options" element={<Options />} />
            <Route path="/simulation" element={<Simulation />} />
            <Route path="/rolling" element={<RollingSimulation />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/watchlist" element={<Watchlist />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/learning" element={<Learning />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
