import { useState } from 'react';
import { Routes, Route, useNavigate, Navigate } from 'react-router-dom';
import SplashScreen from './components/SplashScreen';
import Login from './components/Login';
import ManagementSystem from './pages/ManagementSystem/ManagementSystem';
import SupplierMaster from './pages/SupplierMaster/SupplierMaster';
import ItemMaster from './pages/ItemMaster/ItemMaster';
import GoodReceiveNote from './pages/GoodReceiveNote/GoodReceiveNote';
import AlternativeProduct from './pages/AlternativeProduct/AlternativeProduct';
import CustomerMaster from './pages/CustomerMaster/CustomerMaster';
import SelectionScreen from './components/SelectionScreen';
import Invoice from './pages/Invoice/Invoice';
import ManualInvoice from './pages/ManualInvoice/ManualInvoice';
import SettlementInvoice from './pages/SettlementInvoice/SettlementInvoice';
import RemainingBalance from './pages/RemainingBalance/RemainingBalance';
import Damage from './pages/Damage/Damage';
import CustomerDamageReturn from './pages/CustomerDamageReturn/CustomerDamageReturn';
import DamageClaim from './pages/DamageClaim/DamageClaim';
import GoodReturnNote from './pages/GoodReturnNote/GoodReturnNote';
import PrinterSetup from './pages/PrinterSetup/PrinterSetup';
import NewUser from './pages/NewUser/NewUser';
import Approvement from './pages/Approvement/Approvement';
import Reports from './pages/Reports/Reports';
import { useAuth } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';

/**
 * ProtectedRoute
 * Strict authentication guard: requires an active authenticated session.
 * Unauthenticated users are redirected immediately to /login.
 */
function ProtectedRoute({ children }) {
  const { isAuthenticated, currentUser } = useAuth();

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

/**
 * ProtectedModuleRoute
 * Enforces Role-Based Access Control (RBAC) at the route level:
 * - Unauthenticated users are redirected immediately to /login
 * - adminOnly routes (Printer Setup, New User) strictly require Administrator role
 * - Operational routes require explicit module permission
 * - Unauthorized attempts automatically redirect to authorized billing terminal (/invoice)
 */
function ProtectedModuleRoute({ permission, adminOnly = false, children }) {
  const { isAuthenticated, currentUser, isAdmin, hasPermission } = useAuth();

  if (!isAuthenticated || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  if (adminOnly && !isAdmin) {
    return <Navigate to="/invoice" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return <Navigate to="/invoice" replace />;
  }

  return children;
}

/**
 * SOFAST POS Main Application Component
 *
 * Flow:
 * 1. Startup: SOFAST MOTORS Splash Screen (~2.7s)
 * 2. Login: Classic SOFAST Desktop Login Page
 * 3. Management System & Master Files (Supplier Master, Item Master, Customer Details, Alternative Product)
 */
function App() {
  const [showSplash, setShowSplash] = useState(() => {
    return window.location.pathname === '/' && !sessionStorage.getItem('splash_shown');
  });
  const { isAuthenticated, currentUser } = useAuth();
  const navigate = useNavigate();

  const handleSplashFinish = () => {
    sessionStorage.setItem('splash_shown', 'true');
    setShowSplash(false);
  };

  const getDefaultAuthorizedRoute = (user) => {
    const role = user?.role || currentUser?.role;
    return role === 'admin' ? '/management' : '/invoice';
  };

  const handleLoginSuccess = (loggedInUser) => {
    const target = (loggedInUser?.role || currentUser?.role) === 'admin' ? '/management' : '/invoice';
    navigate(target, { replace: true });
  };

  if (showSplash) {
    return <SplashScreen onFinish={handleSplashFinish} />;
  }

  return (
    <ConfirmProvider>
      <Routes>
        {/* Explicit Login Route */}
        <Route
          path="/login"
          element={
            isAuthenticated && currentUser ? (
              <Navigate to={getDefaultAuthorizedRoute(currentUser)} replace />
            ) : (
              <Login onLoginSuccess={handleLoginSuccess} />
            )
          }
        />

        {/* Root Route */}
        <Route
          path="/"
          element={
            isAuthenticated && currentUser ? (
              <Navigate to={getDefaultAuthorizedRoute(currentUser)} replace />
            ) : (
              <Login onLoginSuccess={handleLoginSuccess} />
            )
          }
        />

        {/* Management & Master Files */}
        <Route path="/management" element={<ProtectedRoute><ManagementSystem /></ProtectedRoute>} />
        <Route path="/item-master" element={<ProtectedModuleRoute permission="item-master"><ItemMaster /></ProtectedModuleRoute>} />
        <Route path="/supplier-master" element={<ProtectedModuleRoute permission="supplier-master"><SupplierMaster /></ProtectedModuleRoute>} />
        <Route path="/customer-master" element={<ProtectedModuleRoute permission="customer-details"><CustomerMaster /></ProtectedModuleRoute>} />
        <Route path="/customer-details" element={<ProtectedModuleRoute permission="customer-details"><CustomerMaster /></ProtectedModuleRoute>} />
        <Route path="/master-files/customer-details" element={<ProtectedModuleRoute permission="customer-details"><CustomerMaster /></ProtectedModuleRoute>} />
        <Route path="/master-files/customer-master" element={<ProtectedModuleRoute permission="customer-details"><CustomerMaster /></ProtectedModuleRoute>} />
        <Route path="/alternative-product" element={<ProtectedModuleRoute permission="alternative-product"><AlternativeProduct /></ProtectedModuleRoute>} />
        <Route path="/master-files/alternative-product" element={<ProtectedModuleRoute permission="alternative-product"><AlternativeProduct /></ProtectedModuleRoute>} />
        <Route path="/master-file/alternative-product" element={<ProtectedModuleRoute permission="alternative-product"><AlternativeProduct /></ProtectedModuleRoute>} />

        {/* Stock Control */}
        <Route path="/grn" element={<ProtectedModuleRoute permission="grn"><GoodReceiveNote /></ProtectedModuleRoute>} />
        <Route path="/stock-control/grn" element={<ProtectedModuleRoute permission="grn"><GoodReceiveNote /></ProtectedModuleRoute>} />
        <Route path="/good-return-note" element={<ProtectedModuleRoute permission="good-return-note"><GoodReturnNote /></ProtectedModuleRoute>} />
        <Route path="/stock-control/good-return-note" element={<ProtectedModuleRoute permission="good-return-note"><GoodReturnNote /></ProtectedModuleRoute>} />
        <Route path="/gren" element={<ProtectedModuleRoute permission="good-return-note"><GoodReturnNote /></ProtectedModuleRoute>} />
        <Route path="/stock-control/gren" element={<ProtectedModuleRoute permission="good-return-note"><GoodReturnNote /></ProtectedModuleRoute>} />
        <Route path="/damage" element={<ProtectedModuleRoute permission="damage"><Damage /></ProtectedModuleRoute>} />
        <Route path="/stock-control/damage" element={<ProtectedModuleRoute permission="damage"><Damage /></ProtectedModuleRoute>} />
        <Route path="/stock-control/data-entry-of-damage" element={<ProtectedModuleRoute permission="damage"><Damage /></ProtectedModuleRoute>} />
        <Route path="/data-entry-of-damage" element={<ProtectedModuleRoute permission="damage"><Damage /></ProtectedModuleRoute>} />
        <Route path="/damage-claim" element={<ProtectedModuleRoute permission="damage"><DamageClaim /></ProtectedModuleRoute>} />
        <Route path="/stock-control/damage-claim" element={<ProtectedModuleRoute permission="damage"><DamageClaim /></ProtectedModuleRoute>} />
        <Route path="/damage-items" element={<Navigate to="/damage" replace />} />
        <Route path="/stock-control/damage-items" element={<Navigate to="/damage" replace />} />
        <Route path="/supplier-damage-claim" element={<Navigate to="/damage" replace />} />
        <Route path="/stock-control/supplier-damage-claim" element={<Navigate to="/damage" replace />} />
        <Route path="/damage-stock" element={<Navigate to="/damage" replace />} />
        <Route path="/stock-control/damage-stock" element={<Navigate to="/damage" replace />} />

        {/* Returns & Exchanges */}
        <Route path="/customer-damage-return" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/customer-return-exchange" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/invoice-return" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/sales-service/invoice-return" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/sales-service/customer-return-exchange" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/sales-service/customer-damage-return" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />
        <Route path="/sales-service/damage-return" element={<ProtectedRoute><CustomerDamageReturn /></ProtectedRoute>} />

        {/* Hub aliases */}
        <Route path="/master-file" element={<ProtectedRoute><ManagementSystem /></ProtectedRoute>} />
        <Route path="/master-files" element={<ProtectedRoute><ManagementSystem /></ProtectedRoute>} />
        <Route path="/masterfiles" element={<ProtectedRoute><ManagementSystem /></ProtectedRoute>} />
        <Route path="/category-master" element={<Navigate to="/management" replace />} />
        <Route path="/sub-category-master" element={<Navigate to="/management" replace />} />
        <Route path="/accounting" element={<ProtectedModuleRoute permission="accounting"><ManagementSystem defaultModule="Accounting" /></ProtectedModuleRoute>} />
        <Route path="/stock-control" element={<Navigate to="/grn" replace />} />
        <Route path="/sales-service" element={<Navigate to="/invoice" replace />} />
        <Route path="/selection" element={<ProtectedRoute><SelectionScreen /></ProtectedRoute>} />

        {/* Sales & Service */}
        <Route path="/invoice" element={<ProtectedModuleRoute permission="invoice"><Invoice /></ProtectedModuleRoute>} />
        <Route path="/sales-service/invoice" element={<ProtectedModuleRoute permission="invoice"><Invoice /></ProtectedModuleRoute>} />
        <Route path="/manual-invoice" element={<ProtectedModuleRoute permission="invoice"><ManualInvoice /></ProtectedModuleRoute>} />
        <Route path="/sales-service/manual-invoice" element={<ProtectedModuleRoute permission="invoice"><ManualInvoice /></ProtectedModuleRoute>} />
        <Route path="/settlement-invoice" element={<ProtectedModuleRoute permission="settlement-invoice"><SettlementInvoice /></ProtectedModuleRoute>} />
        <Route path="/sales-service/settlement-invoice" element={<ProtectedModuleRoute permission="settlement-invoice"><SettlementInvoice /></ProtectedModuleRoute>} />
        <Route path="/sales-service/invoice/settlement" element={<ProtectedModuleRoute permission="settlement-invoice"><SettlementInvoice /></ProtectedModuleRoute>} />
        <Route path="/invoice/settlement" element={<ProtectedModuleRoute permission="settlement-invoice"><SettlementInvoice /></ProtectedModuleRoute>} />
        <Route path="/remaining-balance" element={<ProtectedModuleRoute permission="remaining-balance"><RemainingBalance /></ProtectedModuleRoute>} />
        <Route path="/sales-service/remaining-balance" element={<ProtectedModuleRoute permission="remaining-balance"><RemainingBalance /></ProtectedModuleRoute>} />

        {/* Administration: Strictly Restricted to Administrators */}
        <Route path="/printer-setup" element={<ProtectedModuleRoute adminOnly><PrinterSetup /></ProtectedModuleRoute>} />
        <Route path="/administration/printer-setup" element={<ProtectedModuleRoute adminOnly><PrinterSetup /></ProtectedModuleRoute>} />
        <Route path="/admin/printer-setup" element={<ProtectedModuleRoute adminOnly><PrinterSetup /></ProtectedModuleRoute>} />

        <Route path="/new-user" element={<ProtectedModuleRoute adminOnly><NewUser /></ProtectedModuleRoute>} />
        <Route path="/administration/new-user" element={<ProtectedModuleRoute adminOnly><NewUser /></ProtectedModuleRoute>} />
        <Route path="/admin/new-user" element={<ProtectedModuleRoute adminOnly><NewUser /></ProtectedModuleRoute>} />
        <Route path="/user-management" element={<ProtectedModuleRoute adminOnly><NewUser /></ProtectedModuleRoute>} />

        {/* Approvement Section & Sub-sections */}
        <Route path="/approvement" element={<ProtectedModuleRoute permission="payment-voucher"><Approvement /></ProtectedModuleRoute>} />
        <Route path="/approvement/payment-voucher" element={<ProtectedModuleRoute permission="payment-voucher"><Approvement defaultSection="payment-voucher" /></ProtectedModuleRoute>} />
        <Route path="/payment-voucher" element={<ProtectedModuleRoute permission="payment-voucher"><Approvement defaultSection="payment-voucher" /></ProtectedModuleRoute>} />
        <Route path="/approvement/petty-cash" element={<ProtectedModuleRoute permission="petty-cash"><Approvement defaultSection="petty-cash" /></ProtectedModuleRoute>} />
        <Route path="/petty-cash" element={<ProtectedModuleRoute permission="petty-cash"><Approvement defaultSection="petty-cash" /></ProtectedModuleRoute>} />
        <Route path="/approvement/leave-request" element={<ProtectedModuleRoute permission="leave-request"><Approvement defaultSection="leave-request" /></ProtectedModuleRoute>} />
        <Route path="/leave-request" element={<ProtectedModuleRoute permission="leave-request"><Approvement defaultSection="leave-request" /></ProtectedModuleRoute>} />
        <Route path="/receive-inbox" element={<ProtectedModuleRoute adminOnly><Approvement defaultSection="receive-inbox" /></ProtectedModuleRoute>} />
        <Route path="/approvement/receive-inbox" element={<ProtectedModuleRoute adminOnly><Approvement defaultSection="receive-inbox" /></ProtectedModuleRoute>} />

        {/* Reports */}
        <Route path="/reports" element={<ProtectedModuleRoute permission="reports"><Reports /></ProtectedModuleRoute>} />
        <Route path="/reports/closing-stock" element={<ProtectedModuleRoute permission="reports"><Reports /></ProtectedModuleRoute>} />
        <Route path="/invoice-report" element={<ProtectedModuleRoute permission="reports"><Navigate to="/reports?tab=invoices" replace /></ProtectedModuleRoute>} />
        <Route path="/invoices-report" element={<ProtectedModuleRoute permission="reports"><Navigate to="/reports?tab=invoices" replace /></ProtectedModuleRoute>} />
        <Route path="/reports/invoices" element={<ProtectedModuleRoute permission="reports"><Navigate to="/reports?tab=invoices" replace /></ProtectedModuleRoute>} />

        {/* Catch-all fallback */}
        <Route
          path="*"
          element={<Navigate to={isAuthenticated && currentUser ? getDefaultAuthorizedRoute(currentUser) : "/login"} replace />}
        />
      </Routes>
    </ConfirmProvider>
  );
}

export default App;