import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import RedirecionarCapa from '@/components/RedirecionarCapa';
import ErrorBoundary from '@/components/ErrorBoundary';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Home from '@/pages/Home';
import NovoDocumento from '@/pages/NovoDocumento';
import AssinarDocumento from '@/pages/AssinarDocumento';
import LogAssinaturas from '@/pages/LogAssinaturas';
import Cadastros from '@/pages/Cadastros';
import AssinarDiretoria from '@/pages/AssinarDiretoria';
import Capa from '@/pages/Capa';
import AcessoLink from '@/pages/AcessoLink';
import EnvelopesAssinados from '@/pages/EnvelopesAssinados';
import Relatorios from '@/pages/Relatorios';
import CapturaMobile from '@/pages/CapturaMobile';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
        <p className="text-sm text-muted-foreground">Carregando…</p>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <ErrorBoundary key={location.pathname}>
    <Routes>
      <Route path="/capa" element={<Capa />} />
      <Route path="/acesso/:token" element={<AcessoLink />} />
      <Route path="/captura/:token" element={<CapturaMobile />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<RedirecionarCapa />} />}>
        <Route path="/" element={<Home />} />
        <Route path="/novo" element={<NovoDocumento />} />
        <Route path="/assinar/:id" element={<AssinarDocumento />} />
        <Route path="/assinar-diretoria/:id" element={<AssinarDiretoria />} />
        <Route path="/log" element={<LogAssinaturas />} />
        <Route path="/cadastros" element={<Cadastros />} />
        <Route path="/concluidos/:tipo" element={<EnvelopesAssinados />} />
        <Route path="/relatorios" element={<Relatorios />} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </ErrorBoundary>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App