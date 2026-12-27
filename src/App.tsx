import { Suspense, lazy } from "react";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ROUTES } from "@/lib/routes";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import ScanQR from "./pages/ScanQR";
import Employee from "./pages/Employee";
import NotFound from "./pages/NotFound";
import { OfflineBanner } from "./components/OfflineBanner";
import { ErrorBoundary } from "./components/ErrorBoundary";

const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const AdminQR = lazy(() => import("./pages/AdminQR"));
const Admin = lazy(() => import("./pages/Admin"));
const AdminEmployees = lazy(() => import("./pages/AdminEmployees"));
const AdminReports = lazy(() => import("./pages/AdminReports"));
const AdminLocations = lazy(() => import("./pages/AdminLocations"));
const AdminShifts = lazy(() => import("./pages/AdminShifts"));
const AdminAbsences = lazy(() => import("./pages/AdminAbsences"));
const AdminLegajos = lazy(() => import("./pages/AdminLegajos"));
const AdminPayStubs = lazy(() => import("./pages/AdminPayStubs"));
const AdminVacations = lazy(() => import("./pages/AdminVacations"));
const AdminSubscription = lazy(() => import("./pages/AdminSubscription"));
const History = lazy(() => import("./pages/History"));
const Profile = lazy(() => import("./pages/Profile"));
const Absences = lazy(() => import("./pages/Absences"));
const EmployeeDocuments = lazy(() => import("./pages/EmployeeDocuments"));
const PayStubs = lazy(() => import("./pages/PayStubs"));
const Vacations = lazy(() => import("./pages/Vacations"));

const RouteFallback = () => (
  <div className="min-h-screen flex items-center justify-center">
    <Loader2 className="w-8 h-8 animate-spin text-primary" />
  </div>
);

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <a href="#main-content" className="skip-to-content">
        Saltar al contenido principal
      </a>
      <OfflineBanner />
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <main id="main-content">
        <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path={ROUTES.HOME} element={<Index />} />
          <Route path={ROUTES.ACCESO} element={<Auth />} />
          <Route path={ROUTES.RECUPERAR} element={<ResetPassword />} />
          <Route path={ROUTES.PANEL} element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ESCANEAR} element={
            <ProtectedRoute>
              <ScanQR />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN} element={
            <ProtectedRoute requireAdmin>
              <Admin />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_QR} element={
            <ProtectedRoute requireAdmin>
              <AdminQR />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_USUARIOS} element={<Navigate to={ROUTES.ADMIN_EMPLEADOS} replace />} />
          <Route path={ROUTES.ADMIN_EMPLEADOS} element={
            <ProtectedRoute requireAdmin>
              <AdminEmployees />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_REPORTES} element={
            <ProtectedRoute requireAdmin>
              <AdminReports />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_UBICACIONES} element={
            <ProtectedRoute requireAdmin>
              <AdminLocations />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_TURNOS} element={
            <ProtectedRoute requireAdmin>
              <AdminShifts />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_AUSENCIAS} element={
            <ProtectedRoute requireAdmin>
              <AdminAbsences />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_LEGAJOS} element={
            <ProtectedRoute requireAdmin>
              <AdminLegajos />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_RECIBOS} element={
            <ProtectedRoute requireAdmin>
              <AdminPayStubs />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_VACACIONES} element={
            <ProtectedRoute requireAdmin>
              <AdminVacations />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.ADMIN_SUSCRIPCION} element={
            <ProtectedRoute requireAdmin>
              <AdminSubscription />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.EMPLEADO} element={
            <ProtectedRoute>
              <Employee />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.HISTORIAL} element={
            <ProtectedRoute>
              <History />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.PERFIL} element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.PERFIL_DOCUMENTOS} element={
            <ProtectedRoute>
              <EmployeeDocuments />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.AUSENCIAS} element={
            <ProtectedRoute>
              <Absences />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.RECIBOS} element={
            <ProtectedRoute>
              <PayStubs />
            </ProtectedRoute>
          } />
          <Route path={ROUTES.VACACIONES} element={
            <ProtectedRoute>
              <Vacations />
            </ProtectedRoute>
          } />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
        </main>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
