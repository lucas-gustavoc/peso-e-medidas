import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ComparePage } from './pages/ComparePage';
import { EvolutionPage } from './pages/EvolutionPage';
import { HistoryPage } from './pages/HistoryPage';
import { SettingsPage } from './pages/SettingsPage';
import type { Repositories } from './repositories/interfaces';
import { AppProvider } from './state/AppContext';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<EvolutionPage />} />
        <Route path="comparar" element={<ComparePage />} />
        <Route path="historico" element={<HistoryPage />} />
        <Route path="ajustes" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App({ repositories }: { repositories?: Repositories }) {
  return (
    <AppProvider repositories={repositories}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProvider>
  );
}
