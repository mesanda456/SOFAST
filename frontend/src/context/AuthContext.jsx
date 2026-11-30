import { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const SYSTEM_MODULES = [
  // Master Files
  { id: 'item-master', label: 'Item Master', category: 'Master Files', path: '/item-master' },
  { id: 'supplier-master', label: 'Supplier Master', category: 'Master Files', path: '/supplier-master' },
  { id: 'customer-details', label: 'Customer Details', category: 'Master Files', path: '/customer-details' },
  { id: 'alternative-product', label: 'Alternative Product', category: 'Master Files', path: '/alternative-product' },

  // Stock Control System
  { id: 'grn', label: 'Good Receive Note (GRN)', category: 'Stock Control', path: '/grn' },
  { id: 'good-return-note', label: 'Good Return Note (GREN)', category: 'Stock Control', path: '/good-return-note' },
  { id: 'damage', label: 'Damage', category: 'Stock Control', path: '/damage' },

  // Sales and Service
  { id: 'invoice', label: 'Create Invoice', category: 'Sales & Service', path: '/invoice' },
  { id: 'settlement-invoice', label: 'Settlement Invoice', category: 'Sales & Service', path: '/settlement-invoice' },
  { id: 'remaining-balance', label: 'Remaining Balance', category: 'Sales & Service', path: '/remaining-balance' },

  // Administration
  { id: 'printer-setup', label: 'Printer Setup', category: 'Administration', path: '/printer-setup' },

  // Approvement
  { id: 'payment-voucher', label: 'Payment Voucher', category: 'Approvement', path: '/payment-voucher' },
  { id: 'petty-cash', label: 'Petty Cash', category: 'Approvement', path: '/petty-cash' },
  { id: 'leave-request', label: 'Leave Request', category: 'Approvement', path: '/leave-request' },

  // Other modules
  { id: 'reports', label: 'Reports', category: 'Other Modules', path: '/reports' },
  { id: 'accounting', label: 'Accounting', category: 'Other Modules', path: '/management' },
];

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const isAuth = localStorage.getItem('sofast_is_auth') === 'true';
      const saved = localStorage.getItem('sofast_auth_user');
      if (isAuth && saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Failed to parse saved user:', e);
    }
    return null;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    try {
      const isAuth = localStorage.getItem('sofast_is_auth') === 'true';
      const saved = localStorage.getItem('sofast_auth_user');
      return Boolean(isAuth && saved);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (currentUser && isAuthenticated) {
      localStorage.setItem('sofast_auth_user', JSON.stringify(currentUser));
      localStorage.setItem('sofast_is_auth', 'true');
    } else {
      localStorage.removeItem('sofast_auth_user');
      localStorage.setItem('sofast_is_auth', 'false');
    }
  }, [currentUser, isAuthenticated]);

  const isAdmin = currentUser?.role === 'admin';

  /**
   * Check if the currently logged-in user has permission for a specific page/module ID
   * @param {string} permissionId - ID of module or 'new-user'
   * @returns {boolean}
   */
  const hasPermission = (permissionId) => {
    if (!currentUser || !isAuthenticated) return false;

    // All Administration section pages and settings are strictly restricted to Administrators only
    if (
      permissionId === 'administration' ||
      permissionId === 'new-user' ||
      permissionId === 'administration/new-user' ||
      permissionId === 'admin/new-user' ||
      permissionId === 'user-management' ||
      permissionId === 'printer-setup' ||
      permissionId === 'administration/printer-setup' ||
      permissionId === 'admin/printer-setup'
    ) {
      return isAdmin;
    }

    // Administrators have full access to all pages
    if (isAdmin) return true;

    // Normal users check their granted permissions array
    const userPerms = currentUser.permissions || [];
    return userPerms.includes(permissionId);
  };

  /**
   * Login with username and password
   */
  const login = async (username, password) => {
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '');

    if (!cleanUser || !cleanPass) {
      return { success: false, message: 'Please enter both username and password.' };
    }

    try {
      // 1. Attempt API authentication with the backend
      try {
        const res = await api.post('/users/login', { username: cleanUser, password: cleanPass });
        if (res.data?.success && res.data?.data) {
          const userData = res.data.data;
          setCurrentUser(userData);
          setIsAuthenticated(true);
          return { success: true, user: userData };
        }
        if (res.data?.message) {
          return { success: false, message: res.data.message };
        }
      } catch (apiErr) {
        // If the server responded with 401 or 403, it's an explicit rejection
        if (apiErr.response && apiErr.response.status >= 400 && apiErr.response.status < 500) {
          const serverMsg = apiErr.response.data?.message || 'Invalid username or password';
          return { success: false, message: serverMsg };
        }
        // Otherwise, server/network is offline or unreachable - proceed to resilient fallback
        console.warn('Backend login endpoint unreachable, checking offline accounts:', apiErr.message);
      }

      // 2. Resilient fallback for default system accounts (admin & cashier)
      if (cleanUser === 'admin' && cleanPass === 'admin123') {
        const adminUser = {
          id: 'admin_local_01',
          username: 'admin',
          fullName: 'System Administrator',
          role: 'admin',
          permissions: SYSTEM_MODULES.map((m) => m.id),
          isActive: true,
        };
        setCurrentUser(adminUser);
        setIsAuthenticated(true);
        return { success: true, user: adminUser };
      }

      if (cleanUser === 'cashier' && cleanPass === 'cashier123') {
        const cashierUser = {
          id: 'cashier_local_02',
          username: 'cashier',
          fullName: 'POS Cashier Staff',
          role: 'user',
          permissions: ['invoice', 'settlement-invoice', 'remaining-balance', 'customer-details'],
          isActive: true,
        };
        setCurrentUser(cashierUser);
        setIsAuthenticated(true);
        return { success: true, user: cashierUser };
      }

      return {
        success: false,
        message: 'Invalid username or password. Please verify credentials.',
      };
    } catch (err) {
      return {
        success: false,
        message: err.message || 'Login failed. Please verify credentials.',
      };
    }
  };

  /**
   * Log out current user
   */
  const logout = () => {
    setCurrentUser(null);
    setIsAuthenticated(false);
    localStorage.removeItem('sofast_auth_user');
    localStorage.setItem('sofast_is_auth', 'false');
  };

  /**
   * Quick Switch User (e.g. for testing between Admin and Normal User)
   */
  const switchUser = (userObj) => {
    setCurrentUser(userObj);
    setIsAuthenticated(true);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        isAdmin,
        hasPermission,
        login,
        logout,
        switchUser,
        setCurrentUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
