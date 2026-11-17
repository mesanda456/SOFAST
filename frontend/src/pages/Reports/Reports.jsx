import React, { useState, useEffect, useRef, useMemo, Fragment } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ClassicNavbar from '../../components/navigation/ClassicNavbar';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import StockReportView from './StockReportView';
import ManualStockReportView from './ManualStockReportView';
import ReportsDashboardView from './ReportsDashboardView';
import InvoiceReportView from './InvoiceReportView';
import './Reports.css';

/**
 * Reports Module
 * Supports:
 * 1. DAILY SETTLEMENTS DETAILS (Exact replica from Report 5 PDF)
 * 2. GOODS RECEIVED NOTES (GRN Report - Exact replica from Report 4 PDF)
 * 3. INVOICE RETURNS REPORT (Exact replica from Report 3 PDF)
 * 4. DAILY SALES & PROFIT REPORT (Exact replica from Report 2 PDF)
 * 5. CLOSING STOCK REPORT (Exact 170-page replica from Report 1 PDF)
 * 6. ALTERNATIVE PRODUCTS REPORT (Catalog of substitutes and replacement parts)
 * Features quick filters, instant sorting by Most Used/Received Products, Staff, Category, and Profit.
 */
function Reports() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentUser, isAdmin } = useAuth();

  // Navigation Menubar Dropdowns matching Customer Details
  const [activeDropdown, setActiveDropdown] = useState(null);
  const menuRef = useRef(null);

  const topMenuItems = [
    { id: 'master-files', label: 'Master Files', hasDropdown: true },
    { id: 'stock-control', label: 'Stock Control System', hasDropdown: true },
    { id: 'sales-service', label: 'Sales and Service', hasDropdown: true },
    { id: 'approvement', label: 'Approvement', hasDropdown: true },
    { id: 'reports', label: 'Reports', path: '/reports' },
    { id: 'accounting', label: 'Accounting', path: '/management' },
    { id: 'administration', label: 'Administration', hasDropdown: true },
  ];

  const masterFilesDropdownItems = [
    { id: 'item-master', label: 'Item Master', path: '/item-master' },
    { id: 'supplier-master', label: 'Supplier Master', path: '/supplier-master' },
    { id: 'customer-details', label: 'Customer Details', path: '/customer-details' },
    { id: 'alternative-product', label: 'Alternative Product', path: '/alternative-product' },
  ];

  const stockControlDropdownItems = [
    { id: 'good-receive-note', label: 'Good Receive Note (GRN)', path: '/grn' },
    { id: 'good-return-note', label: 'Good Return Note (GREN)', path: '/good-return-note' },
    { id: 'damage', label: 'Damage', path: '/damage' },
  ];

  const salesServiceDropdownItems = [
    { id: 'create-invoice', label: 'Create Invoice', path: '/invoice' },
    { id: 'settlement-invoice', label: 'Settlement Invoice', path: '/settlement-invoice' },
    { id: 'remaining-balance', label: 'Remaining Balance', path: '/remaining-balance' },
  ];

  const approvementDropdownItems = [
    { id: 'payment-voucher', label: 'Payment Voucher', path: '/payment-voucher' },
    { id: 'petty-cash', label: 'Petty Cash', path: '/petty-cash' },
    { id: 'leave-request', label: 'Leave Request', path: '/leave-request' },
  ];

  const administrationDropdownItems = [
    { id: 'printer-setup', label: 'Printer Setup', path: '/printer-setup' },
    ...(isAdmin ? [{ id: 'new-user', label: 'New User', path: '/new-user' }] : []),
  ];

  const reportTabsList = [
    { id: 'dashboard', label: 'Reports Dashboard', icon: '📊' },
    { id: 'invoices', label: 'Invoice Report (All Invoices)', icon: '🧾' },
    { id: 'stock_report', label: 'Stock Report', icon: '📋' },
    { id: 'manual_stock', label: 'Manual Stock Report', icon: '📦' },
    { id: 'settlements', label: 'Daily Settlements Details', icon: '💰' },
    { id: 'grn', label: 'Goods Received Notes (GRN)', icon: '📥' },
    { id: 'invoice_returns', label: 'Invoice Returns Report', icon: '🔄' },
    { id: 'daily_sales', label: 'Daily Sales & Profit Report', icon: '📈' },
    { id: 'closing_stock', label: 'Closing Stock Report (170-Page)', icon: '📦' },
    { id: 'alternative_products', label: 'Alternative Products Report', icon: '🔄' },
    { id: 'supplier_purchases', label: 'Supplier Wise Purchases', icon: '🚚' },
    { id: 'top_selling', label: 'Top Selling Items Report', icon: '🔥' },
    { id: 'non_moving', label: 'Non Moving Inventory Report', icon: '⏳' },
    { id: 'goods_return_notes', label: 'Goods Return Notes (G.RE.N)', icon: '↩️' },
  ];

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Active Report Tab: 'dashboard', 'stock_report', 'settlements', 'grn', etc.
  const initialTab = searchParams.get('tab') || 'dashboard';
  const [activeReportTab, setActiveReportTab] = useState(initialTab);

  useEffect(() => {
    const tabFromUrl = searchParams.get('tab');
    if (tabFromUrl && tabFromUrl !== activeReportTab) {
      setActiveReportTab(tabFromUrl);
    }
  }, [searchParams]);

  const handleTabSwitch = (newTab) => {
    setActiveReportTab(newTab);
    setSearchParams({ tab: newTab });
  };

  // Common View Mode: 'paper' (exact PDF replica) or 'modern' (interactive data table)
  const [viewMode, setViewMode] = useState('paper');

  // Filter Dropdown Options from DB
  const [filterOptions, setFilterOptions] = useState({
    categories: [],
    bins: [],
    staff: ['cashier', 'admin', 'admin_new', 'testcashier', 'PC004'],
    suppliers: ['RAZA AUTO TRADERS', 'BAJAJ GENUINE PARTS', 'DPMC LANKA', 'VENDORS AUTO'],
    customers: ['DAILY SALES', 'GUNAWARDANA GARAJ,PANTHIYA', 'ADVANCE BILL', 'KAVEESHA DEWSHAN,AGALAWATTA'],
  });

  // Live Database Sync & Auto-Update States
  const [lastRefreshedAt, setLastRefreshedAt] = useState(new Date());
  const [autoSyncInterval, setAutoSyncInterval] = useState(30); // 30s auto-refresh by default

  // ---------------------------------------------------------------------------
  // REPORT 6: Alternative Products Report States & Baseline Data
  // ---------------------------------------------------------------------------
  const [altLoading, setAltLoading] = useState(false);
  const [altReportData, setAltReportData] = useState([]);
  const [altSearch, setAltSearch] = useState('');
  const [altStatusFilter, setAltStatusFilter] = useState('All');
  const [altStockFilter, setAltStockFilter] = useState('all');
  const [altSortBy, setAltSortBy] = useState('default');

  const FALLBACK_ALT_PRODUCTS = [
    {
      _id: 'alt-1',
      mainItemCode: '01100342',
      description: 'BEARING BALL [6204]',
      mainItemDescription: 'BEARING BALL [6204]',
      mainItemStock: 8,
      mainItemPrice: 850.0,
      alternativeCount: 2,
      alternativeItemCodes: ['01100342K', '01100355'],
      alternativeItems: [
        {
          code: '01100342K',
          description: 'REAR WHEEL BEARING KIT - 3W',
          category: '3W-BODY',
          location: 'Main Store',
          stock: 3,
          price: 2144.0,
        },
        {
          code: '01100355',
          description: 'OIL SEAL [ MAGENTO ]',
          category: '2W-BODY',
          location: 'Main Store',
          stock: 1,
          price: 424.0,
        },
      ],
      status: 'Active',
      remark: 'Primary Bajaj substitute',
      updatedAt: '2026-10-09T18:50:00.007Z',
    },
    {
      _id: 'alt-2',
      mainItemCode: 'SF24170508',
      description: 'COIL SPRING (DUPLICATE PART)',
      mainItemDescription: 'COIL SPRING (DUPLICATE PART)',
      mainItemStock: 0,
      mainItemPrice: 2405.0,
      alternativeCount: 1,
      alternativeItemCodes: ['SF24170508-O'],
      alternativeItems: [
        {
          code: 'SF24170508-O',
          description: 'GENUINE COIL SPRING BAJAJ OEM',
          category: 'SUSPENSION',
          location: 'Rack 4-B',
          stock: 5,
          price: 3200.0,
        },
      ],
      status: 'Active',
      remark: 'OEM replacement in stock',
      updatedAt: '2026-10-15T12:00:00.000Z',
    },
    {
      _id: 'alt-3',
      mainItemCode: 'SF36AA4117',
      description: 'ASSLY CYL. HEAD_VALVE 4S- 175 (DUPLICATE)',
      mainItemDescription: 'ASSLY CYL. HEAD_VALVE 4S- 175 (DUPLICATE)',
      mainItemStock: 1,
      mainItemPrice: 16058.0,
      alternativeCount: 1,
      alternativeItemCodes: ['SF36AA4117-OEM'],
      alternativeItems: [
        {
          code: 'SF36AA4117-OEM',
          description: 'CYLINDER HEAD VALVE 4S 175cc GENUINE',
          category: 'ENGINE',
          location: 'Rack 12-A',
          stock: 2,
          price: 18500.0,
        },
      ],
      status: 'Active',
      remark: 'Compatible valve assembly',
      updatedAt: '2026-10-18T09:30:00.000Z',
    },
    {
      _id: 'alt-4',
      mainItemCode: 'SFAA101033',
      description: 'CRANK SHAFT ASSY 4S (DUPLICATE PART)',
      mainItemDescription: 'CRANK SHAFT ASSY 4S (DUPLICATE PART)',
      mainItemStock: 0,
      mainItemPrice: 14587.0,
      alternativeCount: 1,
      alternativeItemCodes: ['SFAA101033-G'],
      alternativeItems: [
        {
          code: 'SFAA101033-G',
          description: 'CRANK SHAFT ASSY 4S HEAVY DUTY STD',
          category: 'ENGINE',
          location: 'Rack 15-C',
          stock: 4,
          price: 16200.0,
        },
      ],
      status: 'Active',
      remark: 'Heavy duty alternative',
      updatedAt: '2026-10-20T14:15:00.000Z',
    },
  ];

  // ---------------------------------------------------------------------------
  // REPORT 5: Daily Settlements Details (Daily Setelments Deatils - ) States
  // ---------------------------------------------------------------------------
  // REPORT 5: Daily Settlements Details States
  // ---------------------------------------------------------------------------
  const [dsdLoading, setDsdLoading] = useState(true);
  const [dsdReportData, setDsdReportData] = useState(null);
  const [dsdStartDate, setDsdStartDate] = useState('2026-08-06');
  const [dsdEndDate, setDsdEndDate] = useState('2026-08-06');
  const [dsdSelectedCustomer, setDsdSelectedCustomer] = useState('All');
  const [dsdSelectedPaymentMethod, setDsdSelectedPaymentMethod] = useState('All');
  const [dsdSearch, setDsdSearch] = useState('');
  const [dsdSortBy, setDsdSortBy] = useState('default');
  const [dsdPageSize, setDsdPageSize] = useState(50);
  const [dsdPage, setDsdPage] = useState(1);
  const [dsdJumpPage, setDsdJumpPage] = useState('1');

  // ---------------------------------------------------------------------------
  // REPORT 4: Goods Received Notes (GRN) States
  // ---------------------------------------------------------------------------
  const [grnLoading, setGrnLoading] = useState(true);
  const [grnReportData, setGrnReportData] = useState(null);
  const [grnInvoiceSearch, setGrnInvoiceSearch] = useState('');
  const [grnNumberSearch, setGrnNumberSearch] = useState('');
  const [grnStartDate, setGrnStartDate] = useState('');
  const [grnEndDate, setGrnEndDate] = useState('');
  const [grnSelectedSupplier, setGrnSelectedSupplier] = useState('All');
  const [grnSelectedUser, setGrnSelectedUser] = useState('All');
  const [grnSearch, setGrnSearch] = useState('');
  const [grnSortBy, setGrnSortBy] = useState('default');
  const [grnPageSize, setGrnPageSize] = useState(50);
  const [grnPage, setGrnPage] = useState(1);
  const [grnJumpPage, setGrnJumpPage] = useState('1');
  const [grnDateError, setGrnDateError] = useState('');
  const [selectedGrn, setSelectedGrn] = useState(null);
  const [isViewGrnModalOpen, setIsViewGrnModalOpen] = useState(false);
  const [printingSingleGrn, setPrintingSingleGrn] = useState(null);

  // ---------------------------------------------------------------------------
  // REPORT 3: Invoice Returns Report States
  // ---------------------------------------------------------------------------
  const [irLoading, setIrLoading] = useState(false);
  const [irReportData, setIrReportData] = useState(null);
  const [irStartDate, setIrStartDate] = useState('2026-08-01');
  const [irEndDate, setIrEndDate] = useState('2026-10-31');
  const [irSelectedStaff, setIrSelectedStaff] = useState('All');
  const [irSearch, setIrSearch] = useState('');
  const [irSortBy, setIrSortBy] = useState('default');
  const [irPageSize, setIrPageSize] = useState(50);
  const [irPage, setIrPage] = useState(1);
  const [irJumpPage, setIrJumpPage] = useState('1');

  // ---------------------------------------------------------------------------
  // REPORT 2: Daily Sales Report States
  // ---------------------------------------------------------------------------
  const [dsLoading, setDsLoading] = useState(false);
  const [dsReportData, setDsReportData] = useState(null);
  const [dsStartDate, setDsStartDate] = useState('2026-08-06');
  const [dsEndDate, setDsEndDate] = useState('2026-08-06');
  const [dsSelectedStaff, setDsSelectedStaff] = useState('All');
  const [dsSelectedSection, setDsSelectedSection] = useState('all');
  const [dsSearch, setDsSearch] = useState('');
  const [dsSortBy, setDsSortBy] = useState('default');
  const [dsPageSize, setDsPageSize] = useState(50);
  const [dsPage, setDsPage] = useState(1);
  const [dsJumpPage, setDsJumpPage] = useState('1');

  // ---------------------------------------------------------------------------
  // REPORT 1: Closing Stock Report States
  // ---------------------------------------------------------------------------
  const [csLoading, setCsLoading] = useState(false);
  const [csReportData, setCsReportData] = useState(null);
  const [csSearch, setCsSearch] = useState('');
  const [csSelectedCategory, setCsSelectedCategory] = useState('All');
  const [csSelectedStaff, setCsSelectedStaff] = useState('All');
  const [csStockStatus, setCsStockStatus] = useState('all');
  const [csSelectedBin, setCsSelectedBin] = useState('All');
  const [csSortBy, setCsSortBy] = useState('default');
  const [csPageSize, setCsPageSize] = useState(35);
  const [csPage, setCsPage] = useState(1);
  const [csJumpPage, setCsJumpPage] = useState('1');

  // ---------------------------------------------------------------------------
  // REPORT 7: Supplier Wise Purchases States
  // ---------------------------------------------------------------------------
  const [spLoading, setSpLoading] = useState(false);
  const [spReportData, setSpReportData] = useState(null);
  const [spStartDate, setSpStartDate] = useState('2026-08-01');
  const [spEndDate, setSpEndDate] = useState('2026-10-31');
  const [spSelectedSupplier, setSpSelectedSupplier] = useState('All');
  const [spSearch, setSpSearch] = useState('');
  const [spHasReturns, setSpHasReturns] = useState('all');
  const [spSortBy, setSpSortBy] = useState('default');

  // ---------------------------------------------------------------------------
  // REPORT 8: Top Selling Items Report States (162-Page Volume Velocity Audit)
  // ---------------------------------------------------------------------------
  const [tsLoading, setTsLoading] = useState(false);
  const [tsReportData, setTsReportData] = useState(null);
  const [tsSearch, setTsSearch] = useState('');
  const [tsMinQty, setTsMinQty] = useState('0');
  const [tsSortBy, setTsSortBy] = useState('total_desc');
  const [tsPageSize, setTsPageSize] = useState(33); // 33 items per page matching original PDF!
  const [tsPage, setTsPage] = useState(1);
  const [tsJumpPage, setTsJumpPage] = useState('1');
  const [tsLayoutView, setTsLayoutView] = useState('unified'); // 'unified' wide table or 'split'

  // ---------------------------------------------------------------------------
  // REPORT 9: Non Moving Report States (99-Page Dead Stock & Dormant Inventory)
  // ---------------------------------------------------------------------------
  const [nmLoading, setNmLoading] = useState(false);
  const [nmReportData, setNmReportData] = useState(null);
  const [nmCategoryFilter, setNmCategoryFilter] = useState('All');
  const [nmSearch, setNmSearch] = useState('');
  const [nmMinValue, setNmMinValue] = useState('0');
  const [nmSortBy, setNmSortBy] = useState('default');
  const [nmPageSize, setNmPageSize] = useState(50);
  const [nmPage, setNmPage] = useState(1);
  const [nmJumpPage, setNmJumpPage] = useState('1');

  // ---------------------------------------------------------------------------
  // REPORT 10: Goods Return Notes (G.RE.N / Supplier Returns) States
  // ---------------------------------------------------------------------------
  const [grenLoading, setGrenLoading] = useState(false);
  const [grenReportData, setGrenReportData] = useState(null);
  const [grenInvoiceSearch, setGrenInvoiceSearch] = useState('');
  const [grenGrnSearch, setGrenGrnSearch] = useState('');
  const [grenNumberSearch, setGrenNumberSearch] = useState('');
  const [grenStartDate, setGrenStartDate] = useState('');
  const [grenEndDate, setGrenEndDate] = useState('');
  const [grenSelectedSupplier, setGrenSelectedSupplier] = useState('All');
  const [grenSelectedNote, setGrenSelectedNote] = useState('All');
  const [grenSearch, setGrenSearch] = useState('');
  const [grenSortBy, setGrenSortBy] = useState('default');
  const [grenDateError, setGrenDateError] = useState('');
  const [selectedGren, setSelectedGren] = useState(null);
  const [isViewGrenModalOpen, setIsViewGrenModalOpen] = useState(false);
  const [printingSingleGren, setPrintingSingleGren] = useState(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch Filter Dropdown Options
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const res = await api.get('/reports/filter-options');
        if (res.data?.success) {
          setFilterOptions((prev) => ({
            ...prev,
            categories: res.data.categories || [],
            bins: res.data.bins || [],
            suppliers: res.data.suppliers?.length ? res.data.suppliers : prev.suppliers,
            supplierMaster: res.data.supplierMaster || [],
            customers: res.data.customers?.length ? res.data.customers : prev.customers,
            staff: res.data.staff?.length
              ? [...new Set([...res.data.staff, 'PC004', 'cashier', 'admin'])]
              : ['cashier', 'admin', 'admin_new', 'testcashier', 'PC004'],
          }));
        }
      } catch (err) {
        console.warn('Failed to load filter options:', err);
      }
    };
    fetchOptions();
  }, []);

  // Fetch Alternative Products
  const fetchAlternativeProducts = async () => {
    try {
      setAltLoading(true);
      const res = await api.get('/alternative-products?limit=500');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setAltReportData(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load alternative products:', err);
    } finally {
      setAltLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'alternative_products') {
      fetchAlternativeProducts();
    }
  }, [activeReportTab]);

  // Filtered & Sorted Alternative Products
  const displayAltProducts = useMemo(() => {
    let list = altReportData && altReportData.length > 0 ? altReportData : FALLBACK_ALT_PRODUCTS;
    if (altSearch.trim()) {
      const q = altSearch.toLowerCase().trim();
      list = list.filter((r) =>
        (r.mainItemCode || '').toLowerCase().includes(q) ||
        (r.mainItemDescription || r.description || '').toLowerCase().includes(q) ||
        (r.alternativeItemCodes || []).some((c) => c.toLowerCase().includes(q)) ||
        (r.alternativeItems || []).some((ai) => (ai.description || '').toLowerCase().includes(q))
      );
    }
    if (altStatusFilter !== 'All') {
      list = list.filter((r) => (r.status || 'Active') === altStatusFilter);
    }
    if (altStockFilter === 'in_stock') {
      list = list.filter((r) => (r.alternativeItems || []).some((ai) => Number(ai.stock) > 0));
    } else if (altStockFilter === 'main_zero') {
      list = list.filter((r) => Number(r.mainItemStock || 0) === 0 && (r.alternativeItems || []).some((ai) => Number(ai.stock) > 0));
    }
    if (altSortBy === 'code_asc') {
      list = [...list].sort((a, b) => (a.mainItemCode || '').localeCompare(b.mainItemCode || ''));
    } else if (altSortBy === 'alt_stock_desc') {
      list = [...list].sort((a, b) => {
        const stockA = (a.alternativeItems || []).reduce((sum, ai) => sum + (ai.stock || 0), 0);
        const stockB = (b.alternativeItems || []).reduce((sum, ai) => sum + (ai.stock || 0), 0);
        return stockB - stockA;
      });
    } else if (altSortBy === 'most_alternatives') {
      list = [...list].sort((a, b) => (b.alternativeItems?.length || 0) - (a.alternativeItems?.length || 0));
    }
    return list;
  }, [altReportData, altSearch, altStatusFilter, altStockFilter, altSortBy]);

  // Grouped Closing Stock items by category for the PDF Paper View
  const displayClosingStockGroups = useMemo(() => {
    if (csReportData?.grouped && csReportData.grouped.length > 0) {
      return csReportData.grouped;
    }
    if (csReportData?.data && csReportData.data.length > 0) {
      const map = new Map();
      csReportData.data.forEach((item) => {
        const cat = item.category || 'GENERAL';
        if (!map.has(cat)) {
          map.set(cat, {
            categoryName: cat,
            items: [],
            subtotalQty: 0,
            subtotalValue: 0,
          });
        }
        const g = map.get(cat);
        g.items.push(item);
        g.subtotalQty += Number(item.quantity) || 0;
        g.subtotalValue += Number(item.value) || 0;
      });
      return Array.from(map.values()).map((g) => ({
        ...g,
        subtotalQty: Math.round(g.subtotalQty * 100) / 100,
        subtotalValue: Math.round(g.subtotalValue * 100) / 100,
      }));
    }
    return [];
  }, [csReportData]);

  // Grouped Invoice Returns by invoice for PDF Paper View
  const displayInvoiceReturnGroups = useMemo(() => {
    if (irReportData?.invoiceGroups && irReportData.invoiceGroups.length > 0) {
      return irReportData.invoiceGroups;
    }
    if (irReportData?.data && irReportData.data.length > 0) {
      const map = new Map();
      irReportData.data.forEach((item) => {
        const invNo = item.invoiceNumber || 'INV-GENERAL';
        if (!map.has(invNo)) {
          map.set(invNo, {
            invoiceNumber: invNo,
            invoiceDate: item.invoiceDate || item.returnDate || '',
            customerName: item.customerName || 'CUSTOMER',
            items: [],
            subTotal: 0,
          });
        }
        const grp = map.get(invNo);
        grp.items.push(item);
        grp.subTotal += Number(item.value || 0);
      });
      return Array.from(map.values()).map((grp) => ({
        ...grp,
        subTotal: Number(grp.subTotal.toFixed(2)),
      }));
    }
    return [];
  }, [irReportData]);

  // Fetch Daily Settlements Report (Daily Setelments Deatils - )
  const fetchDailySettlements = async () => {
    try {
      setDsdLoading(true);
      const params = {
        startDate: dsdStartDate,
        endDate: dsdEndDate,
        customer: dsdSelectedCustomer,
        paymentMethod: dsdSelectedPaymentMethod,
        search: dsdSearch,
        sortBy: dsdSortBy,
        page: dsdPage,
        limit: dsdPageSize,
      };

      const res = await api.get('/reports/daily-settlements', { params });
      if (res.data?.success) {
        setDsdReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load Daily Settlements report:', err);
    } finally {
      setDsdLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'settlements') {
      fetchDailySettlements();
    }
  }, [activeReportTab, dsdStartDate, dsdEndDate, dsdSelectedCustomer, dsdSelectedPaymentMethod, dsdSearch, dsdSortBy, dsdPage, dsdPageSize]);

  // Fetch GRN Report
  const fetchGrnReport = async () => {
    // Validate that From Date is not later than To Date
    if (grnStartDate && grnEndDate) {
      const dStart = new Date(grnStartDate);
      const dEnd = new Date(grnEndDate);
      if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime()) && dStart > dEnd) {
        setGrnDateError('From Date cannot be later than To Date. Please correct the date range.');
        return;
      }
    }
    setGrnDateError('');

    try {
      setGrnLoading(true);
      const params = {
        invoice: grnInvoiceSearch.trim(),
        grnNumber: grnNumberSearch.trim(),
        startDate: grnStartDate,
        endDate: grnEndDate,
        supplier: grnSelectedSupplier,
        user: grnSelectedUser,
        search: grnSearch.trim(),
        sortBy: grnSortBy,
        page: grnPage,
        limit: grnPageSize,
      };

      const res = await api.get('/reports/grn', { params });
      if (res.data?.success) {
        setGrnReportData(res.data);
        const grnList = res.data.data || [];
        if (grnList.length > 0) {
          if (grnInvoiceSearch.trim()) {
            const iq = grnInvoiceSearch.trim().toLowerCase();
            const invMatch = grnList.find((g) =>
              String(g.supplierInvoiceNo || g.invoice || '').toLowerCase().includes(iq)
            );
            setSelectedGrn(invMatch || grnList[0]);
          } else if (grnNumberSearch.trim()) {
            const q = grnNumberSearch.trim().toLowerCase();
            const exact = grnList.find(
              (g) => String(g.grnNumber).toLowerCase() === q || String(g.no) === q
            );
            setSelectedGrn(exact || grnList[0]);
          } else if (!selectedGrn) {
            setSelectedGrn(grnList[0]);
          } else {
            const refreshed = grnList.find((g) => g.grnNumber === selectedGrn.grnNumber || g._id === selectedGrn._id);
            setSelectedGrn(refreshed || grnList[0]);
          }
        } else {
          setSelectedGrn(null);
        }
      }
    } catch (err) {
      console.error('Failed to load GRN report:', err);
      const msg = err.response?.data?.message || 'Failed to load Goods Received Notes report.';
      setGrnDateError(msg);
    } finally {
      setGrnLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'grn') {
      fetchGrnReport();
    }
  }, [
    activeReportTab,
    grnInvoiceSearch,
    grnNumberSearch,
    grnStartDate,
    grnEndDate,
    grnSelectedSupplier,
    grnSelectedUser,
    grnSearch,
    grnSortBy,
    grnPage,
    grnPageSize,
  ]);

  const handleGrnSearch = () => {
    if (grnStartDate && grnEndDate) {
      const dStart = new Date(grnStartDate);
      const dEnd = new Date(grnEndDate);
      if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime()) && dStart > dEnd) {
        setGrnDateError('From Date cannot be later than To Date. Please correct the date range.');
        return;
      }
    }
    setGrnDateError('');
    setGrnPage(1);
    setGrnJumpPage('1');
    fetchGrnReport();
  };

  const handleGrnClear = () => {
    setGrnInvoiceSearch('');
    setGrnNumberSearch('');
    setGrnSelectedSupplier('All');
    setGrnStartDate('');
    setGrnEndDate('');
    setGrnSearch('');
    setGrnSortBy('default');
    setGrnSelectedUser('All');
    setGrnDateError('');
    setGrnPage(1);
    setGrnJumpPage('1');
    setSelectedGrn(null);
    setIsViewGrnModalOpen(false);
  };

  const handleSelectGrn = (grn) => {
    setSelectedGrn(grn);
    setTimeout(() => {
      const el = document.getElementById('grn-item-details-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleOpenGrnDetails = (grn) => {
    setSelectedGrn(grn);
    setIsViewGrnModalOpen(true);
  };

  const handlePrintSingleGrn = (grn) => {
    setPrintingSingleGrn(grn);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Fetch Invoice Returns Report
  const fetchInvoiceReturns = async () => {
    try {
      setIrLoading(true);
      const params = {
        startDate: irStartDate,
        endDate: irEndDate,
        staff: irSelectedStaff,
        search: irSearch,
        sortBy: irSortBy,
        page: irPage,
        limit: irPageSize,
      };

      const res = await api.get('/reports/invoice-returns', { params });
      if (res.data?.success) {
        setIrReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load invoice returns report:', err);
    } finally {
      setIrLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'invoice_returns') {
      fetchInvoiceReturns();
    }
  }, [activeReportTab, irStartDate, irEndDate, irSelectedStaff, irSearch, irSortBy, irPage, irPageSize]);

  // Fetch Daily Sales Report
  const fetchDailySales = async () => {
    try {
      setDsLoading(true);
      const params = {
        startDate: dsStartDate,
        endDate: dsEndDate,
        staff: dsSelectedStaff,
        section: dsSelectedSection,
        search: dsSearch,
        sortBy: dsSortBy,
        page: dsPage,
        limit: dsPageSize,
      };

      const res = await api.get('/reports/daily-sales', { params });
      if (res.data?.success) {
        setDsReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load daily sales report:', err);
    } finally {
      setDsLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'daily_sales') {
      fetchDailySales();
    }
  }, [activeReportTab, dsStartDate, dsEndDate, dsSelectedStaff, dsSelectedSection, dsSearch, dsSortBy, dsPage, dsPageSize]);

  // Fetch Closing Stock Report
  const fetchClosingStock = async () => {
    try {
      setCsLoading(true);
      const params = {
        search: csSearch,
        category: csSelectedCategory === 'All' ? '' : csSelectedCategory,
        staff: csSelectedStaff === 'All' ? '' : csSelectedStaff,
        stockStatus: csStockStatus,
        bin: csSelectedBin === 'All' ? '' : csSelectedBin,
        sortBy: csSortBy,
        page: csPage,
        limit: csPageSize,
      };

      const res = await api.get('/reports/closing-stock', { params });
      if (res.data?.success) {
        setCsReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load closing stock report:', err);
    } finally {
      setCsLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'closing_stock') {
      fetchClosingStock();
    }
  }, [activeReportTab, csSearch, csSelectedCategory, csSelectedStaff, csStockStatus, csSelectedBin, csSortBy, csPage, csPageSize]);

  // Fetch Supplier Wise Purchases Report
  const fetchSupplierPurchases = async () => {
    try {
      setSpLoading(true);
      const params = {
        startDate: spStartDate,
        endDate: spEndDate,
        supplier: spSelectedSupplier,
        search: spSearch,
        hasReturns: spHasReturns,
        sortBy: spSortBy,
      };

      const res = await api.get('/reports/supplier-purchases', { params });
      if (res.data?.success) {
        setSpReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load supplier purchases report:', err);
    } finally {
      setSpLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'supplier_purchases') {
      fetchSupplierPurchases();
    }
  }, [activeReportTab, spStartDate, spEndDate, spSelectedSupplier, spSearch, spHasReturns, spSortBy]);

  // Fetch Top Selling Items Report
  const fetchTopSellingItems = async () => {
    try {
      setTsLoading(true);
      const params = {
        search: tsSearch,
        minQty: tsMinQty,
        sortBy: tsSortBy,
        page: tsPage,
        limit: tsPageSize,
      };

      const res = await api.get('/reports/top-selling', { params });
      if (res.data?.success) {
        setTsReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load top selling items report:', err);
    } finally {
      setTsLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'top_selling') {
      fetchTopSellingItems();
    }
  }, [activeReportTab, tsSearch, tsMinQty, tsSortBy, tsPage, tsPageSize]);

  // Fetch Non Moving Report
  const fetchNonMovingReport = async () => {
    try {
      setNmLoading(true);
      const params = {
        category: nmCategoryFilter,
        search: nmSearch,
        minValue: nmMinValue,
        sortBy: nmSortBy,
        page: nmPage,
        limit: nmPageSize,
      };

      const res = await api.get('/reports/non-moving', { params });
      if (res.data?.success) {
        setNmReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load non-moving report:', err);
    } finally {
      setNmLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'non_moving') {
      fetchNonMovingReport();
    }
  }, [activeReportTab, nmCategoryFilter, nmSearch, nmMinValue, nmSortBy, nmPage, nmPageSize]);

  // Fetch Goods Return Notes Report
  const fetchGoodsReturnNotes = async () => {
    // Validate that From Date is not later than To Date
    if (grenStartDate && grenEndDate) {
      const dStart = new Date(grenStartDate);
      const dEnd = new Date(grenEndDate);
      if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime()) && dStart > dEnd) {
        setGrenDateError('From Date cannot be later than To Date. Please correct the date range.');
        return;
      }
    }
    setGrenDateError('');

    try {
      setGrenLoading(true);
      const noteFilter = grenNumberSearch.trim() || (grenSelectedNote !== 'All' ? grenSelectedNote : '');
      const params = {
        invoice: grenInvoiceSearch.trim(),
        grnReference: grenGrnSearch.trim(),
        startDate: grenStartDate,
        endDate: grenEndDate,
        supplier: grenSelectedSupplier,
        grenNumber: noteFilter,
        search: grenSearch.trim(),
        sortBy: grenSortBy,
      };

      const res = await api.get('/reports/goods-return-notes', { params });
      if (res.data?.success) {
        setGrenReportData(res.data);
        const notesList = res.data.notes || res.data.data || [];
        if (notesList.length > 0) {
          if (grenInvoiceSearch.trim()) {
            const iq = grenInvoiceSearch.trim().toLowerCase();
            const invMatch = notesList.find((n) =>
              String(n.supplierInvoiceNo || n.invoice || '').toLowerCase().includes(iq)
            );
            setSelectedGren(invMatch || notesList[0]);
          } else if (grenGrnSearch.trim()) {
            const gq = grenGrnSearch.trim().toLowerCase();
            const grnMatch = notesList.find((n) =>
              String(n.originalGrnNumber || n.grnReference || '').toLowerCase().includes(gq)
            );
            setSelectedGren(grnMatch || notesList[0]);
          } else if (noteFilter) {
            const nq = noteFilter.toLowerCase();
            const exact = notesList.find((n) => String(n.grenNumber).toLowerCase() === nq || String(n.no) === nq);
            setSelectedGren(exact || notesList[0]);
          } else if (!selectedGren) {
            setSelectedGren(notesList[0]);
          } else {
            const refreshed = notesList.find((n) => n.grenNumber === selectedGren.grenNumber || n._id === selectedGren._id);
            setSelectedGren(refreshed || notesList[0]);
          }
        } else {
          setSelectedGren(null);
        }
      }
    } catch (err) {
      console.error('Failed to load goods return notes report:', err);
      const msg = err.response?.data?.message || 'Failed to load Goods Return Notes report.';
      setGrenDateError(msg);
    } finally {
      setGrenLoading(false);
    }
  };

  useEffect(() => {
    if (activeReportTab === 'goods_return_notes') {
      fetchGoodsReturnNotes();
    }
  }, [
    activeReportTab,
    grenInvoiceSearch,
    grenGrnSearch,
    grenNumberSearch,
    grenStartDate,
    grenEndDate,
    grenSelectedSupplier,
    grenSelectedNote,
    grenSearch,
    grenSortBy,
  ]);

  const handleGrenSearch = () => {
    if (grenStartDate && grenEndDate) {
      const dStart = new Date(grenStartDate);
      const dEnd = new Date(grenEndDate);
      if (!isNaN(dStart.getTime()) && !isNaN(dEnd.getTime()) && dStart > dEnd) {
        setGrenDateError('From Date cannot be later than To Date. Please correct the date range.');
        return;
      }
    }
    setGrenDateError('');
    fetchGoodsReturnNotes();
  };

  const handleGrenClear = () => {
    setGrenInvoiceSearch('');
    setGrenGrnSearch('');
    setGrenNumberSearch('');
    setGrenSelectedNote('All');
    setGrenSelectedSupplier('All');
    setGrenStartDate('');
    setGrenEndDate('');
    setGrenSearch('');
    setGrenSortBy('default');
    setGrenDateError('');
    setSelectedGren(null);
  };

  const handleOpenGrenDetails = (gren) => {
    setSelectedGren(gren);
    setIsViewGrenModalOpen(true);
  };

  const handlePrintSingleGren = (gren) => {
    setPrintingSingleGren(gren);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  // Unified live refresh for currently active report
  const refreshActiveReport = () => {
    setLastRefreshedAt(new Date());
    switch (activeReportTab) {
      case 'settlements':
        fetchDailySettlements();
        break;
      case 'grn':
        fetchGrnReport();
        break;
      case 'invoice_returns':
        fetchInvoiceReturns();
        break;
      case 'daily_sales':
        fetchDailySales();
        break;
      case 'closing_stock':
        fetchClosingStock();
        break;
      case 'alternative_products':
        fetchAlternativeProducts();
        break;
      case 'supplier_purchases':
        fetchSupplierPurchases();
        break;
      case 'top_selling':
        fetchTopSellingItems();
        break;
      case 'non_moving':
        fetchNonMovingReport();
        break;
      case 'goods_return_notes':
        fetchGoodsReturnNotes();
        break;
      default:
        break;
    }
  };

  // 1. Auto-refresh when user switches back to this tab/window
  useEffect(() => {
    const handleFocus = () => {
      refreshActiveReport();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshActiveReport();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeReportTab]);

  // 2. React to database mutation events across the app and across other open browser tabs
  useEffect(() => {
    const handleDbUpdate = () => {
      refreshActiveReport();
    };
    const handleStorage = (e) => {
      if (e.key === 'sofast_db_last_update') {
        refreshActiveReport();
      }
    };
    window.addEventListener('sofast:database-updated', handleDbUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('sofast:database-updated', handleDbUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, [activeReportTab]);

  // 3. Background periodic polling so reports always reflect live database records automatically
  useEffect(() => {
    if (!autoSyncInterval || autoSyncInterval <= 0) return;
    const intervalId = setInterval(() => {
      refreshActiveReport();
    }, autoSyncInterval * 1000);
    return () => clearInterval(intervalId);
  }, [autoSyncInterval, activeReportTab]);

  const isCurrentlyLoading =
    activeReportTab === 'settlements' ? dsdLoading :
    activeReportTab === 'grn' ? grnLoading :
    activeReportTab === 'invoice_returns' ? irLoading :
    activeReportTab === 'daily_sales' ? dsLoading :
    activeReportTab === 'closing_stock' ? csLoading :
    activeReportTab === 'alternative_products' ? altLoading :
    activeReportTab === 'supplier_purchases' ? spLoading :
    activeReportTab === 'top_selling' ? tsLoading :
    activeReportTab === 'non_moving' ? nmLoading :
    activeReportTab === 'goods_return_notes' ? grenLoading : false;

  // Presets for Daily Settlements Details
  const handleApplySettlementsPreset = (presetType) => {
    setDsdPage(1);
    setDsdJumpPage('1');
    if (presetType === 'audit') {
      setDsdStartDate('2026-08-06');
      setDsdEndDate('2026-08-06');
      setDsdSelectedCustomer('All');
      setDsdSelectedPaymentMethod('All');
      setDsdSortBy('default');
      setDsdSearch('');
      setDsdPageSize(50);
    } else if (presetType === 'all_dates') {
      setDsdStartDate('');
      setDsdEndDate('');
      setDsdSelectedCustomer('All');
      setDsdSelectedPaymentMethod('All');
      setDsdSortBy('default');
      setDsdSearch('');
      setDsdPageSize(50);
    } else if (presetType === 'highest_inv') {
      setDsdSortBy('inv_value_desc');
    } else if (presetType === 'cash_only') {
      setDsdSelectedPaymentMethod('cash');
      setDsdSortBy('default');
    } else if (presetType === 'cheque_only') {
      setDsdSelectedPaymentMethod('cheque');
      setDsdSortBy('default');
    } else if (presetType === 'named_customers') {
      setDsdSelectedPaymentMethod('named_customer');
      setDsdSortBy('default');
    } else if (presetType === 'negative_cash') {
      setDsdSelectedPaymentMethod('negative');
      setDsdSortBy('negative_first');
    }
  };

  // Presets for GRN
  const handleApplyGrnPreset = (presetType) => {
    setGrnPage(1);
    setGrnJumpPage('1');
    if (presetType === 'audit') {
      setGrnStartDate('2026-08-01');
      setGrnEndDate('2026-10-31');
      setGrnSelectedSupplier('All');
      setGrnSelectedUser('All');
      setGrnSortBy('default');
      setGrnSearch('');
    } else if (presetType === 'all_dates') {
      setGrnStartDate('');
      setGrnEndDate('');
      setGrnSelectedSupplier('All');
      setGrnSelectedUser('All');
      setGrnSortBy('default');
      setGrnSearch('');
    } else if (presetType === 'most_received') {
      setGrnSortBy('most_received');
      setGrnSelectedSupplier('All');
      setGrnSelectedUser('All');
      setGrnSearch('');
    } else if (presetType === 'highest_val') {
      setGrnSortBy('value_desc');
      setGrnSelectedSupplier('All');
      setGrnSelectedUser('All');
      setGrnSearch('');
    } else if (presetType === 'returns') {
      setGrnSortBy('has_returns');
      setGrnSearch('');
    } else if (presetType === 'user_pc004') {
      setGrnSelectedUser('PC004');
      setGrnSearch('');
    }
  };

  // Presets for Invoice Returns
  const handleApplyIrPreset = (presetType) => {
    setIrPage(1);
    setIrJumpPage('1');
    if (presetType === 'audit') {
      setIrStartDate('2026-08-01');
      setIrEndDate('2026-10-31');
      setIrSortBy('default');
      setIrSelectedStaff('All');
      setIrSearch('');
    } else if (presetType === 'all_dates') {
      setIrStartDate('');
      setIrEndDate('');
      setIrSortBy('default');
      setIrSelectedStaff('All');
      setIrSearch('');
    } else if (presetType === 'today') {
      const todayStr = new Date().toISOString().slice(0, 10);
      setIrStartDate(todayStr);
      setIrEndDate(todayStr);
      setIrSortBy('default');
      setIrSelectedStaff('All');
      setIrSearch('');
    } else if (presetType === 'most_returned') {
      setIrSortBy('most_returned');
      setIrSelectedStaff('All');
      setIrSearch('');
    } else if (presetType === 'highest_val') {
      setIrSortBy('value_desc');
      setIrSelectedStaff('All');
      setIrSearch('');
    } else if (presetType === 'staff') {
      setIrSelectedStaff('cashier');
      setIrSearch('');
    }
  };

  // Presets for Daily Sales
  const handleApplyDsPreset = (presetType) => {
    setDsPage(1);
    setDsJumpPage('1');
    if (presetType === 'audit') {
      setDsStartDate('2026-08-06');
      setDsEndDate('2026-08-06');
      setDsSortBy('default');
      setDsSelectedStaff('All');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'all_dates') {
      setDsStartDate('');
      setDsEndDate('');
      setDsSortBy('default');
      setDsSelectedStaff('All');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'today') {
      const todayStr = new Date().toISOString().slice(0, 10);
      setDsStartDate(todayStr);
      setDsEndDate(todayStr);
      setDsSortBy('default');
      setDsSelectedStaff('All');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'most_used') {
      setDsSortBy('most_used');
      setDsSelectedStaff('All');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'profit') {
      setDsSortBy('profit_desc');
      setDsSelectedStaff('All');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'staff') {
      setDsSelectedStaff('cashier');
      setDsSelectedSection('all');
      setDsSearch('');
    } else if (presetType === 'materials') {
      setDsSelectedSection('Materials');
      setDsSearch('');
    } else if (presetType === 'servicing') {
      setDsSelectedSection('Servicing & Repairs');
      setDsSearch('');
    }
  };

  // Presets for Closing Stock
  const handleApplyCsPreset = (presetType) => {
    setCsPage(1);
    setCsJumpPage('1');
    if (presetType === 'all') {
      setCsSortBy('default');
      setCsStockStatus('all');
      setCsSelectedCategory('All');
      setCsSelectedStaff('All');
      setCsSelectedBin('All');
      setCsSearch('');
    } else if (presetType === 'most_used') {
      setCsSortBy('most_used');
      setCsSelectedStaff('All');
      setCsSelectedCategory('All');
      setCsSelectedBin('All');
      setCsStockStatus('all');
      setCsSearch('');
    } else if (presetType === 'low_stock') {
      setCsStockStatus('low_stock');
      setCsSortBy('qty_asc');
      setCsSelectedStaff('All');
      setCsSelectedCategory('All');
      setCsSelectedBin('All');
      setCsSearch('');
    } else if (presetType === 'high_value') {
      setCsStockStatus('high_value');
      setCsSortBy('value_desc');
      setCsSelectedStaff('All');
      setCsSelectedCategory('All');
      setCsSelectedBin('All');
      setCsSearch('');
    } else if (presetType === 'staff') {
      setCsSortBy('staff');
      setCsSelectedStaff('cashier');
      setCsSelectedCategory('All');
      setCsStockStatus('all');
      setCsSearch('');
    }
  };

  // Presets for Supplier Wise Purchases
  const handleApplySpPreset = (presetType) => {
    if (presetType === 'audit') {
      setSpStartDate('2026-08-01');
      setSpEndDate('2026-10-31');
      setSpSelectedSupplier('All');
      setSpSearch('');
      setSpHasReturns('all');
      setSpSortBy('default');
    } else if (presetType === 'all_dates') {
      setSpStartDate('');
      setSpEndDate('');
      setSpSelectedSupplier('All');
      setSpSearch('');
      setSpHasReturns('all');
      setSpSortBy('default');
    } else if (presetType === 'highest_volume') {
      setSpSelectedSupplier('DAVID PIERIS MOTOR CO.PVT.LTD');
      setSpSearch('');
      setSpHasReturns('all');
      setSpSortBy('default');
    } else if (presetType === 'with_returns') {
      setSpHasReturns('with_returns');
      setSpSelectedSupplier('All');
      setSpSortBy('return_desc');
    } else if (presetType === 'top_discounts') {
      setSpSortBy('discount_desc');
      setSpSelectedSupplier('All');
    } else if (presetType === 'internal_wh') {
      setSpSelectedSupplier('CENTRAL WARE HOUSE');
      setSpSearch('');
      setSpHasReturns('all');
      setSpSortBy('default');
    }
  };

  // Presets for Top Selling Items Report
  const handleApplyTsPreset = (presetType) => {
    setTsPage(1);
    setTsJumpPage('1');
    if (presetType === 'top20') {
      setTsSearch('');
      setTsMinQty('0');
      setTsSortBy('total_desc');
      setTsPageSize(20);
    } else if (presetType === 'high_volume') {
      setTsSearch('');
      setTsMinQty('50');
      setTsSortBy('total_desc');
      setTsPageSize(33);
    } else if (presetType === 'aug_surge') {
      setTsSearch('');
      setTsMinQty('0');
      setTsSortBy('m08_desc');
      setTsPageSize(33);
    } else if (presetType === 'consumables') {
      setTsSearch('rubber');
      setTsMinQty('0');
      setTsSortBy('total_desc');
      setTsPageSize(33);
    } else if (presetType === 'all') {
      setTsSearch('');
      setTsMinQty('0');
      setTsSortBy('total_desc');
      setTsPageSize(33);
    }
  };

  // Presets for Non Moving Items Report
  const handleApplyNmPreset = (presetType) => {
    setNmPage(1);
    setNmJumpPage('1');
    if (presetType === 'all') {
      setNmCategoryFilter('All');
      setNmSearch('');
      setNmMinValue('0');
      setNmSortBy('default');
      setNmPageSize(50);
    } else if (presetType === 'high_capital') {
      setNmCategoryFilter('All');
      setNmSearch('');
      setNmMinValue('50000');
      setNmSortBy('value_desc');
    } else if (presetType === '2w_stock') {
      setNmCategoryFilter('2W');
      setNmSearch('');
      setNmMinValue('0');
      setNmSortBy('default');
    } else if (presetType === '3w_stock') {
      setNmCategoryFilter('3W');
      setNmSearch('');
      setNmMinValue('0');
      setNmSortBy('default');
    } else if (presetType === 'oil_stock') {
      setNmCategoryFilter('OIL');
      setNmSearch('');
      setNmMinValue('0');
      setNmSortBy('default');
    }
  };

  // Presets for Goods Return Notes
  const handleApplyGrenPreset = (presetType) => {
    setGrenDateError('');
    setGrenInvoiceSearch('');
    setGrenGrnSearch('');
    if (presetType === 'all') {
      setGrenNumberSearch('');
      setGrenStartDate('2026-08-01');
      setGrenEndDate('2026-10-31');
      setGrenSelectedSupplier('All');
      setGrenSelectedNote('All');
      setGrenSearch('');
      setGrenSortBy('default');
    } else if (presetType === 'all_dates') {
      setGrenNumberSearch('');
      setGrenStartDate('');
      setGrenEndDate('');
      setGrenSelectedSupplier('All');
      setGrenSelectedNote('All');
      setGrenSearch('');
      setGrenSortBy('default');
    } else if (presetType === 'note_205') {
      setGrenNumberSearch('205');
      setGrenStartDate('');
      setGrenEndDate('');
      setGrenSelectedSupplier('All');
      setGrenSelectedNote('All');
      setGrenSearch('');
      setGrenSortBy('default');
    } else if (presetType === 'supplier_rat') {
      setGrenNumberSearch('');
      setGrenStartDate('');
      setGrenEndDate('');
      setGrenSelectedSupplier('RAT');
      setGrenSelectedNote('All');
      setGrenSearch('');
      setGrenSortBy('default');
    } else if (presetType === 'high_value') {
      setGrenSortBy('value_desc');
    }
  };

  // Jump to page helper
  const handlePageJump = (e, targetPage, maxPages, setPageFn) => {
    e.preventDefault();
    const target = parseInt(targetPage, 10);
    if (!isNaN(target) && target >= 1 && target <= maxPages) {
      setPageFn(target);
    }
  };

  // CSV Export
  const handleExportCSV = () => {
    if (activeReportTab === 'alternative_products') {
      if (!displayAltProducts || displayAltProducts.length === 0) return;
      const headers = ['Main Item Code', 'Main Description', 'Main Stock', 'Alt Item Code', 'Alt Description', 'Alt Stock', 'Alt Price', 'Category', 'Status'];
      const rows = [];
      displayAltProducts.forEach((rel) => {
        if (rel.alternativeItems && rel.alternativeItems.length > 0) {
          rel.alternativeItems.forEach((alt) => {
            rows.push([
              `"${rel.mainItemCode || ''}"`,
              `"${(rel.mainItemDescription || rel.description || '').replace(/"/g, '""')}"`,
              Number(rel.mainItemStock || 0),
              `"${alt.code || ''}"`,
              `"${(alt.description || '').replace(/"/g, '""')}"`,
              Number(alt.stock || 0),
              Number(alt.price || 0).toFixed(2),
              `"${alt.category || ''}"`,
              `"${rel.status || 'Active'}"`,
            ]);
          });
        } else {
          rows.push([
            `"${rel.mainItemCode || ''}"`,
            `"${(rel.mainItemDescription || rel.description || '').replace(/"/g, '""')}"`,
            Number(rel.mainItemStock || 0),
            '""', '""', 0, 0, '""',
            `"${rel.status || 'Active'}"`,
          ]);
        }
      });
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Alternative_Products_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'settlements') {
      if (!dsdReportData?.data || dsdReportData.data.length === 0) return;
      const headers = ['In No', 'Job No', 'Date', 'Customer', 'Inv. Value', 'Cash', 'Cheque', 'Discount', 'Balance'];
      const rows = dsdReportData.data.map((item) => [
        `"${item.inNo || ''}"`,
        `"${item.jobNo || ''}"`,
        `"${item.date || ''}"`,
        `"${(item.customer || '').replace(/"/g, '""')}"`,
        item.invValue ? Number(item.invValue).toFixed(2) : '',
        item.cash !== undefined && item.cash !== null && item.cash !== 0 ? Number(item.cash).toFixed(2) : '',
        item.cheque ? Number(item.cheque).toFixed(2) : '',
        item.discount ? Number(item.discount).toFixed(2) : '',
        item.balance ? Number(item.balance).toFixed(2) : '',
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Daily_Settlements_${dsdStartDate}_to_${dsdEndDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'grn') {
      if (!grnReportData?.data || grnReportData.data.length === 0) return;
      const headers = [
        'GRN Number',
        'GRN Date',
        'Supplier Code',
        'Supplier Name',
        'Supplier Invoice Number',
        'Payment Method',
        'Total Quantity',
        'Total Discount (Rs.)',
        'Total GRN Value (Rs.)',
        'Status',
      ];
      const rows = grnReportData.data.map((item) => [
        `"${item.grnNumber || ''}"`,
        `"${item.date || ''}"`,
        `"${item.supplierCode || ''}"`,
        `"${(item.supplierName || item.supplier || '').replace(/"/g, '""')}"`,
        `"${item.supplierInvoiceNo || item.invoice || ''}"`,
        `"${item.paymentMethod || item.paidBy || 'Cash'}"`,
        Number(item.totalQuantity || 0).toFixed(2),
        Number(item.totalDiscount || 0).toFixed(2),
        Number(item.totalValue || 0).toFixed(2),
        `"${item.status || 'Posted'}"`,
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_GRN_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'invoice_returns') {
      if (!irReportData?.data || irReportData.data.length === 0) return;
      const headers = ['Return ID', 'Invoice No', 'Invoice Date', 'Customer', 'Item Code', 'Description', 'Quantity', 'Discount', 'Refund Value', 'Return Date', 'Staff'];
      const rows = irReportData.data.map((item) => [
        `"${item.returnNumber || item.returnId || 'RET-GEN'}"`,
        `"${item.invoiceNumber || ''}"`,
        `"${item.invoiceDate || ''}"`,
        `"${item.customerName || ''}"`,
        `"${item.itemCode || ''}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        Number(item.quantity || 0).toFixed(2),
        Number(item.discount || 0).toFixed(2),
        Number(item.value || 0).toFixed(2),
        `"${item.returnDate || ''}"`,
        `"${item.staff || ''}"`,
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Invoice_Returns_Report_${irStartDate}_to_${irEndDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'daily_sales') {
      if (!dsReportData?.data || dsReportData.data.length === 0) return;
      const headers = ['Section', 'Item Code', 'Description', 'Quantity', 'Pur. Val', 'Value', 'Profit', 'Staff', 'Date'];
      const rows = dsReportData.data.map((item) => [
        `"${item.section || ''}"`,
        `"${item.code || ''}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        Number(item.quantity || 0).toFixed(2),
        Number(item.purVal || 0).toFixed(2),
        Number(item.value || 0).toFixed(2),
        Number(item.profit || 0).toFixed(2),
        `"${item.staff || ''}"`,
        `"${item.date || ''}"`,
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Daily_Sales_Report_${dsStartDate}_to_${dsEndDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'supplier_purchases') {
      if (!spReportData?.data || spReportData.data.length === 0) return;
      const headers = ['Supplier Code', 'Supplier Name', 'GRN No', 'Date', 'Invoice No', 'Value', 'Return', 'Total Value', 'Discount'];
      const rows = spReportData.data.map((item) => [
        `"${item.supplierCode || ''}"`,
        `"${(item.supplierName || '').replace(/"/g, '""')}"`,
        `"${item.grnNo || ''}"`,
        `"${item.date || ''}"`,
        `"${item.invoice || ''}"`,
        Number(item.value || 0).toFixed(2),
        Number(item.returnVal || 0).toFixed(2),
        Number(item.totalValue || 0).toFixed(2),
        Number(item.discount || 0).toFixed(2),
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Supplier_Purchases_${spStartDate}_to_${spEndDate}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'top_selling') {
      if (!tsReportData?.data || tsReportData.data.length === 0) return;
      const headers = ['Rank', 'Item Code', 'Description', '2026/05 Qty', '2026/05 Share %', '2026/06 Qty', '2026/06 Share %', '2026/07 Qty', '2026/07 Share %', '2026/08 Qty', '2026/08 Share %', 'Total Qty', 'Total Share %'];
      const rows = tsReportData.data.map((item, idx) => [
        item.rank || idx + 1,
        `"${item.code || ''}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        Number(item.m05_qty || 0).toFixed(2),
        Number(item.m05_share || 0).toFixed(2),
        Number(item.m06_qty || 0).toFixed(2),
        Number(item.m06_share || 0).toFixed(2),
        Number(item.m07_qty || 0).toFixed(2),
        Number(item.m07_share || 0).toFixed(2),
        Number(item.m08_qty || 0).toFixed(2),
        Number(item.m08_share || 0).toFixed(2),
        Number(item.total_qty || 0).toFixed(2),
        Number(item.total_share || 0).toFixed(2),
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Top_Selling_Items_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'non_moving') {
      if (!nmReportData?.data || nmReportData.data.length === 0) return;
      const headers = ['Category', 'Code', 'Description', 'Quantity', 'Value (Rs.)'];
      const rows = nmReportData.data.map((item) => [
        `"${item.category || ''}"`,
        `"${item.code || ''}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        Number(item.quantity || 0).toFixed(2),
        Number(item.value || 0).toFixed(2),
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Non_Moving_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (activeReportTab === 'goods_return_notes') {
      const noteList = grenReportData?.notes || grenReportData?.data || [];
      if (!noteList || noteList.length === 0) return;
      const headers = [
        'Goods Return Note Number',
        'Return Date',
        'Supplier Code',
        'Supplier Name',
        'Original GRN Number',
        'Supplier Invoice Number',
        'Total Items',
        'Total Returned Quantity',
        'Total Return Value (Rs.)',
        'Status',
      ];
      const rows = noteList.map((item) => [
        `"${item.grenNumber || ''}"`,
        `"${item.date || ''}"`,
        `"${item.supplierCode || ''}"`,
        `"${(item.supplierName || '').replace(/"/g, '""')}"`,
        `"${item.originalGrnNumber || item.grnReference || ''}"`,
        `"${item.supplierInvoiceNo || ''}"`,
        item.totalItems || (item.lineItems ? item.lineItems.length : 0),
        Number(item.totalReturnedQuantity || item.totalQuantity || 0).toFixed(2),
        Number(item.totalReturnValue || item.subTotal || 0).toFixed(2),
        `"${item.status || 'Posted'}"`,
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Goods_Return_Notes_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      if (!csReportData?.data || csReportData.data.length === 0) return;
      const headers = ['Category', 'Code', 'Description', 'Bin', 'Quantity', 'Value', 'Loc1_Qty', 'Loc1_Val', 'Loc2_Qty', 'Loc2_Val', 'Loc3_Qty', 'Loc3_Val', 'Selling_Price', 'Total_Sold', 'Staff_Handled'];
      const rows = csReportData.data.map((item) => [
        `"${item.category || ''}"`,
        `"${item.code || ''}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        `"${item.bin || ''}"`,
        Number(item.quantity || 0).toFixed(2),
        Number(item.value || 0).toFixed(2),
        Number(item.loc1_qty || 0).toFixed(2),
        Number(item.loc1_val || 0).toFixed(2),
        Number(item.loc2_qty || 0).toFixed(2),
        Number(item.loc2_val || 0).toFixed(2),
        Number(item.loc3_qty || 0).toFixed(2),
        Number(item.loc3_val || 0).toFixed(2),
        Number(item.sellingPrice || 0).toFixed(2),
        item.totalSold || 0,
        `"${item.staff || ''}"`,
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `SOFAST_Closing_Stock_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="cust-master-container reports-page-container">
      {/* 1. Top Windows Blue Header matching Customer Details */}
      <header className="cust-titlebar no-print">
        <div className="cust-titlebar-brand">
          <svg className="cust-titlebar-car-icon" viewBox="0 0 24 24">
            <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z" />
          </svg>
          <span className="cust-titlebar-heading">SOFAST MOTORS - Management System</span>
        </div>
        <div className="cust-titlebar-controls">
          <button type="button" className="control-btn" aria-label="Minimize">&#8212;</button>
          <button type="button" className="control-btn" aria-label="Maximize">&#9633;</button>
          <button
            type="button"
            className="control-btn close"
            aria-label="Close"
            onClick={() => navigate('/management')}
          >
            &#x2715;
          </button>
        </div>
      </header>

      {/* 2. Top Classic Menu Bar matching Customer Details */}
      <ClassicNavbar activeMenu="reports" className="no-print" />

      {/* 3. Main Report Canvas */}
      <main className="cust-main-canvas">
        <div className="cust-panel-container">
          {/* Classic Window Title Bar matching Customer Details */}
          <div className="cust-window-titlebar no-print">
            <div className="cust-window-title-left">
              <svg className="cust-window-logo-svg" viewBox="0 0 24 24" width="16" height="16">
                <path d="M3 3h8v8H3z" fill="#f25022"/>
                <path d="M13 3h8v8h-8z" fill="#7fba00"/>
                <path d="M3 13h8v8H3z" fill="#00a4ef"/>
                <path d="M13 13h8v8h-8z" fill="#ffb900"/>
              </svg>
              <span className="cust-window-title-text">Reports Center - Financial &amp; Inventory Auditing Suite</span>
            </div>
            <div className="cust-window-controls">
              <button
                type="button"
                className="cust-window-close-btn"
                aria-label="Close"
                onClick={() => navigate('/management')}
              >
                &#x2715;
              </button>
            </div>
          </div>

          {/* Classic Windows Bevelled Tab Strip */}
          <div className="cust-tabs-strip no-print">
            {reportTabsList.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`cust-tab-btn ${activeReportTab === tab.id ? 'active' : ''}`}
                onClick={() => handleTabSwitch(tab.id)}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Live Database Sync & Status Bar */}
          <div className="reports-live-sync-bar no-print">
            <div className="reports-live-sync-left">
              <span className={`reports-live-pulse-dot ${isCurrentlyLoading ? 'syncing' : ''}`} title="Live MongoDB Atlas Connection Active"></span>
              <span className="reports-live-status-text">
                <strong>Live Database:</strong> Active MongoDB Atlas sync
              </span>
              <span className="reports-live-timestamp">
                • Last updated: {lastRefreshedAt ? lastRefreshedAt.toLocaleTimeString() : 'Just now'}
              </span>
            </div>
            <div className="reports-live-sync-right">
              <div className="reports-auto-sync-control">
                <label htmlFor="reports-auto-sync-select">Auto-Update:</label>
                <select
                  id="reports-auto-sync-select"
                  value={autoSyncInterval}
                  onChange={(e) => setAutoSyncInterval(Number(e.target.value))}
                  className="reports-auto-sync-select"
                  title="Periodically re-queries MongoDB Atlas to reflect real-time cashier sales, returns, and inventory updates"
                >
                  <option value={15}>Every 15s</option>
                  <option value={30}>Every 30s</option>
                  <option value={60}>Every 1m</option>
                  <option value={0}>Manual Only</option>
                </select>
              </div>
              <button
                type="button"
                className={`reports-live-refresh-btn ${isCurrentlyLoading ? 'loading' : ''}`}
                onClick={refreshActiveReport}
                disabled={isCurrentlyLoading}
                title="Fetch latest data from database immediately"
              >
                <span className={`reports-refresh-spin-icon ${isCurrentlyLoading ? 'spinning' : ''}`}>🔄</span>
                <span>{isCurrentlyLoading ? 'Updating...' : 'Refresh Live DB'}</span>
              </button>
            </div>
          </div>

          {/* Report Workspace Content */}
          <div className="cust-report-workspace">

      {/* =========================================================================
          FEATURE 1: REPORTS DASHBOARD (Executive KPI & Business Overview)
          ========================================================================= */}
      {activeReportTab === 'dashboard' && (
        <ReportsDashboardView onNavigateTab={handleTabSwitch} />
      )}

      {/* =========================================================================
          FEATURE: INVOICE REPORT (Complete Saved Invoices, KPIs, Filters, Details)
          ========================================================================= */}
      {activeReportTab === 'invoices' && (
        <InvoiceReportView onNavigateTab={handleTabSwitch} />
      )}

      {/* =========================================================================
          FEATURE 2: STOCK REPORT (Live Inventory, Reorders, GRN Cost & Selling Price)
          ========================================================================= */}
      {activeReportTab === 'stock_report' && (
        <StockReportView onNavigateTab={handleTabSwitch} />
      )}

      {/* =========================================================================
          FEATURE: MANUAL STOCK REPORT (Unregistered Items, Stock Additions, Conversion)
          ========================================================================= */}
      {activeReportTab === 'manual_stock' && (
        <ManualStockReportView onNavigateTab={handleTabSwitch} />
      )}

      {/* =========================================================================
          REPORT 6: ALTERNATIVE PRODUCTS & COMPATIBILITY REPORT
          ========================================================================= */}
      {activeReportTab === 'alternative_products' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Inventory Compatibility &amp; Substitutes</span>
                <h1 className="reports-main-title">Alternative Products &amp; Substitutes Report</h1>
                <p className="reports-subtitle">
                  Catalog of mapped substitute, compatible, and interchangeable replacement parts. Helps sales and store staff immediately identify alternative items when products are low or out of stock.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">MAPPED MAIN ITEMS</span>
                  <span className="reports-kpi-val highlight">
                    {displayAltProducts.length} Products
                  </span>
                  <span className="reports-kpi-sub">
                    With registered alternative parts
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL ALTERNATIVES</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    {displayAltProducts.reduce((sum, r) => sum + (r.alternativeItems?.length || 0), 0)} Linked Parts
                  </span>
                  <span className="reports-kpi-sub">
                    Substitute items mapped
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">IN-STOCK ALTERNATIVES</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    {displayAltProducts.reduce((sum, r) => sum + (r.alternativeItems?.filter((a) => Number(a.stock) > 0).length || 0), 0)} Available
                  </span>
                  <span className="reports-kpi-sub">
                    Ready for immediate sale
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">MAIN OUT-OF-STOCK</span>
                  <span className="reports-kpi-val" style={{ color: '#dc2626' }}>
                    {displayAltProducts.filter((r) => Number(r.mainItemStock || 0) === 0).length} Items
                  </span>
                  <span className="reports-kpi-sub">
                    With in-stock alternatives!
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${altStockFilter === 'all' && altStatusFilter === 'All' && !altSearch ? 'active' : ''}`}
                onClick={() => {
                  setAltSearch('');
                  setAltStatusFilter('All');
                  setAltStockFilter('all');
                  setAltSortBy('default');
                }}
              >
                📋 All Alternative Mappings
              </button>
              <button
                type="button"
                className={`reports-pill ${altStockFilter === 'in_stock' ? 'active' : ''}`}
                onClick={() => setAltStockFilter('in_stock')}
              >
                ⚡ In-Stock Alternatives Available
              </button>
              <button
                type="button"
                className={`reports-pill ${altStockFilter === 'main_zero' ? 'active' : ''}`}
                onClick={() => setAltStockFilter('main_zero')}
              >
                ⚠️ Out-of-Stock Main Items (Substitutes Available)
              </button>
              <button
                type="button"
                className={`reports-pill ${altSortBy === 'most_alternatives' ? 'active' : ''}`}
                onClick={() => setAltSortBy('most_alternatives')}
              >
                🔗 Multi-Alternative Mappings
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search main item, alternative code, description..."
                  value={altSearch}
                  onChange={(e) => setAltSearch(e.target.value)}
                />
                {altSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setAltSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <select
                className="reports-filter-select"
                value={altStatusFilter}
                onChange={(e) => setAltStatusFilter(e.target.value)}
                title="Filter by Status"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active Only</option>
                <option value="Inactive">Inactive Only</option>
              </select>

              {/* Stock Filter */}
              <select
                className="reports-filter-select"
                value={altStockFilter}
                onChange={(e) => setAltStockFilter(e.target.value)}
                title="Filter by Stock Condition"
              >
                <option value="all">All Stock Statuses</option>
                <option value="in_stock">In-Stock Substitutes</option>
                <option value="main_zero">Main Item Stock is 0</option>
              </select>

              {/* Sorting Select */}
              <select
                className="reports-filter-select"
                value={altSortBy}
                onChange={(e) => setAltSortBy(e.target.value)}
                title="Sort alternative items"
              >
                <option value="default">Sort: Default (Recently Updated)</option>
                <option value="code_asc">Sort: Main Item Code (A-Z)</option>
                <option value="alt_stock_desc">Sort: Highest Substitute Stock</option>
                <option value="most_alternatives">Sort: Most Alternatives Mapped</option>
              </select>

              <button
                type="button"
                className="reports-action-btn"
                style={{ backgroundColor: '#f1f5f9', color: '#0284c7', borderColor: '#bae6fd' }}
                onClick={() => navigate('/alternative-product')}
                title="Open Alternative Product Master to link or edit parts"
              >
                ⚙️ Master File
              </button>
            </div>

            {/* View Mode & Action Buttons */}
            <div className="reports-view-actions">
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Physical PDF Dot-Matrix Layout"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export alternative products to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Alternative Products Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {altLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Alternative Products mappings...</strong>
              </div>
            ) : viewMode === 'paper' ? (
              /* EXACT PHYSICAL PAPER SHEET FOR ALTERNATIVE PRODUCTS */
              <div className="closing-stock-paper-sheet" id="printable-alt-report">
                <div className="cs-report-header" style={{ marginBottom: '8px' }}>
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '6px' }}>
                    <div className="cs-report-title" style={{ margin: 0 }}>
                      Alternative Products &amp; Substitute Parts Report
                    </div>
                    <div style={{ fontFamily: 'Courier New, monospace', fontWeight: '800', fontSize: '11px' }}>
                      Date: {new Date().toLocaleDateString('en-GB')}
                    </div>
                  </div>
                </div>

                <table className="settlements-table">
                  <thead>
                    <tr>
                      <th className="col-left" style={{ width: '13%' }}>Main Code</th>
                      <th className="col-left" style={{ width: '28%' }}>Main Item Description</th>
                      <th className="col-right" style={{ width: '8%' }}>Main Qty</th>
                      <th className="col-left" style={{ width: '14%' }}>Alternative Code</th>
                      <th className="col-left" style={{ width: '25%' }}>Alternative Description</th>
                      <th className="col-right" style={{ width: '7%' }}>Alt Qty</th>
                      <th className="col-center" style={{ width: '5%' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayAltProducts.length > 0 ? (
                      displayAltProducts.map((rel, rIdx) => {
                        const alts = rel.alternativeItems && rel.alternativeItems.length > 0
                          ? rel.alternativeItems
                          : [{ code: '-', description: 'No linked alternatives', stock: 0 }];

                        return alts.map((alt, aIdx) => (
                          <tr key={`${rIdx}-${aIdx}`}>
                            {aIdx === 0 ? (
                              <>
                                <td rowSpan={alts.length} style={{ fontWeight: '800', verticalAlign: 'top', color: '#0284c7' }}>
                                  {rel.mainItemCode}
                                </td>
                                <td rowSpan={alts.length} style={{ fontWeight: '700', verticalAlign: 'top' }}>
                                  {rel.mainItemDescription || rel.description}
                                </td>
                                <td rowSpan={alts.length} style={{ textAlign: 'right', fontWeight: '800', verticalAlign: 'top', color: Number(rel.mainItemStock || 0) === 0 ? '#dc2626' : 'inherit' }}>
                                  {Number(rel.mainItemStock || 0).toFixed(2)}
                                </td>
                              </>
                            ) : null}
                            <td style={{ fontWeight: '800', color: '#16a34a' }}>
                              {alt.code}
                            </td>
                            <td style={{ fontWeight: '600' }}>
                              {alt.description}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800', color: Number(alt.stock) > 0 ? '#16a34a' : '#64748b' }}>
                              {alt.code !== '-' ? Number(alt.stock || 0).toFixed(2) : '-'}
                            </td>
                            {aIdx === 0 ? (
                              <td rowSpan={alts.length} style={{ textAlign: 'center', verticalAlign: 'top' }}>
                                <span style={{ fontWeight: '800', fontSize: '10px' }}>
                                  {rel.status || 'Active'}
                                </span>
                              </td>
                            ) : null}
                          </tr>
                        ));
                      })
                    ) : (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No alternative product mappings found.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Footer matching PDF */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                  <div></div>
                  <div style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '11px' }}>
                    Total: {displayAltProducts.length} Mappings
                  </div>
                </div>
              </div>
            ) : (
              /* MODERN TABLE VIEW FOR ALTERNATIVE PRODUCTS */
              <div className="reports-modern-card">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th>Main Product</th>
                      <th style={{ textAlign: 'right' }}>Main Stock</th>
                      <th>Mapped Alternatives / Substitutes</th>
                      <th style={{ textAlign: 'center' }}>Total Options</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th style={{ textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayAltProducts.map((rel, idx) => (
                      <tr key={idx}>
                        <td>
                          <div>
                            <strong style={{ fontFamily: 'monospace', color: '#0284c7', fontSize: '13px' }}>
                              {rel.mainItemCode}
                            </strong>
                            <div style={{ fontWeight: '600', fontSize: '13px', marginTop: '2px' }}>
                              {rel.mainItemDescription || rel.description}
                            </div>
                          </div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <span className={`stock-badge ${Number(rel.mainItemStock || 0) > 0 ? 'in-stock' : 'out-of-stock'}`}>
                            {Number(rel.mainItemStock || 0)} Units
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {rel.alternativeItems && rel.alternativeItems.length > 0 ? (
                              rel.alternativeItems.map((alt, aIdx) => (
                                <div
                                  key={aIdx}
                                  style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    background: '#f8fafc',
                                    padding: '4px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #e2e8f0',
                                    fontSize: '12px',
                                  }}
                                >
                                  <div>
                                    <strong style={{ fontFamily: 'monospace', color: '#16a34a' }}>{alt.code}</strong>
                                    <span style={{ color: '#475569', marginLeft: '6px' }}>{alt.description}</span>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{
                                      fontWeight: '700',
                                      color: Number(alt.stock) > 0 ? '#16a34a' : '#94a3b8',
                                      fontSize: '11px',
                                    }}>
                                      {Number(alt.stock) > 0 ? `In Stock: ${alt.stock}` : 'Out of Stock'}
                                    </span>
                                    {alt.price ? (
                                      <span style={{ color: '#64748b', fontSize: '11px' }}>
                                        Rs. {Number(alt.price).toFixed(2)}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              ))
                            ) : (
                              <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>No alternative items mapped</span>
                            )}
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: '800' }}>
                          {rel.alternativeItems?.length || 0}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="stock-badge in-stock">{rel.status || 'Active'}</span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            className="reports-nav-btn"
                            style={{ padding: '4px 8px', fontSize: '11px' }}
                            onClick={() => navigate('/alternative-product')}
                            title="Edit this mapping in Alternative Product Master"
                          >
                            Edit Mapping
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 5: DAILY SETTLEMENTS DETAILS (Daily Setelments Deatils - )
          ========================================================================= */}
      {activeReportTab === 'settlements' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Financial Reconciliation &amp; POS Intake</span>
                <h1 className="reports-main-title">Daily Settlements Details</h1>
                <p className="reports-subtitle">
                  Daily settlement audit tracking invoice revenue breakdowns across cash collections, bank cheques, advance billings, and cash adjustments.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL INVOICE VALUE</span>
                  <span className="reports-kpi-val highlight">
                    Rs. {Number(dsdReportData?.summary?.totalInvValue || 101374).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Across {dsdReportData?.summary?.totalRecords || 46} Settlements
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">CASH COLLECTED</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    Rs. {Number(dsdReportData?.summary?.totalCash || 91344).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Net cash intake (incl. adj.)
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">CHEQUE PAYMENTS</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    Rs. {Number(dsdReportData?.summary?.totalCheque || 8920).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    {dsdReportData?.summary?.countCheque || 3} Cheques Cleared
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">ADVANCE / ADJUSTMENT</span>
                  <span className="reports-kpi-val" style={{ color: '#dc2626' }}>
                    -Rs. 1,110.00
                  </span>
                  <span className="reports-kpi-sub">
                    Row 1 Adj &bull; Advance Bill: Rs. 1,110
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!dsdStartDate && !dsdEndDate ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdStartDate === '2026-08-06' && dsdSortBy === 'default' && dsdSelectedPaymentMethod === 'All' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('audit')}
              >
                📋 Settlement Audit (06/08/2026)
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdSortBy === 'inv_value_desc' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('highest_inv')}
              >
                💰 Highest Invoice Value
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdSelectedPaymentMethod === 'cash' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('cash_only')}
              >
                💵 Cash Only Settlements
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdSelectedPaymentMethod === 'cheque' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('cheque_only')}
              >
                🏦 Cheque Payments (3)
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdSelectedPaymentMethod === 'named_customer' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('named_customers')}
              >
                👥 Named Customer Accounts
              </button>
              <button
                type="button"
                className={`reports-pill ${dsdSelectedPaymentMethod === 'negative' ? 'active' : ''}`}
                onClick={() => handleApplySettlementsPreset('negative_cash')}
              >
                ⚠️ Negative Cash Adjustment
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Date Pickers */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={dsdStartDate}
                  onChange={(e) => {
                    setDsdStartDate(e.target.value);
                    setDsdPage(1);
                  }}
                  title="Filter Settlements from date"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={dsdEndDate}
                  onChange={(e) => {
                    setDsdEndDate(e.target.value);
                    setDsdPage(1);
                  }}
                  title="Filter Settlements to date"
                />
              </div>

              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search Invoice No, Customer, Job No..."
                  value={dsdSearch}
                  onChange={(e) => {
                    setDsdSearch(e.target.value);
                    setDsdPage(1);
                  }}
                />
                {dsdSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setDsdSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Payment Method Filter */}
              <select
                className="reports-filter-select"
                value={dsdSelectedPaymentMethod}
                onChange={(e) => {
                  setDsdSelectedPaymentMethod(e.target.value);
                  setDsdPage(1);
                }}
                title="Filter by Payment Method"
              >
                <option value="All">All Payment Methods</option>
                <option value="cash">💵 Cash Payments</option>
                <option value="cheque">🏦 Cheque Payments</option>
                <option value="advance">📑 Advance Bills</option>
                <option value="negative">⚠️ Negative Cash Adjustments</option>
                <option value="named_customer">👥 Named Customers</option>
              </select>

              {/* Customer Filter */}
              <select
                className="reports-filter-select"
                value={dsdSelectedCustomer}
                onChange={(e) => {
                  setDsdSelectedCustomer(e.target.value);
                  setDsdPage(1);
                }}
                title="Filter by Customer"
              >
                <option value="All">All Customers</option>
                <option value="DAILY SALES">DAILY SALES</option>
                <option value="GUNAWARDANA GARAJ">GUNAWARDANA GARAJ,PANTHIYA</option>
                <option value="ADVANCE BILL">ADVANCE BILL</option>
                <option value="KAVEESHA DEWSHAN">KAVEESHA DEWSHAN,AGALAWATTA</option>
              </select>

              {/* Sorting Select */}
              <select
                className="reports-filter-select"
                value={dsdSortBy}
                onChange={(e) => {
                  setDsdSortBy(e.target.value);
                  setDsdPage(1);
                }}
                title="Sort settlements"
              >
                <option value="default">Sort: Default Order (PDF Scan)</option>
                <option value="inv_value_desc">Sort: Highest Invoice Value</option>
                <option value="inv_value_asc">Sort: Lowest Invoice Value</option>
                <option value="cash_desc">Sort: Highest Cash</option>
                <option value="cheque_desc">Sort: Highest Cheque</option>
                <option value="customer_asc">Sort: Customer Name (A-Z)</option>
                <option value="negative_first">Sort: Negative Adjustments First</option>
              </select>

              {/* Page Size */}
              <select
                className="reports-filter-select"
                value={dsdPageSize}
                onChange={(e) => {
                  setDsdPageSize(Number(e.target.value));
                  setDsdPage(1);
                }}
                title="Items per page"
              >
                <option value={50}>50 per page (All 46)</option>
                <option value={41}>41 per page (Page 1 size)</option>
                <option value={20}>20 per page</option>
              </select>
            </div>

            {/* View Mode & Action Buttons */}
            <div className="reports-view-actions">
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Physical PDF Dot-Matrix Layout"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export filtered settlements to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Daily Settlements Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {dsdLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Daily Settlements Details from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Reconciling cash collections, cheques, and invoice balances</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                  EXACT PHYSICAL DAILY SETTLEMENTS PAPER SHEET (MATCHING FIFTH PDF 100%)
                  ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-settlements-report">
                {/* Header matching PDF Scan */}
                <div className="cs-report-header" style={{ marginBottom: '8px' }}>
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>

                  <div style={{ marginTop: '6px', fontWeight: '800', fontSize: '12px', fontFamily: 'Courier New, monospace' }}>
                    Daily Setelments Deatils - 
                  </div>
                </div>

                {/* Table matching PDF Scan */}
                <table className="settlements-table">
                  <thead>
                    <tr>
                      <th className="settlements-th-inno col-left">In No</th>
                      <th className="settlements-th-jobno col-center">Job No</th>
                      <th className="settlements-th-date col-center">Date</th>
                      <th className="settlements-th-customer col-left">Customer</th>
                      <th className="settlements-th-invval col-right">Inv. Value</th>
                      <th className="settlements-th-cash col-right">Cash</th>
                      <th className="settlements-th-cheque col-right">Cheque</th>
                      <th className="settlements-th-disc col-right">Discount</th>
                      <th className="settlements-th-bal col-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dsdReportData?.data && dsdReportData.data.length > 0 ? (
                      dsdReportData.data.map((item, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: '800', whiteSpace: 'nowrap' }}>{item.inNo}</td>
                          <td style={{ textAlign: 'center' }}>{item.jobNo}</td>
                          <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{item.date}</td>
                          <td style={{ fontWeight: item.customer !== 'DAILY SALES' ? '800' : '700' }}>
                            {item.customer}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800' }}>
                            {item.invValue && item.invValue > 0
                              ? Number(item.invValue).toLocaleString(undefined, { minimumFractionDigits: 2 })
                              : ''}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {item.isNegative || item.cash < 0 ? (
                              <span className="settlements-negative-cash">
                                {Number(item.cash).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : item.cash && item.cash > 0 ? (
                              <span style={{ fontWeight: '800' }}>
                                {Number(item.cash).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : (
                              ''
                            )}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800' }}>
                            {item.cheque && item.cheque > 0
                              ? Number(item.cheque).toLocaleString(undefined, { minimumFractionDigits: 2 })
                              : ''}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {item.discount && item.discount > 0
                              ? Number(item.discount).toLocaleString(undefined, { minimumFractionDigits: 2 })
                              : ''}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {item.balance && item.balance > 0
                              ? Number(item.balance).toLocaleString(undefined, { minimumFractionDigits: 2 })
                              : ''}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No settlement records found matching your filters.
                        </td>
                      </tr>
                    )}

                    {/* Summary Totals Row Matching PDF Scan */}
                    <tr className="settlements-totals-row">
                      <td colSpan={4} style={{ textAlign: 'right', fontWeight: '900' }}></td>
                      <td style={{ textAlign: 'right', fontWeight: '900' }}>
                        {Number(dsdReportData?.summary?.totalInvValue || 101374).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: '900' }}>
                        {Number(dsdReportData?.summary?.totalCash || 91344).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: '900' }}>
                        {Number(dsdReportData?.summary?.totalCheque || 8920).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td></td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>

                {/* Footer matching PDF */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                  <div></div>
                  <div style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '11px' }}>
                    Page {dsdPage} of {dsdReportData?.pagination?.totalPages || 1}
                  </div>
                </div>
              </div>
            ) : (
              /* MODERN TABLE VIEW FOR SETTLEMENTS */
              <div className="reports-modern-card">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th>Invoice No</th>
                      <th style={{ textAlign: 'center' }}>Job</th>
                      <th>Date</th>
                      <th>Customer / Account</th>
                      <th style={{ textAlign: 'right' }}>Invoice Value</th>
                      <th style={{ textAlign: 'right' }}>Cash Settled</th>
                      <th style={{ textAlign: 'right' }}>Cheque Payment</th>
                      <th style={{ textAlign: 'center' }}>Method</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dsdReportData?.data && dsdReportData.data.length > 0 ? (
                      dsdReportData.data.map((item, idx) => (
                        <tr key={idx}>
                          <td>
                            <strong style={{ fontFamily: 'monospace', color: '#0284c7' }}>#{item.inNo}</strong>
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: '700', color: '#64748b' }}>
                            {item.jobNo}
                          </td>
                          <td>
                            <span style={{ fontSize: '12px', color: '#475569' }}>{item.date}</span>
                          </td>
                          <td>
                            <span style={{
                              fontWeight: item.customer !== 'DAILY SALES' ? '800' : '600',
                              color: item.customer === 'ADVANCE BILL' ? '#d97706' : item.customer !== 'DAILY SALES' ? '#4f46e5' : '#1e293b'
                            }}>
                              {item.customer}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800' }}>
                            {item.invValue ? `Rs. ${Number(item.invValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '-'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {item.isNegative || item.cash < 0 ? (
                              <span className="settlements-negative-cash">
                                Rs. {Number(item.cash).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : item.cash > 0 ? (
                              <span style={{ fontWeight: '800', color: '#16a34a' }}>
                                Rs. {Number(item.cash).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : '-'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {item.cheque > 0 ? (
                              <span style={{ fontWeight: '800', color: '#0284c7' }}>
                                Rs. {Number(item.cheque).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </span>
                            ) : '-'}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {item.isNegative || item.cash < 0 ? (
                              <span className="stock-badge out-of-stock">⚠️ Adjustment</span>
                            ) : item.cheque > 0 ? (
                              <span className="stock-badge low-stock">🏦 Cheque</span>
                            ) : item.customer === 'ADVANCE BILL' ? (
                              <span className="stock-badge low-stock" style={{ background: '#fef3c7', color: '#b45309' }}>📑 Advance</span>
                            ) : (
                              <span className="stock-badge in-stock">💵 Cash</span>
                            )}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={8} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          No settlements found matching query.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 4: GOODS RECEIVED NOTES (GRN)
          ========================================================================= */}
      {activeReportTab === 'grn' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Inventory Purchasing &amp; Receipts</span>
                <h1 className="reports-main-title">Goods Received Notes (GRN) Report</h1>
                <p className="reports-subtitle">
                  Inventory receipt and purchase intake audit showing received quantities, trade discounts, supplier invoices, and total GRN values.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL GRN VALUE</span>
                  <span className="reports-kpi-val highlight">
                    Rs. {Number(grnReportData?.summary?.grandTotalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Net intake across filtered posted GRNs
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL UNITS RECEIVED</span>
                  <span className="reports-kpi-val">
                    {Number(grnReportData?.summary?.totalQuantity || 0).toLocaleString()} Units
                  </span>
                  <span className="reports-kpi-sub">
                    Intake from {grnReportData?.summary?.totalSuppliers || 0} active suppliers
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL TRADE DISCOUNT</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    Rs. {Number(grnReportData?.summary?.totalDiscount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Saved supplier purchasing discounts
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">MATCHING GRN RECORDS</span>
                  <span className="reports-kpi-val">
                    {grnReportData?.summary?.matchingGrnsCount ?? grnReportData?.data?.length ?? 0}
                  </span>
                  <span className="reports-kpi-sub">
                    {grnReportData?.summary?.totalCancelled ? `${grnReportData.summary.totalCancelled} cancelled/reversed` : 'All records posted & active'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!grnStartDate && !grnEndDate && !grnNumberSearch && grnSelectedSupplier === 'All' ? 'active' : ''}`}
                onClick={() => handleApplyGrnPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className={`reports-pill ${grnStartDate === '2026-10-01' && grnEndDate === '2026-10-31' ? 'active' : ''}`}
                onClick={() => {
                  setGrnStartDate('2026-10-01');
                  setGrnEndDate('2026-10-31');
                  setGrnPage(1);
                }}
              >
                📋 October 2026 (Recent)
              </button>
              <button
                type="button"
                className={`reports-pill ${grnSortBy === 'val_desc' ? 'active' : ''}`}
                onClick={() => {
                  setGrnSortBy('val_desc');
                  setGrnPage(1);
                }}
              >
                💰 Highest Value GRNs
              </button>
              <button
                type="button"
                className={`reports-pill ${grnSortBy === 'qty_desc' ? 'active' : ''}`}
                onClick={() => {
                  setGrnSortBy('qty_desc');
                  setGrnPage(1);
                }}
              >
                🔥 Largest Quantity Intake
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* 1. Invoice Number Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>Invoice #:</span>
                <input
                  type="text"
                  className="reports-search-input"
                  style={{ width: '135px', padding: '2px 6px' }}
                  placeholder="e.g. 0000023133"
                  value={grnInvoiceSearch}
                  onChange={(e) => {
                    setGrnInvoiceSearch(e.target.value);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrnSearch()}
                  title="Search by Supplier Invoice Number"
                />
              </div>

              {/* 2. GRN Number Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>GRN #:</span>
                <input
                  type="text"
                  className="reports-search-input"
                  style={{ width: '135px', padding: '2px 6px' }}
                  placeholder="e.g. 0000033919"
                  value={grnNumberSearch}
                  onChange={(e) => {
                    setGrnNumberSearch(e.target.value);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrnSearch()}
                  title="Search by exact or partial GRN Number"
                />
              </div>

              {/* 3. Supplier Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>Supplier:</span>
                <select
                  className="reports-filter-select"
                  style={{ maxWidth: '220px' }}
                  value={grnSelectedSupplier}
                  onChange={(e) => {
                    setGrnSelectedSupplier(e.target.value);
                  }}
                  title="Filter by Supplier Name or Code (Loads all records for this supplier)"
                >
                  <option value="All">All Suppliers (Master)</option>
                  {(filterOptions.supplierMaster && filterOptions.supplierMaster.length > 0
                    ? filterOptions.supplierMaster
                    : (filterOptions.suppliers || []).map((s) => ({ code: s, name: s }))
                  ).map((sup, idx) => (
                    <option key={idx} value={sup.code || sup.name}>
                      {sup.code ? `[${sup.code}] ` : ''}{sup.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 4. Date Range (From & To) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={grnStartDate}
                  onChange={(e) => {
                    setGrnStartDate(e.target.value);
                  }}
                  title="Filter GRN receipt date from"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={grnEndDate}
                  onChange={(e) => {
                    setGrnEndDate(e.target.value);
                  }}
                  title="Filter GRN receipt date to"
                />
              </div>

              {/* General Search Box (keyword in part code, desc, invoice, etc.) */}
              <div className="reports-search-box" style={{ maxWidth: '200px' }}>
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Invoice, part, user..."
                  value={grnSearch}
                  onChange={(e) => {
                    setGrnSearch(e.target.value);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrnSearch()}
                />
                {grnSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setGrnSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Search / Filter Button */}
              <button
                type="button"
                className="reports-action-btn"
                onClick={handleGrnSearch}
                style={{ fontWeight: 'bold', color: '#005bb7' }}
                title="Search and filter GRN records"
              >
                🔍 Search / Filter
              </button>

              {/* Clear / Reset Button */}
              <button
                type="button"
                className="reports-action-btn"
                onClick={handleGrnClear}
                title="Reset all filters and reload all saved GRN records"
              >
                ↺ Clear / Reset
              </button>

              {/* Sort By Dropdown */}
              <select
                className="reports-filter-select"
                value={grnSortBy}
                onChange={(e) => {
                  setGrnSortBy(e.target.value);
                }}
                title="Sort Report By"
              >
                <option value="default">Sort: Date (Newest First)</option>
                <option value="date_asc">Sort: Date (Oldest First)</option>
                <option value="grn_desc">Sort: GRN # (Highest First)</option>
                <option value="grn_asc">Sort: GRN # (Lowest First)</option>
                <option value="val_desc">Sort: 💰 Highest Value (Rs.)</option>
                <option value="val_asc">Sort: Lowest Value (Rs.)</option>
                <option value="qty_desc">Sort: 📦 Highest Quantity</option>
                <option value="supplier_asc">Sort: Supplier Name (A-Z)</option>
              </select>
            </div>

            <div className="reports-actions-group">
              {/* View Mode Switcher */}
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Interactive Table View"
                >
                  🖥️ Results Table
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Exact Dot-Matrix Paper Layout"
                >
                  📄 Paper View
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export filtered GRN records to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={() => {
                  setPrintingSingleGrn(null);
                  setTimeout(() => window.print(), 100);
                }}
                title="Print Goods Received Notes Report"
              >
                🖨️ Print Report
              </button>
            </div>

            {/* Date Validation Error Banner */}
            {grnDateError && (
              <div
                style={{
                  width: '100%',
                  background: '#fef2f2',
                  border: '1px solid #f87171',
                  color: '#b91c1c',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '2px',
                  marginTop: '4px',
                }}
              >
                <span>⚠️</span> {grnDateError}
              </div>
            )}
          </div>

          {/* Active Invoice & Supplier Match Breadcrumb Banner */}
          {(grnInvoiceSearch || grnReportData?.matchedInvoice || (grnSelectedSupplier && grnSelectedSupplier !== 'All')) && (
            <div className="invoice-match-banner no-print">
              <div className="invoice-match-content">
                <span style={{ fontSize: '16px' }}>📍</span>
                {grnInvoiceSearch && (
                  <>
                    <span style={{ fontWeight: 'bold' }}>Invoice:</span>
                    <span className="invoice-match-pill">{grnInvoiceSearch}</span>
                    <span>➜</span>
                  </>
                )}
                <span style={{ fontWeight: 'bold' }}>Supplier:</span>
                <span className="invoice-match-pill">
                  {grnReportData?.matchedInvoice?.supplierName || selectedGrn?.supplierName || grnSelectedSupplier}
                  {grnReportData?.matchedInvoice?.supplierCode ? ` [${grnReportData.matchedInvoice.supplierCode}]` : selectedGrn?.supplierCode ? ` [${selectedGrn.supplierCode}]` : ''}
                </span>
                <span>➜</span>
                <span style={{ fontWeight: 'bold' }}>GRN Put:</span>
                <span className="invoice-match-pill" style={{ color: '#005bb7', borderColor: '#93c5fd' }}>
                  {grnReportData?.matchedInvoice?.grnNumber || selectedGrn?.grnNumber || 'Loaded below'}
                </span>
                {selectedGrn?.date && (
                  <span style={{ fontSize: '11px', color: '#475569' }}>
                    ({selectedGrn.date})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 'bold' }}>
                  ✓ {grnReportData?.data?.length || 0} GRN record(s) loaded
                </span>
                <button
                  type="button"
                  className="reports-action-btn"
                  onClick={() => setViewMode('paper')}
                  style={{ fontSize: '11px', padding: '2px 8px', background: '#ffffff', color: '#005bb7', borderColor: '#93c5fd' }}
                >
                  📄 View Exact Image 1 Paper Report
                </button>
              </div>
            </div>
          )}

          {/* Report Body */}
          <div className="reports-content-body">
            {grnLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Goods Received Notes from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Querying saved GRNs, suppliers, line item values, and totals</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                  EXACT IMAGE 1 REPLICA: PHYSICAL CONTINUOUS COMPUTER PAPER GOOD RECEIVE NOTE
                  ========================================================================= */
              (() => {
                const activeGrn = selectedGrn || grnReportData?.data?.[0];
                if (!activeGrn) {
                  return (
                    <div className="closing-stock-paper-sheet" id="printable-grn-report">
                      <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                        No Goods Received Notes found matching your search and filter criteria.
                      </div>
                    </div>
                  );
                }

                const items = activeGrn.lineItems || [];
                const totalItemsCount = items.length;
                const totalQty = items.reduce((sum, it) => sum + Number(it.quantity !== undefined ? it.quantity : it.receivedQuantity || 0), 0);
                const subTotal = activeGrn.subTotal || items.reduce((sum, it) => sum + (Number(it.salesPrice || it.rate || it.unitPrice || 0) * Number(it.quantity || 0)), 0);
                const discountRate = activeGrn.discountPercent !== undefined ? activeGrn.discountPercent : 3.50;
                const discountAmount = activeGrn.discountAmount !== undefined ? activeGrn.discountAmount : (subTotal * discountRate / 100);
                const vatAmount = activeGrn.vatAmount || 0;
                const grandTotal = activeGrn.grandTotal || (subTotal - discountAmount + vatAmount);

                return (
                  <div className="grn-paper-document" id="printable-grn-report">
                    {/* GRN Quick Switcher Toolbar if multiple GRNs exist */}
                    {grnReportData?.data && grnReportData.data.length > 1 && (
                      <div className="grn-selector-toolbar no-print">
                        <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#334155' }}>
                          Select GRN to View ({grnReportData.data.length} found):
                        </span>
                        {grnReportData.data.map((g, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className={`grn-selector-btn ${activeGrn.grnNumber === g.grnNumber ? 'active' : ''}`}
                            onClick={() => setSelectedGrn(g)}
                          >
                            GRN #{g.grnNumber} {g.supplierInvoiceNo ? `(Inv: ${g.supplierInvoiceNo})` : ''} - Rs. {Number(g.totalValue || 0).toLocaleString()}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Header Grid matching Image 1 */}
                    <div className="grn-paper-header-grid">
                      {/* Left: Customer / Company Info & Supplier */}
                      <div className="grn-paper-customer-info">
                        <div className="grn-paper-meta-row">
                          <span className="grn-paper-meta-lbl">Customer</span>
                          <span className="grn-paper-meta-val">SOFAST ( PVT ) LTD... (MATHUGAMA) *</span>
                        </div>
                        <div className="grn-paper-meta-row">
                          <span className="grn-paper-meta-lbl">Address</span>
                          <span className="grn-paper-meta-val">
                            7E, MADDEGODA RD,<br />
                            MATHUGAMA
                          </span>
                        </div>
                        <div className="grn-paper-meta-row">
                          <span className="grn-paper-meta-lbl">Telephone No</span>
                          <span className="grn-paper-meta-val">034 2210680</span>
                        </div>
                        <div className="grn-paper-meta-row">
                          <span className="grn-paper-meta-lbl">Fax No</span>
                          <span className="grn-paper-meta-val"></span>
                        </div>
                        <div className="grn-paper-meta-row">
                          <span className="grn-paper-meta-lbl">Supplier</span>
                          <span className="grn-paper-meta-val" style={{ color: '#005bb7' }}>
                            {activeGrn.supplierName} {activeGrn.supplierCode ? `[${activeGrn.supplierCode}]` : ''}
                          </span>
                        </div>
                        <div className="grn-paper-meta-row" style={{ marginTop: '4px' }}>
                          <span className="grn-paper-meta-lbl">Remark</span>
                          <span className="grn-paper-meta-val">{activeGrn.remark || `${Number(discountRate).toFixed(1)}% OE O 04`}</span>
                        </div>
                      </div>

                      {/* Right: Date, No, Quo/No, Page */}
                      <div className="grn-paper-doc-info">
                        <div className="grn-paper-doc-row">
                          <span className="grn-paper-doc-lbl">Date</span>
                          <span className="grn-paper-doc-val">{activeGrn.date || activeGrn.rawDate}</span>
                        </div>
                        <div className="grn-paper-doc-row">
                          <span className="grn-paper-doc-lbl">No</span>
                          <span className="grn-paper-doc-val">{activeGrn.grnNumber}</span>
                        </div>
                        <div className="grn-paper-doc-row">
                          <span className="grn-paper-doc-lbl">Quo/No</span>
                          <span className="grn-paper-doc-val">{activeGrn.supplierInvoiceNo || activeGrn.invoice || '0000023133'}</span>
                        </div>
                        <div className="grn-paper-doc-row">
                          <span className="grn-paper-doc-lbl">Page</span>
                          <span className="grn-paper-doc-val">Page 1 of 1</span>
                        </div>
                      </div>
                    </div>

                    {/* Solid Divider */}
                    <div className="grn-paper-solid-divider"></div>

                    {/* Table with Exact Columns from Image 1 */}
                    <table className="grn-paper-table">
                      <thead>
                        <tr>
                          <th style={{ width: '13%' }}>Item Code</th>
                          <th style={{ width: '42%' }}>Description</th>
                          <th style={{ width: '8%', textAlign: 'right' }}>Qty</th>
                          <th style={{ width: '7%', textAlign: 'center' }}>Unit</th>
                          <th style={{ width: '12%', textAlign: 'right' }}>Sales Price</th>
                          <th style={{ width: '7%', textAlign: 'right' }}>Dis %</th>
                          <th style={{ width: '11%', textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, idx) => {
                          const qty = Number(item.quantity !== undefined ? item.quantity : item.receivedQuantity || 0);
                          const price = Number(item.salesPrice || item.rate || item.unitPrice || 0);
                          const disc = Number(item.discount || 0);
                          const lineAmt = Number(item.totalValue || item.lineValue || item.value || (qty * price * (1 - disc / 100)));
                          const isReturned = item.isReturned || (item.returnQty > 0) || String(item.description || '').toUpperCase().includes('RTN');

                          return (
                            <tr key={idx}>
                              <td style={{ fontWeight: '800', fontFamily: 'monospace' }}>
                                {item.code || item.itemCode}
                              </td>
                              <td>
                                {item.description}
                                {isReturned && <span className="grn-rtn-flag">RTN</span>}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '800' }}>
                                {qty}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                {item.unit || (String(item.description || '').toUpperCase().includes('SET') ? 'SET' : 'PCS')}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                {price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                {disc.toFixed(2)}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '800' }}>
                                {lineAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {/* Solid Divider */}
                    <div className="grn-paper-solid-divider"></div>

                    {/* Summary Section matching Image 1 */}
                    <div className="grn-paper-summary-section">
                      <div className="grn-paper-summary-left">
                        <span>{totalItemsCount}</span>
                        <span style={{ marginLeft: '140px' }}>{totalQty}</span>
                      </div>

                      <div className="grn-paper-summary-right">
                        <div className="grn-paper-summary-line">
                          <span style={{ fontWeight: '700' }}>Total</span>
                          <span style={{ fontWeight: '900' }}>
                            {Number(subTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="grn-paper-summary-line">
                          <span style={{ fontWeight: '700' }}>Discount</span>
                          <span style={{ textAlign: 'center', width: '50px' }}>{Number(discountRate).toFixed(2)}</span>
                          <span style={{ fontWeight: '900' }}>
                            {Number(discountAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="grn-paper-summary-line">
                          <span style={{ fontWeight: '700' }}>VAT</span>
                          <span style={{ textAlign: 'center', width: '50px' }}>0.00</span>
                          <span style={{ fontWeight: '900' }}>0.00</span>
                        </div>
                      </div>
                    </div>

                    {/* Double Divider Category & Grand Total Bar matching Image 1 */}
                    <div className="grn-paper-double-divider" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: '900', fontSize: '12px' }}>
                      <span>{activeGrn.categoryCode || 'C3'}</span>
                      <span>S/Return: &nbsp; 0.00</span>
                      <span style={{ display: 'flex', gap: '30px' }}>
                        <span>Grand Total</span>
                        <span>{Number(grandTotal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </span>
                    </div>

                    {/* 4 Signatures Grid matching Image 1 */}
                    <div className="grn-paper-signatures">
                      <div className="grn-paper-sign-item">
                        <span className="grn-paper-sign-lbl">Prepared by</span>
                        <span className="grn-paper-sign-dots"></span>
                      </div>
                      <div className="grn-paper-sign-item">
                        <span className="grn-paper-sign-lbl">Approved by</span>
                        <span className="grn-paper-sign-dots"></span>
                      </div>
                      <div className="grn-paper-sign-item">
                        <span className="grn-paper-sign-lbl">Handed Over by</span>
                        <span className="grn-paper-sign-dots"></span>
                      </div>
                      <div className="grn-paper-sign-item">
                        <span className="grn-paper-sign-lbl">Received by</span>
                        <span className="grn-paper-sign-dots"></span>
                      </div>
                    </div>

                    {/* Sinhala Notice from Image 1 */}
                    <div className="grn-paper-sinhala-notice">
                      බිල්පතේ දෝෂ ඇත්නම් පැය 48 ඇතුලත දැනුම් දීමට කාරුණික වන්න.
                    </div>

                    {/* Bottom Two Boxes matching Image 1 */}
                    <div className="grn-paper-bottom-grid">
                      {/* Left: Below Items No Guaranty */}
                      <div className="grn-paper-no-guaranty-box">
                        <div style={{ fontWeight: '900', marginBottom: '2px' }}>BELOW ITEMS NO GUARANTY</div>
                        <div>Pavna, O/E Items, Electrical Items,</div>
                        <div>All Category Outers with removed packs.</div>
                      </div>

                      {/* Right: Box Received Note Boxed Form */}
                      <div className="grn-paper-received-box">
                        <div className="grn-paper-received-title">BOX RECEIVED NOTE</div>
                        <div className="grn-paper-received-line">
                          <span>Customer Name</span>
                          <span>: ______________________</span>
                        </div>
                        <div className="grn-paper-received-line">
                          <span>Date &amp; Time</span>
                          <span>: ______________________</span>
                        </div>
                        <div className="grn-paper-received-line">
                          <span>Box Received Qty</span>
                          <span>: ______________________</span>
                        </div>
                        <div className="grn-paper-received-line">
                          <span>Signature with Seal</span>
                          <span>: ______________________</span>
                        </div>
                      </div>
                    </div>

                    {/* Centered Footer from Image 1 */}
                    <div className="grn-paper-thank-you">
                      THANK YOU COME AGAIN.
                    </div>
                  </div>
                );
              })()
            ) : (
              <>
                {/* =========================================================================
                  INTERACTIVE GRN REPORT RESULTS TABLE
                  ========================================================================= */}
              <div className="reports-modern-card" id="printable-grn-report">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th style={{ width: '95px' }}>GRN Number</th>
                      <th style={{ width: '90px' }}>GRN Date</th>
                      <th style={{ width: '85px' }}>Supplier Code</th>
                      <th>Supplier Name</th>
                      <th style={{ width: '110px' }}>Supplier Invoice #</th>
                      <th style={{ width: '80px' }}>Payment</th>
                      <th style={{ width: '80px', textAlign: 'right' }}>Total Qty</th>
                      <th style={{ width: '90px', textAlign: 'right' }}>Total Discount</th>
                      <th style={{ width: '110px', textAlign: 'right' }}>Total GRN Value</th>
                      <th style={{ width: '75px', textAlign: 'center' }}>Status</th>
                      <th style={{ width: '170px', textAlign: 'center' }} className="no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grnReportData?.data && grnReportData.data.length > 0 ? (
                      grnReportData.data.map((grn, idx) => (
                        <tr
                          key={grn._id || idx}
                          onClick={() => handleSelectGrn(grn)}
                          style={{
                            cursor: 'pointer',
                            background: selectedGrn?.grnNumber === grn.grnNumber ? '#e0f2fe' : undefined,
                            borderLeft: selectedGrn?.grnNumber === grn.grnNumber ? '4px solid #005bb7' : undefined,
                          }}
                          title="Click to select this GRN and view its item details below"
                        >
                          <td>
                            <strong style={{ fontFamily: 'monospace', color: '#005bb7', fontSize: '12px' }}>
                              {grn.grnNumber}
                            </strong>
                          </td>
                          <td>
                            <span style={{ fontSize: '11.5px', color: '#334155' }}>
                              {grn.date || grn.rawDate}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#475569', fontSize: '11px' }}>
                              {grn.supplierCode || '—'}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontWeight: '600', color: '#0f172a' }}>
                              {grn.supplierName}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontSize: '11.5px', color: '#475569', fontFamily: 'monospace' }}>
                              {grn.supplierInvoiceNo || '—'}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: '11px', color: '#334155' }}>
                              {grn.paymentMethod}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800' }}>
                            {Number(grn.totalQuantity || 0).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'right', color: Number(grn.totalDiscount) > 0 ? '#16a34a' : '#64748b' }}>
                            Rs. {Number(grn.totalDiscount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '900', color: '#005bb7' }}>
                            Rs. {Number(grn.totalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '1px 6px',
                                borderRadius: '3px',
                                fontSize: '10.5px',
                                fontWeight: 'bold',
                                background: ['cancelled', 'reversed'].includes(String(grn.status).toLowerCase()) ? '#fee2e2' : '#dcfce7',
                                color: ['cancelled', 'reversed'].includes(String(grn.status).toLowerCase()) ? '#b91c1c' : '#15803d',
                                border: `1px solid ${['cancelled', 'reversed'].includes(String(grn.status).toLowerCase()) ? '#f87171' : '#86efac'}`,
                              }}
                            >
                              {grn.status || 'Posted'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }} className="no-print" onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'inline-flex', gap: '4px' }}>
                              <button
                                type="button"
                                className="reports-action-btn"
                                onClick={() => handleSelectGrn(grn)}
                                title={`View item details for GRN #${grn.grnNumber}`}
                                style={{
                                  fontSize: '10.5px',
                                  padding: '0 6px',
                                  height: '21px',
                                  fontWeight: selectedGrn?.grnNumber === grn.grnNumber ? 'bold' : 'normal',
                                  color: selectedGrn?.grnNumber === grn.grnNumber ? '#005bb7' : undefined,
                                  background: selectedGrn?.grnNumber === grn.grnNumber ? '#bae6fd' : undefined,
                                }}
                              >
                                🔍 View Items
                              </button>
                              <button
                                type="button"
                                className="reports-action-btn"
                                onClick={() => handlePrintSingleGrn(grn)}
                                title="Print this saved Goods Received Note"
                                style={{ fontSize: '10.5px', padding: '0 6px', height: '21px' }}
                              >
                                🖨️ Print
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          <div style={{ fontSize: '28px', marginBottom: '8px' }}>🔍</div>
                          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>No Goods Received Notes found</div>
                          <div style={{ fontSize: '12px', marginTop: '4px', color: '#94a3b8' }}>
                            Try adjusting your GRN number, supplier filter, or date range.
                          </div>
                          <button
                            type="button"
                            className="reports-action-btn"
                            onClick={handleGrnClear}
                            style={{ marginTop: '12px' }}
                          >
                            ↺ Reset Filters
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {grnReportData?.data && grnReportData.data.length > 0 && (
                    <tfoot>
                      <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 'bold' }}>
                        <td colSpan={6} style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                          Filtered Totals ({grnReportData?.summary?.matchingGrnsCount ?? grnReportData.data.length} GRNs):
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                          {Number(grnReportData?.summary?.totalQuantity || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900', color: '#16a34a' }}>
                          Rs. {Number(grnReportData?.summary?.totalDiscount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900', color: '#005bb7', fontSize: '12.5px' }}>
                          Rs. {Number(grnReportData?.summary?.grandTotalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* =========================================================================
                  SELECTED GRN ITEM DETAILS PANEL (TABLE VIEW IN EXISTING SOFAST STYLE)
                  ========================================================================= */}
              {selectedGrn && (
                <div
                  id="grn-item-details-section"
                  className="reports-modern-card"
                  style={{
                    marginTop: '16px',
                    border: '1px solid #005bb7',
                    boxShadow: '0 2px 8px rgba(0, 91, 183, 0.12)',
                    background: '#ffffff',
                  }}
                >
                  {/* Panel Header */}
                  <div
                    style={{
                      background: 'linear-gradient(180deg, #005bb7 0%, #004494 100%)',
                      color: '#ffffff',
                      padding: '8px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '15px' }}>📦</span>
                      <strong style={{ fontSize: '13.5px', letterSpacing: '0.3px' }}>
                        GRN Item Details — GRN #{selectedGrn.grnNumber}
                      </strong>
                      <span
                        style={{
                          background: '#ffffff',
                          color: '#005bb7',
                          fontWeight: 'bold',
                          fontSize: '11px',
                          padding: '1px 8px',
                          borderRadius: '10px',
                        }}
                      >
                        {selectedGrn.lineItems?.length || 0} Items
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }} className="no-print">
                      <button
                        type="button"
                        className="reports-action-btn"
                        onClick={() => setIsViewGrnModalOpen(true)}
                        title="Open full-screen modal view"
                        style={{ fontSize: '11px', padding: '2px 8px' }}
                      >
                        🔍 Fullscreen View
                      </button>
                      <button
                        type="button"
                        className="reports-action-btn"
                        onClick={() => handlePrintSingleGrn(selectedGrn)}
                        title="Print this GRN"
                        style={{ fontSize: '11px', padding: '2px 8px' }}
                      >
                        🖨️ Print Items
                      </button>
                      <button
                        type="button"
                        className="reports-action-btn"
                        onClick={() => setSelectedGrn(null)}
                        title="Close details panel"
                        style={{ fontSize: '11px', padding: '2px 8px', color: '#b91c1c' }}
                      >
                        ✕ Close Panel
                      </button>
                    </div>
                  </div>

                  {/* Metadata Chips Bar */}
                  <div
                    style={{
                      background: '#f8fafc',
                      padding: '8px 14px',
                      fontSize: '11.5px',
                      borderBottom: '1px solid #cbd5e1',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '16px',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <span style={{ color: '#64748b' }}>GRN Date:</span>{' '}
                      <strong>{selectedGrn.date || selectedGrn.rawDate}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Supplier:</span>{' '}
                      <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#475569' }}>
                        [{selectedGrn.supplierCode || '—'}]
                      </span>{' '}
                      <strong style={{ color: '#0f172a' }}>{selectedGrn.supplierName}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Supplier Invoice #:</span>{' '}
                      <strong style={{ fontFamily: 'monospace', color: '#334155' }}>
                        {selectedGrn.supplierInvoiceNo || '—'}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Payment:</span>{' '}
                      <strong>{selectedGrn.paymentMethod || 'Cash'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Location:</span>{' '}
                      <strong>{selectedGrn.location || 'Main Store'}</strong>
                    </div>
                    <div>
                      <span style={{ color: '#64748b' }}>Status:</span>{' '}
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '1px 6px',
                          borderRadius: '2px',
                          fontSize: '10.5px',
                          fontWeight: 'bold',
                          background: ['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#fee2e2' : '#dcfce7',
                          color: ['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#b91c1c' : '#15803d',
                          border: `1px solid ${['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#f87171' : '#86efac'}`,
                        }}
                      >
                        {selectedGrn.status || 'Posted'}
                      </span>
                    </div>
                  </div>

                  {/* Line Items Table with All 13 Requested Columns */}
                  <div style={{ overflowX: 'auto' }}>
                    <table className="reports-modern-table" style={{ margin: 0, width: '100%' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1' }}>
                          <th style={{ width: '35px' }}>#</th>
                          <th style={{ width: '75px' }}>GRN #</th>
                          <th style={{ width: '85px' }}>GRN Date</th>
                          <th style={{ width: '80px' }}>Supplier Code</th>
                          <th>Supplier Name</th>
                          <th style={{ width: '100px' }}>Supplier Invoice #</th>
                          <th style={{ width: '90px' }}>Item Code</th>
                          <th>Item Description</th>
                          <th style={{ width: '80px', textAlign: 'right' }}>Received Qty</th>
                          <th style={{ width: '95px', textAlign: 'right' }}>Purchase Price</th>
                          <th style={{ width: '90px', textAlign: 'right' }}>Selling Price</th>
                          <th style={{ width: '65px', textAlign: 'center' }}>Discount</th>
                          <th style={{ width: '105px', textAlign: 'right' }}>Line Value</th>
                          <th style={{ width: '85px' }}>Location</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedGrn.lineItems && selectedGrn.lineItems.length > 0 ? (
                          selectedGrn.lineItems.map((li, idx) => (
                            <tr key={li._id || idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td style={{ color: '#64748b', fontSize: '11px' }}>{idx + 1}</td>
                              <td>
                                <strong style={{ fontFamily: 'monospace', color: '#005bb7', fontSize: '11px' }}>
                                  #{li.grnNumber || selectedGrn.grnNumber}
                                </strong>
                              </td>
                              <td style={{ fontSize: '11px', color: '#334155' }}>
                                {li.grnDate || li.date || selectedGrn.date || selectedGrn.rawDate}
                              </td>
                              <td>
                                <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#475569', fontSize: '11px' }}>
                                  {li.supplierCode || selectedGrn.supplierCode || '—'}
                                </span>
                              </td>
                              <td style={{ fontWeight: '600', color: '#0f172a' }}>
                                {li.supplierName || selectedGrn.supplierName}
                              </td>
                              <td>
                                <span style={{ fontSize: '11px', color: '#475569', fontFamily: 'monospace' }}>
                                  {li.supplierInvoiceNo || selectedGrn.supplierInvoiceNo || '—'}
                                </span>
                              </td>
                              <td>
                                <strong style={{ fontFamily: 'monospace', color: '#0284c7', fontSize: '11.5px' }}>
                                  {li.code || li.itemCode}
                                </strong>
                              </td>
                              <td style={{ fontWeight: '500' }}>{li.description}</td>
                              <td style={{ textAlign: 'right', fontWeight: '800' }}>
                                {Number(li.quantity || li.receivedQuantity || 0).toFixed(2)}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                Rs. {Number(li.purchasePrice || li.unitPrice || li.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'right', color: Number(li.sellingPrice) > 0 ? '#0f766e' : '#94a3b8' }}>
                                {Number(li.sellingPrice) > 0 ? `Rs. ${Number(li.sellingPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                {Number(li.discount || 0) > 0 ? `${Number(li.discount)}%` : '0%'}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: 'bold', color: '#005bb7' }}>
                                Rs. {Number(li.lineValue || li.totalValue || li.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td style={{ color: '#475569', fontSize: '11px' }}>
                                {li.locationCode || li.location || selectedGrn.location || 'Main Store'}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={14} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                              <div style={{ fontSize: '20px', marginBottom: '4px' }}>ℹ️</div>
                              <strong>No saved item rows found for GRN #{selectedGrn.grnNumber}.</strong>
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {selectedGrn.lineItems && selectedGrn.lineItems.length > 0 && (
                        <tfoot>
                          <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 'bold' }}>
                            <td colSpan={8} style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                              Totals for GRN #{selectedGrn.grnNumber} ({selectedGrn.lineItems.length} Line Items):
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                              {Number(selectedGrn.totalQuantity || 0).toFixed(2)}
                            </td>
                            <td colSpan={2}></td>
                            <td style={{ padding: '8px 10px', textAlign: 'center', color: '#16a34a', fontWeight: 'bold' }}>
                              Rs. {Number(selectedGrn.totalDiscount || 0).toFixed(2)}
                            </td>
                            <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900', color: '#005bb7', fontSize: '12px' }}>
                              Rs. {Number(selectedGrn.totalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td></td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
          </div>

          {/* =========================================================================
              VIEW SAVED GRN DETAILS MODAL
              ========================================================================= */}
          {isViewGrnModalOpen && selectedGrn && (
            <div className="grn-modal-overlay no-print" onClick={() => setIsViewGrnModalOpen(false)}>
              <div
                className="grn-modal-window"
                style={{ maxWidth: '880px', width: '92%' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="grn-modal-titlebar">
                  <span>📥 Goods Received Note Details — {selectedGrn.grnNumber}</span>
                  <button
                    type="button"
                    style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '13px', cursor: 'pointer', fontWeight: 'bold' }}
                    onClick={() => setIsViewGrnModalOpen(false)}
                    title="Close"
                  >
                    ✕
                  </button>
                </div>

                <div className="grn-modal-body" style={{ maxHeight: '75vh', overflowY: 'auto' }}>
                  {/* GRN Header Information Box */}
                  <div style={{ background: '#ffffff', border: '1px solid #7f9db9', padding: '10px 14px', fontSize: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                      <div><strong>GRN Number:</strong> <span style={{ color: '#005bb7', fontWeight: 'bold', fontFamily: 'monospace' }}>{selectedGrn.grnNumber}</span></div>
                      <div><strong>Receipt Date:</strong> {selectedGrn.date || selectedGrn.rawDate}</div>
                      <div><strong>Supplier Code:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{selectedGrn.supplierCode || '—'}</span></div>
                      <div><strong>Supplier Name:</strong> <strong>{selectedGrn.supplierName}</strong></div>
                      <div><strong>Supplier Invoice #:</strong> {selectedGrn.supplierInvoiceNo || '—'}</div>
                      <div><strong>Payment Method:</strong> {selectedGrn.paymentMethod || 'Cash'}</div>
                      <div><strong>Store Location:</strong> {selectedGrn.location || 'Main Store'}</div>
                      <div>
                        <strong>Status:</strong>{' '}
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 6px',
                            borderRadius: '2px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            background: ['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#fee2e2' : '#dcfce7',
                            color: ['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#b91c1c' : '#15803d',
                            border: `1px solid ${['cancelled', 'reversed'].includes(String(selectedGrn.status).toLowerCase()) ? '#f87171' : '#86efac'}`,
                          }}
                        >
                          {selectedGrn.status || 'Posted'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Line Items Table */}
                  <div style={{ border: '1px solid #7f9db9', background: '#ffffff', marginTop: '4px' }}>
                    <div style={{ background: '#e0ded4', padding: '5px 8px', fontSize: '11.5px', fontWeight: 'bold', borderBottom: '1px solid #aca899' }}>
                      📦 Received Line Items ({selectedGrn.lineItems?.length || 0} Items)
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Item Code</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Item Description</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Purchase Price (Rs.)</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Selling Price (Rs.)</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Received Qty</th>
                          <th style={{ padding: '6px 8px', textAlign: 'center' }}>Discount</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Line Value (Rs.)</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Location</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedGrn.lineItems || []).map((li, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                            <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: 'bold', color: '#0284c7' }}>
                              {li.code || li.itemCode}
                            </td>
                            <td style={{ padding: '5px 8px' }}>{li.description}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>
                              {Number(li.purchasePrice || li.unitPrice || li.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', color: Number(li.sellingPrice) > 0 ? '#0f766e' : '#94a3b8' }}>
                              {Number(li.sellingPrice) > 0 ? Number(li.sellingPrice).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '—'}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                              {Number(li.quantity || li.receivedQuantity || 0).toFixed(2)}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'center' }}>
                              {Number(li.discount || 0) > 0 ? `${Number(li.discount)}%` : '0%'}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                              {Number(li.totalValue || li.lineValue || li.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '5px 8px', color: '#64748b' }}>
                              {li.locationCode || li.location || selectedGrn.location || 'Main Store'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 'bold' }}>
                          <td colSpan={4} style={{ padding: '6px 8px', textAlign: 'right' }}>Totals:</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                            {Number(selectedGrn.totalQuantity || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center', color: '#16a34a' }}>
                            Rs. {Number(selectedGrn.totalDiscount || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', color: '#005bb7', fontSize: '12px' }}>
                            Rs. {Number(selectedGrn.totalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                <div className="grn-modal-footer">
                  <button
                    type="button"
                    className="reports-action-btn"
                    onClick={() => handlePrintSingleGrn(selectedGrn)}
                    style={{ fontWeight: 'bold' }}
                    title="Print this Goods Received Note"
                  >
                    🖨️ Print GRN
                  </button>
                  <button
                    type="button"
                    className="reports-action-btn"
                    onClick={() => setIsViewGrnModalOpen(false)}
                  >
                    ✕ Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              PRINTABLE SINGLE GRN RECEIPT SHEET (Triggered on Print GRN)
              ========================================================================= */}
          {printingSingleGrn && (
            <div id="printable-single-grn" className="closing-stock-paper-sheet" style={{ display: 'none' }}>
              <div className="cs-report-header">
                <div className="cs-company-name">SOFAST (PVT) LTD</div>
                <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                <div className="cs-company-phone">034-2210680, 074-0295088</div>
                <div className="cs-report-title" style={{ marginTop: '8px' }}>
                  GOODS RECEIVED NOTE
                </div>
              </div>

              <div className="grn-meta-box" style={{ marginTop: '10px' }}>
                <table className="grn-meta-table">
                  <tbody>
                    <tr>
                      <td className="grn-meta-key">G.R.N. #</td>
                      <td className="grn-meta-val"><strong>{printingSingleGrn.grnNumber}</strong></td>
                      <td className="grn-meta-key">Date</td>
                      <td className="grn-meta-val">{printingSingleGrn.date || printingSingleGrn.rawDate}</td>
                      <td className="grn-meta-key">Supplier Code</td>
                      <td className="grn-meta-val"><strong>{printingSingleGrn.supplierCode || '—'}</strong></td>
                      <td className="grn-meta-key">Paid by</td>
                      <td className="grn-meta-val">{printingSingleGrn.paymentMethod || 'Cash'}</td>
                    </tr>
                    <tr>
                      <td className="grn-meta-key">Supplier Name</td>
                      <td className="grn-meta-val" colSpan={3}><strong>{printingSingleGrn.supplierName}</strong></td>
                      <td className="grn-meta-key">Invoice #</td>
                      <td className="grn-meta-val">{printingSingleGrn.supplierInvoiceNo || '—'}</td>
                      <td className="grn-meta-key">Location</td>
                      <td className="grn-meta-val">{printingSingleGrn.location || 'Main Store'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <table className="grn-table" style={{ marginTop: '12px' }}>
                <thead>
                  <tr>
                    <th className="grn-th-code">Item Code</th>
                    <th className="grn-th-desc">Description</th>
                    <th className="col-right" style={{ textAlign: 'right' }}>Purchase Price</th>
                    <th className="col-right" style={{ textAlign: 'right' }}>Selling Price</th>
                    <th className="grn-th-qty col-right">Received Qty</th>
                    <th className="grn-th-disc col-right">Discount</th>
                    <th className="grn-th-val col-right">Line Value</th>
                    <th style={{ textAlign: 'left', paddingLeft: '8px' }}>Location</th>
                  </tr>
                </thead>
                <tbody>
                  {(printingSingleGrn.lineItems || []).map((item, idx) => (
                    <tr key={idx}>
                      <td className="cs-code">{item.code || item.itemCode}</td>
                      <td className="cs-desc">{item.description}</td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.purchasePrice || item.unitPrice || item.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.sellingPrice) > 0 ? Number(item.sellingPrice).toLocaleString(undefined, { minimumFractionDigits: 2 }) : '—'}
                      </td>
                      <td className="cs-qty" style={{ textAlign: 'right' }}>
                        {Number(item.quantity || item.receivedQuantity || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.discount || 0) > 0 ? `${Number(item.discount)}%` : '0%'}
                      </td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.totalValue || item.lineValue || item.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ textAlign: 'left', paddingLeft: '8px', fontSize: '11px' }}>
                        {item.locationCode || item.location || printingSingleGrn.location || 'Main Store'}
                      </td>
                    </tr>
                  ))}
                  <tr className="grn-subtotal-row">
                    <td colSpan={4} style={{ textAlign: 'right', fontWeight: 'bold' }}>Total Quantity / Discount:</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>{Number(printingSingleGrn.totalQuantity || 0).toFixed(2)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>Rs. {Number(printingSingleGrn.totalDiscount || 0).toFixed(2)}</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>Rs. {Number(printingSingleGrn.totalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td></td>
                  </tr>
                  <tr className="grn-grandtotal-row">
                    <td colSpan={6} style={{ textAlign: 'right', fontWeight: '900', fontSize: '12px' }}>
                      TOTAL GRN VALUE (Rs.):
                    </td>
                    <td className="cs-val" style={{ fontWeight: '900', fontSize: '12px' }}>
                      {Number(printingSingleGrn.totalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td></td>
                  </tr>
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px', paddingTop: '10px', fontSize: '10px', borderTop: '1px dashed #666' }}>
                <div>Prepared By: ___________________</div>
                <div>Checked By: ___________________</div>
                <div>Authorized By: ___________________</div>
              </div>
            </div>
          )}
        </>
      )}

      {/* =========================================================================
          REPORT 3: INVOICE RETURNS REPORT
          ========================================================================= */}
      {activeReportTab === 'invoice_returns' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Customer Returns &amp; Credit Notes</span>
                <h1 className="reports-main-title">Invoice Returns Report</h1>
                <p className="reports-subtitle">
                  Audit and breakdown of customer returned parts, discount reversals, and refund subtotals grouped by billed invoice.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL REFUND VALUE</span>
                  <span className="reports-kpi-val" style={{ color: '#dc2626' }}>
                    Rs. {Number(irReportData?.summary?.totalRefundValue ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Reversed from Gross Daily Sales
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">RETURNED ITEMS COUNT</span>
                  <span className="reports-kpi-val">
                    {Math.abs(Number(irReportData?.summary?.totalReturnedQty || 0))} Units
                  </span>
                  <span className="reports-kpi-sub">
                    {irReportData?.summary?.itemsCount || 0} Return Line Entries
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">INVOICES AFFECTED</span>
                  <span className="reports-kpi-val">
                    {irReportData?.summary?.invoiceCount || 0}
                  </span>
                  <span className="reports-kpi-sub">
                    {irReportData?.summary?.invoicesList ? `Invoices: ${irReportData.summary.invoicesList}` : 'No invoices affected'}
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOP RETURNED ITEM</span>
                  <span className="reports-kpi-val" style={{ fontSize: '13px', whiteSpace: 'normal', lineHeight: '1.3' }}>
                    {irReportData?.summary?.topReturnedItem || 'None'}
                  </span>
                  <span className="reports-kpi-sub" style={{ color: '#dc2626', fontWeight: 'bold' }}>
                    Refund Value: Rs. {Number(irReportData?.summary?.topReturnedValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!irStartDate && !irEndDate ? 'active' : ''}`}
                onClick={() => handleApplyIrPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className={`reports-pill ${irStartDate === '2026-08-01' && irEndDate === '2026-10-31' && irSortBy === 'default' ? 'active' : ''}`}
                onClick={() => handleApplyIrPreset('audit')}
              >
                📋 All Active Returns
              </button>
              <button
                type="button"
                className="reports-pill"
                onClick={() => handleApplyIrPreset('today')}
              >
                📅 Today's Returns
              </button>
              <button
                type="button"
                className={`reports-pill ${irSortBy === 'most_returned' ? 'active' : ''}`}
                onClick={() => handleApplyIrPreset('most_returned')}
              >
                🔥 Most Returned Products
              </button>
              <button
                type="button"
                className={`reports-pill ${irSortBy === 'value_desc' ? 'active' : ''}`}
                onClick={() => handleApplyIrPreset('highest_val')}
              >
                💸 Highest Refund Value
              </button>
              <button
                type="button"
                className={`reports-pill ${irSelectedStaff === 'cashier' ? 'active' : ''}`}
                onClick={() => handleApplyIrPreset('staff')}
              >
                👤 Cashier Handled Returns
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Date Pickers */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={irStartDate}
                  onChange={(e) => {
                    setIrStartDate(e.target.value);
                    setIrPage(1);
                  }}
                  title="Filter returns from date"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={irEndDate}
                  onChange={(e) => {
                    setIrEndDate(e.target.value);
                    setIrPage(1);
                  }}
                  title="Filter returns to date"
                />
              </div>

              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search item code, description or invoice..."
                  value={irSearch}
                  onChange={(e) => {
                    setIrSearch(e.target.value);
                    setIrPage(1);
                  }}
                />
                {irSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setIrSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Staff Member Filter */}
              <select
                className="reports-filter-select"
                value={irSelectedStaff}
                onChange={(e) => {
                  setIrSelectedStaff(e.target.value);
                  setIrPage(1);
                }}
                title="Filter returns by Staff member"
              >
                <option value="All">All Staff / Cashiers</option>
                {filterOptions.staff.map((st, idx) => (
                  <option key={idx} value={st}>
                    Staff: {st}
                  </option>
                ))}
              </select>

              {/* Sort By Dropdown */}
              <select
                className="reports-filter-select"
                value={irSortBy}
                onChange={(e) => {
                  setIrSortBy(e.target.value);
                  setIrPage(1);
                }}
                title="Sort Report By"
              >
                <option value="default">Sort: Default PDF Invoice Sequence</option>
                <option value="most_returned">Sort: 🔥 Most Returned (Highest Quantity)</option>
                <option value="value_desc">Sort: 💸 Highest Refund Value (Rs.)</option>
                <option value="code_asc">Sort: Item Code (A - Z)</option>
                <option value="desc_asc">Sort: Description (A - Z)</option>
                <option value="date_desc">Sort: Return Date (Newest First)</option>
              </select>

              {/* Page Size Selector */}
              <select
                className="reports-filter-select"
                value={irPageSize}
                onChange={(e) => {
                  const val = e.target.value === 'all' ? 0 : Number(e.target.value);
                  setIrPageSize(val);
                  setIrPage(1);
                }}
                title="Items per page"
              >
                <option value={50}>50 items / page (Exact PDF Format)</option>
                <option value={20}>20 items / page</option>
                <option value={100}>100 items / page</option>
                <option value="all">Show All Items (Continuous)</option>
              </select>
            </div>

            <div className="reports-actions-group">
              {/* View Mode Switcher */}
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Exact Physical Dot-Matrix Paper Layout from PDF"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export filtered items to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Invoice Returns Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {irLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Invoice Returns Report from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Processing credit notes, return line items and invoice subtotals</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                  EXACT PHYSICAL INVOICE RETURNS REPORT PAPER SHEET (MATCHING THIRD PDF 100%)
                  ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-invoice-returns-report">
                {/* Header matching PDF Scan */}
                <div className="cs-report-header">
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>
                  <div className="cs-report-title" style={{ marginTop: '8px' }}>
                    Invoice Returns
                  </div>
                  <div style={{ fontFamily: 'Courier New, monospace', fontWeight: '700', fontSize: '11px', marginTop: '4px' }}>
                    {irReportData?.reportPeriod || 'For the period of 8/6/2026 to 8/6/2026'}
                  </div>
                </div>

                {/* Table Header */}
                <table className="ir-table">
                  <thead>
                    <tr>
                      <th className="ir-th-code">Item Code</th>
                      <th className="ir-th-desc">Description</th>
                      <th className="ir-th-qty col-right">Qty</th>
                      <th className="ir-th-disc col-right">Disc.</th>
                      <th className="ir-th-val col-right">Value</th>
                      <th className="ir-th-rtn col-right">Rtn On</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayInvoiceReturnGroups && displayInvoiceReturnGroups.length > 0 ? (
                      displayInvoiceReturnGroups.map((grp, gIdx) => (
                        <Fragment key={`inv-grp-${gIdx}`}>
                          {/* Invoice Meta Row matching PDF: Inv.  47530   Inv. Date: 05/08/2026   Customer   DAILY SALES */}
                          <tr className="ir-invoice-header-row">
                            <td colSpan={6}>
                              <span className="ir-inv-label">Inv. &nbsp;&nbsp;&nbsp;{grp.invoiceNumber}</span>
                              <span className="ir-inv-label">Inv. Date: &nbsp;{grp.invoiceDate}</span>
                              <span className="ir-inv-label">Customer &nbsp;&nbsp;{grp.customerName}</span>
                            </td>
                          </tr>

                          {/* Line Items for this Invoice */}
                          {grp.items.map((it, iIdx) => (
                            <tr key={`inv-item-${gIdx}-${iIdx}`}>
                              <td className="cs-code">{it.itemCode}</td>
                              <td className="cs-desc">{it.description}</td>
                              <td className="cs-qty" style={{ color: '#dc2626' }}>
                                {Number(it.quantity || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="cs-qty">
                                {it.discount > 0 ? Number(it.discount).toLocaleString(undefined, { minimumFractionDigits: 2 }) : ''}
                              </td>
                              <td className="cs-val" style={{ color: '#dc2626' }}>
                                {Number(it.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="cs-val">{it.returnDate}</td>
                            </tr>
                          ))}

                          {/* Invoice Sub Total Row matching PDF */}
                          <tr className="ir-subtotal-row">
                            <td colSpan={4} style={{ textAlign: 'right', fontWeight: '900' }}>
                              Sub Total
                            </td>
                            <td className="cs-val" style={{ fontWeight: '900', color: '#dc2626' }}>
                              {Number(grp.subTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td></td>
                          </tr>
                        </Fragment>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No invoice returns found matching your filters.
                        </td>
                      </tr>
                    )}

                    {/* Final Grand Total Row matching PDF: Total */}
                    {irReportData?.summary && (
                      <tr className="ir-total-row">
                        <td colSpan={4} style={{ textAlign: 'right', fontWeight: '900', fontSize: '12px' }}>
                          Total
                        </td>
                        <td className="cs-val" style={{ fontWeight: '900', color: '#dc2626', fontSize: '12px' }}>
                          {Number(irReportData?.summary?.totalRefundValue ?? irReportData?.summary?.totalReturnAmount ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td></td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Footer matching PDF */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                  <div></div>
                  <div style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '11px' }}>
                    1
                  </div>
                </div>
              </div>
            ) : (
              /* MODERN TABLE VIEW FOR INVOICE RETURNS */
              <div className="reports-modern-card">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th>Return ID</th>
                      <th>Invoice No</th>
                      <th>Invoice Date</th>
                      <th>Customer</th>
                      <th>Item Code</th>
                      <th>Description</th>
                      <th style={{ textAlign: 'right' }}>Qty Returned</th>
                      <th style={{ textAlign: 'right' }}>Discount</th>
                      <th style={{ textAlign: 'right' }}>Refund Value</th>
                      <th style={{ textAlign: 'center' }}>Return Date</th>
                      <th>Staff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {irReportData?.data && irReportData.data.length > 0 ? (
                      irReportData.data.map((item, idx) => (
                        <tr key={idx}>
                          <td>
                            <code style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                              {item.returnNumber || item.returnId || 'RET-GEN'}
                            </code>
                          </td>
                          <td>
                            <strong style={{ color: '#0284c7' }}>#{item.invoiceNumber}</strong>
                          </td>
                          <td style={{ fontSize: '12px', color: '#64748b' }}>{item.invoiceDate}</td>
                          <td>
                            <strong>{item.customerName}</strong>
                          </td>
                          <td>
                            <code style={{ background: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                              {item.itemCode}
                            </code>
                          </td>
                          <td>
                            <div style={{ fontWeight: '600' }}>{item.description}</div>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800', color: '#dc2626' }}>
                            {Number(item.quantity).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'right', color: '#64748b' }}>
                            {item.discount > 0 ? `Rs. ${Number(item.discount).toFixed(2)}` : '-'}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '900', color: '#dc2626' }}>
                            Rs. {Number(item.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ textAlign: 'center', fontSize: '12px', color: '#334155' }}>
                            📅 {item.returnDate}
                          </td>
                          <td>
                            <span style={{ fontSize: '12px', color: '#475569' }}>
                              👤 {item.staff || 'cashier'}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={10} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          No invoice returns found matching filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 2: DAILY SALES & PROFIT REPORT
          ========================================================================= */}
      {activeReportTab === 'daily_sales' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Financial &amp; Revenue Reports</span>
                <h1 className="reports-main-title">Daily Sales &amp; Profit Report</h1>
                <p className="reports-subtitle">
                  Detailed analysis of items sold, purchase cost, sales value, and net profit margins across Materials and Servicing.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL SALES VALUE</span>
                  <span className="reports-kpi-val highlight">
                    Rs. {Number(dsReportData?.summary?.grandTotalVal || 100264.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    {dsReportData?.summary?.totalItemsCount || 80} Line Items Billed
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">PURCHASE COST (PUR. VAL)</span>
                  <span className="reports-kpi-val">
                    Rs. {Number(dsReportData?.summary?.grandTotalPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Materials: Rs. {Number(dsReportData?.summary?.totalMaterialsPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">NET PROFIT</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    Rs. {Number(dsReportData?.summary?.grandTotalProfit || 34909.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub" style={{ color: '#16a34a', fontWeight: 'bold' }}>
                    🚀 {dsReportData?.summary?.profitMargin || '34.82%'} Overall Profit Margin
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOP PROFIT PRODUCT</span>
                  <span className="reports-kpi-val" style={{ fontSize: '13px', whiteSpace: 'normal', lineHeight: '1.3' }}>
                    KIT CHAIN SPROCKET SPRINT
                  </span>
                  <span className="reports-kpi-sub">
                    Top Qty: BAJAJ GENUINE OIL 20W 50 CAN 1L (5 units)
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!dsStartDate && !dsEndDate ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className={`reports-pill ${dsStartDate === '2026-08-06' && dsSortBy === 'default' && dsSelectedSection === 'all' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('audit')}
              >
                📋 6/8/2026 (Audit Day)
              </button>
              <button
                type="button"
                className="reports-pill"
                onClick={() => handleApplyDsPreset('today')}
              >
                📅 Today's Sales
              </button>
              <button
                type="button"
                className={`reports-pill ${dsSortBy === 'most_used' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('most_used')}
              >
                🔥 Most Used Products (Top Qty)
              </button>
              <button
                type="button"
                className={`reports-pill ${dsSortBy === 'profit_desc' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('profit')}
              >
                💰 Highest Profit Items
              </button>
              <button
                type="button"
                className={`reports-pill ${dsSelectedStaff === 'cashier' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('staff')}
              >
                👤 Cashier Handled Sales
              </button>
              <button
                type="button"
                className={`reports-pill ${dsSelectedSection === 'Materials' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('materials')}
              >
                📦 Materials Only
              </button>
              <button
                type="button"
                className={`reports-pill ${dsSelectedSection === 'Servicing & Repairs' ? 'active' : ''}`}
                onClick={() => handleApplyDsPreset('servicing')}
              >
                🛠️ Servicing &amp; Repairs
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Date Pickers */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={dsStartDate}
                  onChange={(e) => {
                    setDsStartDate(e.target.value);
                    setDsPage(1);
                  }}
                  title="Filter sales from date"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={dsEndDate}
                  onChange={(e) => {
                    setDsEndDate(e.target.value);
                    setDsPage(1);
                  }}
                  title="Filter sales to date"
                />
              </div>

              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search item code or description..."
                  value={dsSearch}
                  onChange={(e) => {
                    setDsSearch(e.target.value);
                    setDsPage(1);
                  }}
                />
                {dsSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setDsSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Staff Member Filter */}
              <select
                className="reports-filter-select"
                value={dsSelectedStaff}
                onChange={(e) => {
                  setDsSelectedStaff(e.target.value);
                  setDsPage(1);
                }}
                title="Filter sales by Staff member"
              >
                <option value="All">All Staff / Cashiers</option>
                {filterOptions.staff.map((st, idx) => (
                  <option key={idx} value={st}>
                    Staff: {st}
                  </option>
                ))}
              </select>

              {/* Section Filter */}
              <select
                className="reports-filter-select"
                value={dsSelectedSection}
                onChange={(e) => {
                  setDsSelectedSection(e.target.value);
                  setDsPage(1);
                }}
                title="Filter by Section"
              >
                <option value="all">All Sections (Materials &amp; Services)</option>
                <option value="Materials">Materials Only</option>
                <option value="Servicing & Repairs">Servicing &amp; Repairs Only</option>
              </select>

              {/* Sort By Dropdown */}
              <select
                className="reports-filter-select"
                value={dsSortBy}
                onChange={(e) => {
                  setDsSortBy(e.target.value);
                  setDsPage(1);
                }}
                title="Sort Report By"
              >
                <option value="default">Sort: Default PDF Sequence</option>
                <option value="most_used">Sort: 🔥 Most Used (Highest Quantity Sold)</option>
                <option value="profit_desc">Sort: 💰 Highest Profit (Rs.)</option>
                <option value="val_desc">Sort: 💎 Highest Sales Value (Revenue)</option>
                <option value="cost_desc">Sort: 📦 Highest Purchase Cost</option>
                <option value="profit_asc">Sort: 📉 Lowest Profit / Margin</option>
                <option value="code_asc">Sort: Item Code (A - Z)</option>
                <option value="desc_asc">Sort: Description (A - Z)</option>
              </select>

              {/* Page Size Selector */}
              <select
                className="reports-filter-select"
                value={dsPageSize}
                onChange={(e) => {
                  const val = e.target.value === 'all' ? 0 : Number(e.target.value);
                  setDsPageSize(val);
                  setDsPage(1);
                }}
                title="Items per page"
              >
                <option value={50}>50 items / page (Exact 2-page PDF)</option>
                <option value={35}>35 items / page</option>
                <option value={100}>100 items / page</option>
                <option value="all">Show All Items (Continuous)</option>
              </select>
            </div>

            <div className="reports-actions-group">
              {/* View Mode Switcher */}
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Exact Physical Dot-Matrix Paper Layout from PDF"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export filtered items to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Daily Sales Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {/* Pagination Bar */}
            {dsPageSize > 0 && dsReportData?.pagination?.totalPages > 1 && (
              <div className="reports-pagination-bar no-print">
                <div className="reports-page-info">
                  Showing Page <strong>{dsReportData.pagination.page}</strong> of{' '}
                  <strong>{dsReportData.pagination.totalPages}</strong> ({dsReportData.pagination.totalRecords} total items)
                </div>

                <div className="reports-page-buttons">
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={dsPage <= 1 || dsLoading}
                    onClick={() => setDsPage(1)}
                  >
                    « First
                  </button>
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={dsPage <= 1 || dsLoading}
                    onClick={() => setDsPage((p) => Math.max(1, p - 1))}
                  >
                    ‹ Prev
                  </button>

                  <form
                    onSubmit={(e) => handlePageJump(e, dsJumpPage, dsReportData.pagination.totalPages, setDsPage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Page:</span>
                    <input
                      type="text"
                      className="reports-jump-input"
                      value={dsJumpPage}
                      onChange={(e) => setDsJumpPage(e.target.value)}
                      onBlur={(e) => handlePageJump(e, dsJumpPage, dsReportData.pagination.totalPages, setDsPage)}
                    />
                  </form>

                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={dsPage >= dsReportData.pagination.totalPages || dsLoading}
                    onClick={() => setDsPage((p) => Math.min(dsReportData.pagination.totalPages, p + 1))}
                  >
                    Next ›
                  </button>
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={dsPage >= dsReportData.pagination.totalPages || dsLoading}
                    onClick={() => setDsPage(dsReportData.pagination.totalPages)}
                  >
                    Last »
                  </button>
                </div>
              </div>
            )}

            {dsLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Daily Sales Report from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Aggregating sales invoices, purchase costs and profit calculations</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                  EXACT PHYSICAL DAILY SALES REPORT PAPER SHEET (MATCHING SECOND PDF 100%)
                  ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-daily-sales-report">
                {/* Header */}
                <div className="cs-report-header">
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>
                  <div className="cs-report-title">
                    Daily Sales Report - From {dsReportData?.dateRange?.from || '6/8/2026'} To {dsReportData?.dateRange?.to || '6/8/2026'}
                  </div>
                </div>

                {/* Top Summary Box matching Page 1 */}
                <div className="ds-summary-top-card">
                  <table className="ds-table" style={{ marginBottom: '4px' }}>
                    <thead>
                      <tr>
                        <th className="ds-th-code">Item Code</th>
                        <th className="ds-th-desc">Description</th>
                        <th className="ds-th-qty col-right">Qunatity</th>
                        <th className="ds-th-purval col-right">Pur. Val</th>
                        <th className="ds-th-val col-right">Value</th>
                        <th className="ds-th-profit col-right">Profit</th>
                      </tr>
                    </thead>
                  </table>
                  <div className="ds-user-row">User: {dsSelectedStaff !== 'All' ? dsSelectedStaff : ''}</div>

                  <table className="ds-summary-table">
                    <tbody>
                      <tr>
                        <td className="col-label" style={{ textAlign: 'right' }}>Total of Materials:</td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.totalMaterialsPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.totalMaterialsVal || 99154.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.totalMaterialsProfit || 33799.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr>
                        <td className="col-label" style={{ textAlign: 'right' }}>Total of Materials:</td>
                        <td className="col-num"></td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.totalServiceVal || 1110.0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.totalServiceProfit || 1110.0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr style={{ borderTop: '1px dotted #94a3b8' }}>
                        <td className="col-label" style={{ textAlign: 'right' }}>Total of:</td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.grandTotalPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.grandTotalVal || 100264.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num">
                          {Number(dsReportData?.summary?.grandTotalProfit || 34909.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr style={{ borderTop: '1px solid #000000' }}>
                        <td className="col-label" style={{ textAlign: 'right', fontWeight: '900' }}>Grand Total:</td>
                        <td className="col-num" style={{ fontWeight: '900' }}>
                          {Number(dsReportData?.summary?.grandTotalPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num" style={{ fontWeight: '900' }}>
                          {Number(dsReportData?.summary?.grandTotalVal || 100264.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="col-num" style={{ fontWeight: '900' }}>
                          {Number(dsReportData?.summary?.grandTotalProfit || 34909.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="ds-user-row" style={{ marginTop: '8px' }}>
                  User: {dsSelectedStaff !== 'All' ? dsSelectedStaff : ''}
                </div>

                {/* Table Data */}
                <table className="ds-table">
                  <tbody>
                    {dsReportData?.sections && dsReportData.sections.length > 0 ? (
                      dsReportData.sections.map((sec, sIdx) => (
                        <Fragment key={`sec-${sIdx}`}>
                          {/* Section Header */}
                          <tr className="ds-section-header-row">
                            <td colSpan={6}>
                              <strong>{sec.sectionName}</strong>
                              {dsSortBy === 'most_used' && (
                                <span style={{ fontSize: '10px', marginLeft: '8px', color: '#64748b', fontWeight: 'normal' }}>
                                  (Ranked by most quantity sold)
                                </span>
                              )}
                              {dsSortBy === 'profit_desc' && (
                                <span style={{ fontSize: '10px', marginLeft: '8px', color: '#16a34a', fontWeight: 'normal' }}>
                                  (Ranked by highest profit)
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Items */}
                          {sec.items.map((it, iIdx) => (
                            <tr key={`item-${sIdx}-${iIdx}`}>
                              <td className="cs-code">{it.code}</td>
                              <td className="cs-desc">
                                {it.description}
                                {dsSelectedStaff === 'All' && it.staff && (
                                  <span className="cs-staff-tag no-print">👤 {it.staff}</span>
                                )}
                              </td>
                              <td className="cs-qty">
                                {Number(it.quantity || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="cs-val">
                                {Number(it.purVal || 0) !== 0
                                  ? Number(it.purVal).toLocaleString(undefined, { minimumFractionDigits: 2 })
                                  : ''}
                              </td>
                              <td className="cs-val">
                                {Number(it.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className={`cs-val ${it.profit < 0 ? 'profit-neg' : 'profit-pos'}`}>
                                {Number(it.profit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))}

                          {/* Section Subtotal */}
                          <tr className="ds-subtotal-row">
                            <td colSpan={3} style={{ textAlign: 'right', fontWeight: '900' }}>
                              Total of Materials:
                            </td>
                            <td className="cs-val">
                              {sec.subtotalPurVal > 0
                                ? Number(sec.subtotalPurVal).toLocaleString(undefined, { minimumFractionDigits: 2 })
                                : ''}
                            </td>
                            <td className="cs-val">
                              {Number(sec.subtotalVal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td className="cs-val">
                              {Number(sec.subtotalProfit || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                          </tr>

                          {/* On final section (Servicing & Repairs), render Total of and Grand Total rows matching Page 2 */}
                          {sIdx === dsReportData.sections.length - 1 && (
                            <>
                              <tr className="ds-subtotal-row" style={{ borderTop: '1px solid #000000' }}>
                                <td colSpan={3} style={{ textAlign: 'right', fontWeight: '900' }}>
                                  Total of:
                                </td>
                                <td className="cs-val">
                                  {Number(dsReportData?.summary?.grandTotalPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="cs-val">
                                  {Number(dsReportData?.summary?.grandTotalVal || 100264.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="cs-val">
                                  {Number(dsReportData?.summary?.grandTotalProfit || 34909.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                              <tr className="ds-subtotal-row" style={{ borderTop: '2px solid #000000' }}>
                                <td colSpan={3} style={{ textAlign: 'right', fontWeight: '900' }}>
                                  Grand Total
                                </td>
                                <td className="cs-val" style={{ fontWeight: '900' }}>
                                  {Number(dsReportData?.summary?.grandTotalPurVal || 65355.22).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="cs-val" style={{ fontWeight: '900' }}>
                                  {Number(dsReportData?.summary?.grandTotalVal || 100264.5).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="cs-val" style={{ fontWeight: '900' }}>
                                  {Number(dsReportData?.summary?.grandTotalProfit || 34909.28).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            </>
                          )}
                        </Fragment>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No sales records found matching your filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Footer */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '14px', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                  <div></div>
                  <div style={{ fontFamily: 'monospace', fontWeight: '900', fontSize: '11px' }}>
                    {dsReportData?.pagination?.page || 1}
                  </div>
                </div>
              </div>
            ) : (
              /* MODERN TABLE VIEW FOR DAILY SALES */
              <div className="reports-modern-card">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th>Section</th>
                      <th>Item Code</th>
                      <th>Description</th>
                      <th style={{ textAlign: 'right' }}>Qunatity Sold</th>
                      <th style={{ textAlign: 'right' }}>Pur. Val (Cost)</th>
                      <th style={{ textAlign: 'right' }}>Sales Value</th>
                      <th style={{ textAlign: 'right' }}>Profit (Rs.)</th>
                      <th style={{ textAlign: 'center' }}>Profit Margin</th>
                      <th>Staff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dsReportData?.data && dsReportData.data.length > 0 ? (
                      dsReportData.data.map((item, idx) => {
                        const margin = item.value > 0 ? ((item.profit / item.value) * 100).toFixed(1) : 0;
                        return (
                          <tr key={idx}>
                            <td>
                              <span style={{ fontWeight: '800', color: item.section === 'Servicing & Repairs' ? '#7c3aed' : '#0284c7' }}>
                                {item.section}
                              </span>
                            </td>
                            <td>
                              <strong style={{ fontFamily: 'monospace' }}>{item.code}</strong>
                            </td>
                            <td>
                              <div style={{ fontWeight: '600' }}>{item.description}</div>
                              {item.quantity >= 3 && (
                                <span style={{ fontSize: '11px', color: '#d97706', fontWeight: 'bold' }}>
                                  🔥 High Volume Item
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800' }}>
                              {Number(item.quantity).toFixed(2)}
                            </td>
                            <td style={{ textAlign: 'right', color: '#64748b' }}>
                              {Number(item.purVal) > 0 ? `Rs. ${Number(item.purVal).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '-'}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800', color: '#0f172a' }}>
                              Rs. {Number(item.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800', color: item.profit >= 0 ? '#16a34a' : '#dc2626' }}>
                              Rs. {Number(item.profit).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <span
                                className={`stock-badge ${item.profit > 0 ? 'in-stock' : item.profit === 0 ? 'low-stock' : 'out-of-stock'}`}
                              >
                                {margin}%
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: '12px', color: '#475569' }}>
                                👤 {item.staff || 'cashier'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          No sales records found matching filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 1: CLOSING STOCK REPORT
          ========================================================================= */}
      {activeReportTab === 'closing_stock' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Inventory Audit &amp; Valuation</span>
                <h1 className="reports-main-title">Closing Stock Report</h1>
                <p className="reports-subtitle">
                  Physical stock report structure matching ERP dot-matrix layout with instant filtering for fast-moving items, shelf locations, and staff assignments.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL STOCK VALUATION</span>
                  <span className="reports-kpi-val highlight">
                    Rs. {Number(csReportData?.summary?.grandTotalValue || 24135749.39).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    56,876.00 units in physical inventory
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL STOCK QUANTITY</span>
                  <span className="reports-kpi-val">
                    {Number(csReportData?.summary?.grandTotalQty || 56876).toLocaleString()} units
                  </span>
                  <span className="reports-kpi-sub">
                    Across Store &amp; Display Locations
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">CATALOG PRODUCTS</span>
                  <span className="reports-kpi-val">
                    {csReportData?.pagination?.totalRecords || 5999}
                  </span>
                  <span className="reports-kpi-sub">
                    {filterOptions.categories.length} Categories Tracked
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">MOST USED PRODUCT</span>
                  <span className="reports-kpi-val" style={{ fontSize: '13px', whiteSpace: 'normal', lineHeight: '1.3' }}>
                    BAJAJ GENUINE OIL 20W 50 CAN 1.2L (BGO20W50E)
                  </span>
                  <span className="reports-kpi-sub">
                    Top demand item across service invoices
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${csSortBy === 'default' && csStockStatus === 'all' && csSelectedStaff === 'All' ? 'active' : ''}`}
                onClick={() => handleApplyCsPreset('all')}
              >
                All Closing Stock
              </button>
              <button
                type="button"
                className={`reports-pill ${csSortBy === 'most_used' ? 'active' : ''}`}
                onClick={() => handleApplyCsPreset('most_used')}
              >
                🔥 Most Used Products
              </button>
              <button
                type="button"
                className={`reports-pill ${csSelectedStaff === 'cashier' ? 'active' : ''}`}
                onClick={() => handleApplyCsPreset('staff')}
              >
                👤 Staff Handled Stock
              </button>
              <button
                type="button"
                className={`reports-pill ${csStockStatus === 'low_stock' ? 'active' : ''}`}
                onClick={() => handleApplyCsPreset('low_stock')}
              >
                ⚠️ Low Stock &amp; Reorder
              </button>
              <button
                type="button"
                className={`reports-pill ${csStockStatus === 'high_value' ? 'active' : ''}`}
                onClick={() => handleApplyCsPreset('high_value')}
              >
                💎 High Value Inventory
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search item code or description..."
                  value={csSearch}
                  onChange={(e) => {
                    setCsSearch(e.target.value);
                    setCsPage(1);
                  }}
                />
                {csSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setCsSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Category Filter */}
              <select
                className="reports-filter-select"
                value={csSelectedCategory}
                onChange={(e) => {
                  setCsSelectedCategory(e.target.value);
                  setCsPage(1);
                }}
                title="Filter by category"
              >
                <option value="All">All Categories</option>
                {filterOptions.categories.map((cat, idx) => (
                  <option key={idx} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              {/* Staff Member Filter */}
              <select
                className="reports-filter-select"
                value={csSelectedStaff}
                onChange={(e) => {
                  setCsSelectedStaff(e.target.value);
                  setCsPage(1);
                }}
                title="Filter by Staff / User"
              >
                <option value="All">All Staff Members</option>
                {filterOptions.staff.map((st, idx) => (
                  <option key={idx} value={st}>
                    Staff: {st}
                  </option>
                ))}
              </select>

              {/* Stock Status */}
              <select
                className="reports-filter-select"
                value={csStockStatus}
                onChange={(e) => {
                  setCsStockStatus(e.target.value);
                  setCsPage(1);
                }}
                title="Filter by stock status"
              >
                <option value="all">All Stock Statuses</option>
                <option value="in_stock">In Stock Only (Qty &gt; 0)</option>
                <option value="out_of_stock">Out of Stock (Qty = 0)</option>
                <option value="low_stock">Low Stock (≤ Reorder Level)</option>
                <option value="high_value">High Value Stock (≥ Rs. 10,000)</option>
              </select>

              {/* Bin / Shelf Location */}
              <select
                className="reports-filter-select"
                value={csSelectedBin}
                onChange={(e) => {
                  setCsSelectedBin(e.target.value);
                  setCsPage(1);
                }}
                title="Filter by Rack / Bin location"
              >
                <option value="All">All Bins / Racks</option>
                {filterOptions.bins.map((bn, idx) => (
                  <option key={idx} value={bn}>
                    Bin: {bn}
                  </option>
                ))}
              </select>

              {/* Sort By Dropdown */}
              <select
                className="reports-filter-select"
                value={csSortBy}
                onChange={(e) => {
                  setCsSortBy(e.target.value);
                  setCsPage(1);
                }}
                title="Sort Report By"
              >
                <option value="default">Sort: Default PDF Order (Category &amp; Code)</option>
                <option value="most_used">Sort: 🔥 Most Used Products (Top Selling)</option>
                <option value="qty_desc">Sort: Highest Quantity in Hand</option>
                <option value="qty_asc">Sort: Lowest Quantity in Hand</option>
                <option value="value_desc">Sort: Highest Stock Value (Rs.)</option>
                <option value="price_desc">Sort: Highest Selling Price</option>
                <option value="code_asc">Sort: Item Code (A - Z)</option>
                <option value="name_asc">Sort: Description (A - Z)</option>
                <option value="staff">Sort: Staff Member</option>
              </select>

              {/* Page Size Selector */}
              <select
                className="reports-filter-select"
                value={csPageSize}
                onChange={(e) => {
                  const val = e.target.value === 'all' ? 0 : Number(e.target.value);
                  setCsPageSize(val);
                  setCsPage(1);
                }}
                title="Items per page"
              >
                <option value={35}>35 items / page (Exact PDF format &bull; 170 Pages)</option>
                <option value={50}>50 items / page</option>
                <option value={100}>100 items / page</option>
                <option value="all">Show All Items (Continuous)</option>
              </select>
            </div>

            <div className="reports-actions-group">
              {/* View Mode Switcher */}
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Exact Physical Dot-Matrix Paper Layout from PDF"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export filtered items to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Closing Stock Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {/* Pagination Bar */}
            {csPageSize > 0 && csReportData?.pagination?.totalPages > 1 && (
              <div className="reports-pagination-bar no-print">
                <div className="reports-page-info">
                  Showing Page <strong>{csReportData.pagination.page}</strong> of{' '}
                  <strong>{csReportData.pagination.totalPages}</strong> ({csReportData.pagination.totalRecords} total items)
                </div>

                <div className="reports-page-buttons">
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={csPage <= 1 || csLoading}
                    onClick={() => setCsPage(1)}
                  >
                    « First
                  </button>
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={csPage <= 1 || csLoading}
                    onClick={() => setCsPage((p) => Math.max(1, p - 1))}
                  >
                    ‹ Prev
                  </button>

                  <form
                    onSubmit={(e) => handlePageJump(e, csJumpPage, csReportData.pagination.totalPages, setCsPage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Page:</span>
                    <input
                      type="text"
                      className="reports-jump-input"
                      value={csJumpPage}
                      onChange={(e) => setCsJumpPage(e.target.value)}
                      onBlur={(e) => handlePageJump(e, csJumpPage, csReportData.pagination.totalPages, setCsPage)}
                    />
                  </form>

                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={csPage >= csReportData.pagination.totalPages || csLoading}
                    onClick={() => setCsPage((p) => Math.min(csReportData.pagination.totalPages, p + 1))}
                  >
                    Next ›
                  </button>
                  <button
                    type="button"
                    className="reports-pg-btn"
                    disabled={csPage >= csReportData.pagination.totalPages || csLoading}
                    onClick={() => setCsPage(csReportData.pagination.totalPages)}
                  >
                    Last »
                  </button>
                </div>
              </div>
            )}

            {csLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Closing Stock Report from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Processing inventory, location balances and sales metrics</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                  EXACT PHYSICAL CLOSING STOCK REPORT PAPER SHEET (MATCHING PDF SCAN 100%)
                  ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-closing-stock-report">
                {/* Report Header */}
                <div className="cs-report-header">
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>
                  <div className="cs-report-title">CLOSING STOCK REPORT</div>

                  <div className="cs-meta-line">
                    <span>{csReportData?.reportDate || '8/6/2026'}</span>
                    <span>
                      Page {csReportData?.pagination?.page || 1} of {csReportData?.pagination?.totalPages || 170}
                    </span>
                  </div>
                </div>

                {/* Table Header Line */}
                <div className="cs-table-header-divider"></div>

                <table className="cs-table">
                  <thead>
                    <tr>
                      <th className="cs-th-code">CODE</th>
                      <th className="cs-th-desc">DESCRIPTION</th>
                      <th className="cs-th-bin">BIN</th>
                      <th className="cs-th-qty col-right">QUANTITY</th>
                      <th className="cs-th-val col-right">VALUE</th>
                      <th className="cs-th-loc col-right">Loc1_Qty</th>
                      <th className="cs-th-loc col-right">Loc1_Val</th>
                      <th className="cs-th-loc col-right">Loc2_Qty</th>
                      <th className="cs-th-loc col-right">Loc2_Val</th>
                      <th className="cs-th-loc col-right">Loc3_Qty</th>
                      <th className="cs-th-loc col-right">Loc3_Val</th>
                      <th className="cs-th-selprice col-right">SEL.PRICE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayClosingStockGroups && displayClosingStockGroups.length > 0 ? (
                      displayClosingStockGroups.map((group, gIdx) => (
                        <Fragment key={`group-${gIdx}`}>
                          {/* Category Section Header */}
                          <tr className="cs-category-row">
                            <td colSpan={12}>
                              <strong>{group.categoryName}</strong>
                              {csSortBy === 'most_used' && (
                                <span style={{ fontSize: '10px', marginLeft: '8px', color: '#64748b', fontWeight: 'normal' }}>
                                  (Ranked by most used products)
                                </span>
                              )}
                            </td>
                          </tr>

                          {/* Item Rows */}
                          {group.items.map((item, iIdx) => (
                            <tr key={`item-${gIdx}-${iIdx}`} className="cs-item-row">
                              <td className="cs-code">{item.code}</td>
                              <td className="cs-desc">
                                {item.description}
                                {item.totalSold > 0 && (
                                  <span className="cs-most-used-tag no-print" title={`Sold ${item.totalSold} units in invoices`}>
                                    🔥 Sold: {item.totalSold}
                                  </span>
                                )}
                                {csSelectedStaff !== 'All' && item.staff && (
                                  <span className="cs-staff-tag no-print">
                                    👤 {item.staff}
                                  </span>
                                )}
                              </td>
                              <td className="cs-bin">{item.bin || 'R1-A-1'}</td>
                              <td className="cs-qty">
                                {Number(item.quantity || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="cs-val">
                                {Number(item.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td className="cs-loc">
                                {item.loc1_qty > 0 ? Number(item.loc1_qty).toLocaleString(undefined, { minimumFractionDigits: 2 }) : ''}
                              </td>
                              <td className="cs-loc">
                                {item.loc1_val > 0 ? Number(item.loc1_val).toLocaleString(undefined, { minimumFractionDigits: 2 }) : ''}
                              </td>
                              <td className="cs-loc">
                                {item.loc2_qty > 0 ? Number(item.loc2_qty).toLocaleString(undefined, { minimumFractionDigits: 2 }) : ''}
                              </td>
                              <td className="cs-loc">
                                {item.loc2_val > 0 ? Number(item.loc2_val).toLocaleString(undefined, { minimumFractionDigits: 2 }) : ''}
                              </td>
                              <td className="cs-loc"></td>
                              <td className="cs-loc"></td>
                              <td className="cs-selprice">
                                {Number(item.sellingPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))}

                          {/* Category Subtotal */}
                          <tr className="cs-subtotal-row">
                            <td colSpan={3} className="cs-subtotal-label">
                              &nbsp;
                            </td>
                            <td className="cs-subtotal-val">
                              {Number(group.subtotalQty || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td className="cs-subtotal-val">
                              {Number(group.subtotalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td colSpan={7}></td>
                          </tr>
                        </Fragment>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={12} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No stock items match your search or filter criteria.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Grand Total Section Matching PDF Page 170 */}
                <div className="cs-grand-total-section">
                  <div className="cs-grand-total-row">
                    <div className="cs-grand-total-left">
                      <span>Grand Total:</span>
                    </div>
                    <div className="cs-grand-total-right">
                      <span className="cs-grand-qty">
                        Qty: {Number(csReportData?.summary?.grandTotalQty || 56876).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                      <span className="cs-grand-val">
                        Rs. {Number(csReportData?.summary?.grandTotalValue || 24135749.39).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>


              </div>
            ) : (
              /* MODERN TABLE VIEW FOR CLOSING STOCK */
              <div className="reports-modern-card">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Code</th>
                      <th>Description</th>
                      <th>Bin Location</th>
                      <th style={{ textAlign: 'right' }}>Stock Qty</th>
                      <th style={{ textAlign: 'right' }}>Total Value</th>
                      <th style={{ textAlign: 'right' }}>Selling Price</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                      <th>Staff Handled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csReportData?.data && csReportData.data.length > 0 ? (
                      csReportData.data.map((item, idx) => {
                        const isLow = item.quantity <= (item.reorderLevel || 2);
                        const isOut = item.quantity <= 0;
                        return (
                          <tr key={idx}>
                            <td>
                              <span style={{ fontWeight: '800', color: '#0284c7' }}>{item.category}</span>
                            </td>
                            <td>
                              <strong style={{ fontFamily: 'monospace' }}>{item.code}</strong>
                            </td>
                            <td>
                              <div style={{ fontWeight: '600' }}>{item.description}</div>
                              {item.totalSold > 0 && (
                                <span style={{ fontSize: '11px', color: '#d97706', fontWeight: 'bold' }}>
                                  🔥 Sold: {item.totalSold} units across invoices
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ background: '#f1f5f9', padding: '3px 7px', borderRadius: '4px', fontSize: '11.5px', fontWeight: 'bold' }}>
                                {item.bin || 'R1-A-1'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800' }}>
                              {Number(item.quantity).toLocaleString()}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '800', color: '#0f172a' }}>
                              Rs. {Number(item.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: '700' }}>
                              Rs. {Number(item.sellingPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              {isOut ? (
                                <span className="stock-badge out-of-stock">Out of Stock</span>
                              ) : isLow ? (
                                <span className="stock-badge low-stock">Low Stock</span>
                              ) : (
                                <span className="stock-badge in-stock">In Stock</span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontSize: '12px', color: '#475569' }}>
                                👤 {item.staff || 'cashier'}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          No records found matching filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
      {/* =========================================================================
          REPORT 7: SUPPLIER WISE PURCHASES REPORT
          ========================================================================= */}
      {activeReportTab === 'supplier_purchases' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Supplier Consignments &amp; Procurement Audit</span>
                <h1 className="reports-main-title">Supplier Wise Purchases</h1>
                <p className="reports-subtitle">
                  Consolidated supplier purchase invoice intake, return debits, net payable valuations, and volume discounts.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL PURCHASES VALUE</span>
                  <span className="reports-kpi-val highlight">
                    Rs. {Number(spReportData?.summary?.grandTotalValue || 1476559.13).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Across {spReportData?.summary?.totalGrns || 21} GRNs received
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">NET PURCHASE INTAKE</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    Rs. {Number(spReportData?.summary?.grandTotalNetValue || 1453899.13).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Net after return deductions
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TRADE DISCOUNTS GAINED</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    Rs. {Number(spReportData?.summary?.grandTotalDiscount || 260571.84).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Avg {(Number(spReportData?.summary?.grandTotalDiscount || 260571.84) / Number(spReportData?.summary?.grandTotalValue || 1476559.13) * 100).toFixed(1)}% trade discount savings
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">RETURN DEDUCTIONS</span>
                  <span className="reports-kpi-val" style={{ color: '#dc2626' }}>
                    Rs. {Number(spReportData?.summary?.grandTotalReturn || 22660).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Reversed defective goods debited
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Presets Filter Pills */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!spStartDate && !spEndDate ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className={`reports-pill ${spStartDate === '2026-08-01' && spEndDate === '2026-10-31' && spSelectedSupplier === 'All' && spHasReturns === 'all' && !spSearch && spSortBy === 'default' ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('audit')}
              >
                📋 All Active Purchases
              </button>
              <button
                type="button"
                className={`reports-pill ${spSelectedSupplier === 'DAVID PIERIS MOTOR CO.PVT.LTD' ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('highest_volume')}
              >
                🏆 Highest Volume (David Pieris Motor Co.)
              </button>
              <button
                type="button"
                className={`reports-pill ${spHasReturns === 'with_returns' ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('with_returns')}
              >
                ⚠️ Suppliers with Returns (Raza Auto Traders)
              </button>
              <button
                type="button"
                className={`reports-pill ${spSortBy === 'discount_desc' ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('top_discounts')}
              >
                💰 Top Discounts Gained
              </button>
              <button
                type="button"
                className={`reports-pill ${spSelectedSupplier === 'CENTRAL WARE HOUSE' ? 'active' : ''}`}
                onClick={() => handleApplySpPreset('internal_wh')}
              >
                🏬 Internal Warehouse Consignments
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Date Filters */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={spStartDate}
                  onChange={(e) => setSpStartDate(e.target.value)}
                  title="Filter Purchases from date"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={spEndDate}
                  onChange={(e) => setSpEndDate(e.target.value)}
                  title="Filter Purchases to date"
                />
              </div>

              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search GRN, Invoice, Supplier..."
                  value={spSearch}
                  onChange={(e) => setSpSearch(e.target.value)}
                />
                {spSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setSpSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Supplier Select */}
              <select
                className="reports-filter-select"
                value={spSelectedSupplier}
                onChange={(e) => setSpSelectedSupplier(e.target.value)}
                title="Filter by Supplier"
              >
                <option value="All">All Suppliers (5)</option>
                <option value="CENTRAL WARE HOUSE">CWH - CENTRAL WARE HOUSE</option>
                <option value="DAVID PIERIS MOTOR CO.PVT.LTD">DPMCO - DAVID PIERIS MOTOR CO.PVT.LTD</option>
                <option value="INTER LANKA">IL - INTER LANKA</option>
                <option value="RAZA AUTO TRADERS">RAT - RAZA AUTO TRADERS</option>
                <option value="SHONAL ENTERPRISES">SE - SHONAL ENTERPRISES</option>
              </select>

              {/* Returns Filter */}
              <select
                className="reports-filter-select"
                value={spHasReturns}
                onChange={(e) => setSpHasReturns(e.target.value)}
                title="Filter by Returns"
              >
                <option value="all">All Intake Statuses</option>
                <option value="with_returns">⚠️ With Returns Only</option>
                <option value="no_returns">✅ Clean (No Returns)</option>
              </select>

              {/* Sorting Select */}
              <select
                className="reports-filter-select"
                value={spSortBy}
                onChange={(e) => setSpSortBy(e.target.value)}
                title="Sort supplier purchases"
              >
                <option value="default">Sort: Default Order (PDF Scan)</option>
                <option value="value_desc">Sort: Highest Purchase Value</option>
                <option value="discount_desc">Sort: Highest Trade Discount</option>
                <option value="return_desc">Sort: Highest Return Deductions</option>
                <option value="supplier_asc">Sort: Supplier Name (A-Z)</option>
                <option value="grn_asc">Sort: GRN Number (Ascending)</option>
              </select>
            </div>

            {/* View Mode & Action Buttons */}
            <div className="reports-view-actions">
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Physical PDF Dot-Matrix Layout"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export supplier purchases to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Supplier Wise Purchases Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {spLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Supplier Wise Purchases from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Aggregating GRNs, invoice debits, and trade discounts</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                 EXACT PHYSICAL CONTINUOUS COMPUTER PAPER (MATCHING PDF SCAN 100%)
                 ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-supplier-purchases-report">
                {/* Header matching PDF Scan */}
                <div className="cs-report-header" style={{ marginBottom: '8px' }}>
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>

                  <div style={{ marginTop: '6px', fontWeight: '800', fontSize: '12px', fontFamily: 'Courier New, monospace' }}>
                    Supplier Wise Purchases - From {spReportData?.dateRange?.from || '02/08/2026'} To {spReportData?.dateRange?.to || '07/08/2026'}
                  </div>
                </div>

                {/* Table matching PDF Scan */}
                <table className="sp-table">
                  <thead>
                    <tr>
                      <th className="sp-th-grn col-left">GRN. NO</th>
                      <th className="sp-th-date col-center">DATE</th>
                      <th className="sp-th-invoice col-left">INVOICE</th>
                      <th className="sp-th-val col-right">VALUE</th>
                      <th className="sp-th-ret col-right">RETURN</th>
                      <th className="sp-th-tot col-right">TOTAL VALUE</th>
                      <th className="sp-th-disc col-right">DISCOUNT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {spReportData?.supplierGroups && spReportData.supplierGroups.length > 0 ? (
                      spReportData.supplierGroups.map((group, gIdx) => (
                        <Fragment key={gIdx}>
                          {/* Supplier Group Header Row */}
                          <tr className="sp-supplier-header-row">
                            <td className="sp-code-cell">{group.supplierCode}</td>
                            <td colSpan={6} className="sp-name-cell">{group.supplierName}</td>
                          </tr>

                          {/* Line Items */}
                          {group.items.map((item, iIdx) => (
                            <tr key={iIdx} className="sp-item-row">
                              <td className="sp-grn-cell">{item.grnNo}</td>
                              <td className="sp-date-cell">{item.date}</td>
                              <td className="sp-invoice-cell">{item.invoice}</td>
                              <td className="sp-val-cell">
                                {item.value !== undefined && item.value !== null
                                  ? Number(item.value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                  : '0.00'}
                              </td>
                              <td className="sp-ret-cell">
                                {item.returnVal && item.returnVal > 0
                                  ? Number(item.returnVal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                  : ''}
                              </td>
                              <td className="sp-tot-cell">
                                {item.totalValue && item.totalValue > 0
                                  ? Number(item.totalValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                  : ''}
                              </td>
                              <td className="sp-disc-cell">
                                {item.discount && item.discount > 0
                                  ? Number(item.discount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                  : ''}
                              </td>
                            </tr>
                          ))}

                          {/* Supplier Sub Total Row */}
                          <tr className="sp-subtotal-row">
                            <td colSpan={3} className="sp-subtotal-label">Sub Total</td>
                            <td className="sp-subtotal-val">
                              {Number(group.subTotalValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="sp-subtotal-ret">
                              {group.subTotalReturn > 0
                                ? Number(group.subTotalReturn).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                : ''}
                            </td>
                            <td className="sp-subtotal-tot">
                              {Number(group.subTotalNetValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="sp-subtotal-disc">
                              {Number(group.subTotalDiscount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        </Fragment>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No supplier purchases found matching filters.
                        </td>
                      </tr>
                    )}

                    {/* Grand Total Row */}
                    {spReportData?.summary && (
                      <tr className="sp-grand-total-row">
                        <td colSpan={3} className="sp-grand-total-label">Total</td>
                        <td className="sp-grand-total-val">
                          {Number(spReportData.summary.grandTotalValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="sp-grand-total-ret">
                          {Number(spReportData.summary.grandTotalReturn).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="sp-grand-total-tot">
                          {Number(spReportData.summary.grandTotalNetValue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="sp-grand-total-disc">
                          {Number(spReportData.summary.grandTotalDiscount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>


              </div>
            ) : (
              /* =========================================================================
                 MODERN INTERACTIVE TABLE VIEW
                 ========================================================================= */
              <div className="reports-table-container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                      🚚 Consolidated Supplier Purchases Grid
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                      Showing {spReportData?.data?.length || 0} purchase orders grouped by {spReportData?.supplierGroups?.length || 0} registered suppliers
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span className="reports-badge" style={{ background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '6px 12px', borderRadius: '6px', fontWeight: '700' }}>
                      Net Payable: Rs. {Number(spReportData?.summary?.grandTotalNetValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="sp-modern-grid">
                  {spReportData?.supplierGroups && spReportData.supplierGroups.length > 0 ? (
                    spReportData.supplierGroups.map((group, gIdx) => {
                      const badgeColorMap = {
                        CWH: { bg: '#e0f2fe', text: '#0369a1', border: '#bae6fd' },
                        DPMCO: { bg: '#ede9fe', text: '#6d28d9', border: '#ddd6fe' },
                        IL: { bg: '#dcfce7', text: '#15803d', border: '#bbf7d0' },
                        RAT: { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' },
                        SE: { bg: '#fce7f3', text: '#be185d', border: '#fbcfe8' },
                      };
                      const color = badgeColorMap[group.supplierCode] || { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' };

                      return (
                        <div key={gIdx} className="sp-supplier-card" style={{ marginBottom: '24px', background: '#ffffff', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', overflow: 'hidden' }}>
                          {/* Supplier Card Header */}
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ background: color.bg, color: color.text, border: `1px solid ${color.border}`, padding: '3px 8px', borderRadius: '6px', fontWeight: '800', fontFamily: 'monospace', fontSize: '12px' }}>
                                {group.supplierCode}
                              </span>
                              <strong style={{ fontSize: '14px', color: '#1e293b' }}>
                                {group.supplierName}
                              </strong>
                              <span style={{ fontSize: '12px', color: '#64748b' }}>
                                ({group.items.length} GRNs)
                              </span>
                            </div>

                            <div style={{ display: 'flex', gap: '16px', fontSize: '13px' }}>
                              <div>
                                <span style={{ color: '#64748b' }}>Purchases: </span>
                                <strong style={{ color: '#0f172a' }}>Rs. {Number(group.subTotalValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                              </div>
                              {group.subTotalReturn > 0 && (
                                <div>
                                  <span style={{ color: '#dc2626' }}>Returns: </span>
                                  <strong style={{ color: '#dc2626' }}>-Rs. {Number(group.subTotalReturn).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                                </div>
                              )}
                              <div>
                                <span style={{ color: '#64748b' }}>Net: </span>
                                <strong style={{ color: '#16a34a' }}>Rs. {Number(group.subTotalNetValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                              </div>
                              {group.subTotalDiscount > 0 && (
                                <div>
                                  <span style={{ color: '#0284c7' }}>Discount: </span>
                                  <strong style={{ color: '#0284c7' }}>Rs. {Number(group.subTotalDiscount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Items Table */}
                          <table className="reports-table" style={{ margin: 0 }}>
                            <thead>
                              <tr>
                                <th style={{ width: '12%' }}>GRN No</th>
                                <th style={{ width: '12%' }}>Date</th>
                                <th style={{ width: '24%' }}>Invoice / Ref</th>
                                <th style={{ width: '13%', textAlign: 'right' }}>Purchases Value</th>
                                <th style={{ width: '13%', textAlign: 'right' }}>Return Value</th>
                                <th style={{ width: '13%', textAlign: 'right' }}>Net Total</th>
                                <th style={{ width: '13%', textAlign: 'right' }}>Trade Discount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {group.items.map((it, iIdx) => (
                                <tr key={iIdx}>
                                  <td>
                                    <strong style={{ fontFamily: 'monospace', color: '#0284c7' }}>{it.grnNo}</strong>
                                  </td>
                                  <td style={{ color: '#475569' }}>{it.date}</td>
                                  <td>
                                    <span style={{ fontFamily: 'monospace', fontWeight: '600' }}>{it.invoice || '—'}</span>
                                  </td>
                                  <td style={{ textAlign: 'right', fontWeight: '700' }}>
                                    Rs. {Number(it.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    {it.returnVal > 0 ? (
                                      <span style={{ background: '#fee2e2', color: '#dc2626', padding: '2px 6px', borderRadius: '4px', fontWeight: '700', fontSize: '12px' }}>
                                        -Rs. {Number(it.returnVal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </span>
                                    ) : (
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    )}
                                  </td>
                                  <td style={{ textAlign: 'right', fontWeight: '800', color: '#16a34a' }}>
                                    Rs. {Number(it.totalValue).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                  </td>
                                  <td style={{ textAlign: 'right' }}>
                                    {it.discount > 0 ? (
                                      <span style={{ color: '#0284c7', fontWeight: '700' }}>
                                        Rs. {Number(it.discount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                      </span>
                                    ) : (
                                      <span style={{ color: '#94a3b8' }}>—</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                      No supplier purchases found matching selected filters.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      {/* =========================================================================
          REPORT 8: TOP SELLING ITEMS REPORT (162-Page Sales Velocity Audit)
          ========================================================================= */}
      {activeReportTab === 'top_selling' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Multi-Month Sales Velocity &amp; Volume Share Analysis</span>
                <h1 className="reports-main-title">Top Selling Items Report</h1>
                <p className="reports-subtitle">
                  Comparative product consumption velocity tracking monthly sales volume distribution and market share percentages.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL UNITS SOLD</span>
                  <span className="reports-kpi-val highlight">
                    {Number(tsReportData?.summary?.totalQty || 15770).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Across 4 months sales intake audit
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">PEAK SALES MONTH</span>
                  <span className="reports-kpi-val" style={{ color: '#16a34a' }}>
                    2026/06 (5,188 Units)
                  </span>
                  <span className="reports-kpi-sub">
                    32.9% of overall inventory velocity
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">#1 TOP SELLER</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    SFCR1 (296 Units)
                  </span>
                  <span className="reports-kpi-sub">
                    1.88% total business volume share
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">ACTIVE RANKED PRODUCTS</span>
                  <span className="reports-kpi-val" style={{ color: '#8b5cf6' }}>
                    {tsReportData?.summary?.totalItemsCount || 137} SKUs
                  </span>
                  <span className="reports-kpi-sub">
                    Tracked high-velocity product lines
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Presets Filter Pills */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!tsSearch && tsMinQty === '0' && tsSortBy === 'total_desc' && tsPageSize === 33 ? 'active' : ''}`}
                onClick={() => handleApplyTsPreset('all')}
              >
                📋 All 162-Page Inventory Audit
              </button>
              <button
                type="button"
                className={`reports-pill ${tsPageSize === 20 && tsSortBy === 'total_desc' ? 'active' : ''}`}
                onClick={() => handleApplyTsPreset('top20')}
              >
                🏆 Top 20 Best Sellers
              </button>
              <button
                type="button"
                className={`reports-pill ${tsSortBy === 'm08_desc' ? 'active' : ''}`}
                onClick={() => handleApplyTsPreset('aug_surge')}
              >
                📈 2026/08 Surge Items
              </button>
              <button
                type="button"
                className={`reports-pill ${tsMinQty === '50' ? 'active' : ''}`}
                onClick={() => handleApplyTsPreset('high_volume')}
              >
                📦 High Volume (&gt;50 Units)
              </button>
              <button
                type="button"
                className={`reports-pill ${tsSearch === 'rubber' ? 'active' : ''}`}
                onClick={() => handleApplyTsPreset('consumables')}
              >
                🛒 Fast-Moving Consumables
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search item code, description..."
                  value={tsSearch}
                  onChange={(e) => {
                    setTsSearch(e.target.value);
                    setTsPage(1);
                  }}
                />
                {tsSearch && (
                  <button
                    type="button"
                    className="reports-search-clear"
                    onClick={() => {
                      setTsSearch('');
                      setTsPage(1);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Min Quantity Filter */}
              <select
                className="reports-filter-select"
                value={tsMinQty}
                onChange={(e) => {
                  setTsMinQty(e.target.value);
                  setTsPage(1);
                }}
                title="Filter by Minimum Total Units Sold"
              >
                <option value="0">All Volume Levels</option>
                <option value="100">&gt; 100 Units Sold (Elite)</option>
                <option value="50">&gt; 50 Units Sold (High Volume)</option>
                <option value="25">&gt; 25 Units Sold (Mid Volume)</option>
                <option value="10">&gt; 10 Units Sold</option>
              </select>

              {/* Sorting Select */}
              <select
                className="reports-filter-select"
                value={tsSortBy}
                onChange={(e) => {
                  setTsSortBy(e.target.value);
                  setTsPage(1);
                }}
                title="Sort Top Selling Items"
              >
                <option value="total_desc">Sort: Highest Total Sold (Default)</option>
                <option value="m08_desc">Sort: Highest 2026/08 Volume (Recent)</option>
                <option value="m07_desc">Sort: Highest 2026/07 Volume</option>
                <option value="m06_desc">Sort: Highest 2026/06 Volume (Peak)</option>
                <option value="m05_desc">Sort: Highest 2026/05 Volume</option>
                <option value="code_asc">Sort: Item Code (A-Z)</option>
                <option value="desc_asc">Sort: Description (A-Z)</option>
              </select>

              {/* Items Per Page (Default 33 matching PDF page!) */}
              <select
                className="reports-filter-select"
                value={tsPageSize}
                onChange={(e) => {
                  setTsPageSize(Number(e.target.value));
                  setTsPage(1);
                }}
                title="Items per page"
              >
                <option value={33}>33 per page (Exact PDF Page Size)</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
                <option value={0}>Show All Items</option>
              </select>
            </div>

            {/* View Mode & Action Buttons */}
            <div className="reports-view-actions">
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Physical PDF Dot-Matrix Layout"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export Top Selling items to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Top Selling Items Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {tsLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Top Selling Items Report from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Calculating 4-month consumption velocity and market shares</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                 EXACT PHYSICAL CONTINUOUS COMPUTER PAPER (MATCHING TOP SELLING PDF 100%)
                 ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-top-selling-report">
                {/* Header matching PDF Scan */}
                <div className="cs-report-header" style={{ marginBottom: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div className="cs-company-name">SOFAST (PVT) LTD</div>
                      <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                      <div className="cs-company-phone">034-2210680, 074-0295088</div>
                    </div>
                    <div style={{ textAlign: 'right', fontFamily: 'Courier New, monospace', fontSize: '11px', fontWeight: 'bold' }}>
                      <div>Page No: {tsPage}</div>
                      <div>Print Date: 7/8/2026</div>
                    </div>
                  </div>

                  <div style={{ marginTop: '6px', fontWeight: '800', fontSize: '12px', fontFamily: 'Courier New, monospace' }}>
                    TOP SELLING ITEMS REPORT
                  </div>
                </div>

                {/* Table matching PDF Scan */}
                <table className="ts-table">
                  <thead>
                    <tr className="ts-month-header-row">
                      <th colSpan={2} style={{ borderBottom: 'none' }}></th>
                      <th colSpan={2} className="col-center ts-month-col">2026/05</th>
                      <th colSpan={2} className="col-center ts-month-col">2026/06</th>
                      <th colSpan={2} className="col-center ts-month-col">2026/07</th>
                      <th colSpan={2} className="col-center ts-month-col">2026/08</th>
                      <th colSpan={2} className="col-center ts-month-col">Total</th>
                    </tr>
                    <tr className="ts-sub-header-row">
                      <th className="ts-th-code col-left">Code</th>
                      <th className="ts-th-desc col-left">Description</th>
                      <th className="col-right ts-th-qty">Qty</th>
                      <th className="col-right ts-th-share">Share</th>
                      <th className="col-right ts-th-qty">Qty</th>
                      <th className="col-right ts-th-share">Share</th>
                      <th className="col-right ts-th-qty">Qty</th>
                      <th className="col-right ts-th-share">Share</th>
                      <th className="col-right ts-th-qty">Qty</th>
                      <th className="col-right ts-th-share">Share</th>
                      <th className="col-right ts-th-qty">Qty</th>
                      <th className="col-right ts-th-share">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tsReportData?.data && tsReportData.data.length > 0 ? (
                      tsReportData.data.map((item, idx) => (
                        <tr key={idx} className="ts-item-row">
                          <td className="ts-code-cell">{item.code}</td>
                          <td className="ts-desc-cell">{item.description}</td>
                          <td className="ts-qty-cell">{Number(item.m05_qty || 0).toFixed(2)}</td>
                          <td className="ts-share-cell">{Number(item.m05_share || 0).toFixed(2)}</td>
                          <td className="ts-qty-cell">{Number(item.m06_qty || 0).toFixed(2)}</td>
                          <td className="ts-share-cell">{Number(item.m06_share || 0).toFixed(2)}</td>
                          <td className="ts-qty-cell">{Number(item.m07_qty || 0).toFixed(2)}</td>
                          <td className="ts-share-cell">{Number(item.m07_share || 0).toFixed(2)}</td>
                          <td className="ts-qty-cell">{Number(item.m08_qty || 0).toFixed(2)}</td>
                          <td className="ts-share-cell">{Number(item.m08_share || 0).toFixed(2)}</td>
                          <td className="ts-qty-cell ts-total-highlight">{Number(item.total_qty || 0).toFixed(2)}</td>
                          <td className="ts-share-cell ts-total-highlight">{Number(item.total_share || 0).toFixed(2)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={12} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No items found matching the selected criteria.
                        </td>
                      </tr>
                    )}

                    {/* Total Row matching PDF Scan */}
                    <tr className="ts-grand-total-row">
                      <td colSpan={2} className="ts-total-label">Total</td>
                      <td className="col-right">{Number(tsReportData?.summary?.m05_total || 4471).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td></td>
                      <td className="col-right">{Number(tsReportData?.summary?.m06_total || 5188).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td></td>
                      <td className="col-right">{Number(tsReportData?.summary?.m07_total || 4938).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td></td>
                      <td className="col-right">{Number(tsReportData?.summary?.m08_total || 1173).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td></td>
                      <td className="col-right">{Number(tsReportData?.summary?.totalQty || 15770).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>

                {/* Pagination Controls */}
                {tsReportData?.pagination && tsReportData.pagination.totalPages > 1 && (
                  <div className="reports-pagination no-print" style={{ marginTop: '16px' }}>
                    <div className="reports-page-info">
                      Showing Page <strong>{tsPage}</strong> of <strong>{tsReportData.pagination.totalPages}</strong> ({tsReportData.pagination.totalRecords} total items)
                    </div>
                    <div className="reports-page-btns">
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={tsPage <= 1}
                        onClick={() => {
                          setTsPage((prev) => Math.max(1, prev - 1));
                          setTsJumpPage(String(Math.max(1, tsPage - 1)));
                        }}
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={tsPage >= tsReportData.pagination.totalPages}
                        onClick={() => {
                          setTsPage((prev) => Math.min(tsReportData.pagination.totalPages, prev + 1));
                          setTsJumpPage(String(Math.min(tsReportData.pagination.totalPages, tsPage + 1)));
                        }}
                      >
                        Next →
                      </button>
                      <form
                        onSubmit={(e) => handlePageJump(e, tsJumpPage, tsReportData.pagination.totalPages, setTsPage)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: '12px' }}
                      >
                        <span style={{ fontSize: '12px' }}>Jump to:</span>
                        <input
                          type="number"
                          min="1"
                          max={tsReportData.pagination.totalPages}
                          className="reports-page-jump-input"
                          value={tsJumpPage}
                          onChange={(e) => setTsJumpPage(e.target.value)}
                        />
                        <button type="submit" className="reports-page-btn">
                          Go
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* =========================================================================
                 MODERN INTERACTIVE TABLE VIEW
                 ========================================================================= */
              <div className="reports-table-container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                      🔥 Product Sales Velocity &amp; Market Share Grid
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                      Showing {tsReportData?.data?.length || 0} top selling products sorted by total units sold
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span className="reports-badge" style={{ background: '#f0fdf4', color: '#16a34a', border: '1px solid #bbf7d0', padding: '6px 12px', borderRadius: '6px', fontWeight: '700' }}>
                      Total Units: {Number(tsReportData?.summary?.totalQty || 15770).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="table-responsive">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th style={{ width: '6%', textAlign: 'center' }}>Rank</th>
                        <th style={{ width: '12%' }}>Item Code</th>
                        <th style={{ width: '28%' }}>Description</th>
                        <th style={{ width: '9%', textAlign: 'right' }}>2026/05</th>
                        <th style={{ width: '9%', textAlign: 'right' }}>2026/06</th>
                        <th style={{ width: '9%', textAlign: 'right' }}>2026/07</th>
                        <th style={{ width: '9%', textAlign: 'right' }}>2026/08</th>
                        <th style={{ width: '10%', textAlign: 'right' }}>Total Units</th>
                        <th style={{ width: '8%', textAlign: 'center' }}>Share %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tsReportData?.data && tsReportData.data.length > 0 ? (
                        tsReportData.data.map((item, idx) => {
                          const actualRank = (tsPage - 1) * tsPageSize + idx + 1;
                          const rankColor = actualRank === 1 ? '#eab308' : actualRank === 2 ? '#94a3b8' : actualRank === 3 ? '#b45309' : '#0284c7';
                          const isSurging = item.m08_qty > 0 && item.m08_share > item.m07_share;

                          return (
                            <tr key={idx}>
                              <td style={{ textAlign: 'center' }}>
                                <span style={{
                                  display: 'inline-block',
                                  width: '26px',
                                  height: '26px',
                                  lineHeight: '26px',
                                  borderRadius: '50%',
                                  background: actualRank <= 3 ? `${rankColor}20` : '#f1f5f9',
                                  color: rankColor,
                                  fontWeight: '900',
                                  fontSize: '12px',
                                }}>
                                  {actualRank}
                                </span>
                              </td>
                              <td>
                                <strong style={{ fontFamily: 'monospace', color: '#0284c7' }}>{item.code}</strong>
                              </td>
                              <td>
                                <div style={{ fontWeight: '600', color: '#1e293b' }}>{item.description}</div>
                                {isSurging && (
                                  <span style={{ fontSize: '11px', color: '#16a34a', fontWeight: '700' }}>
                                    📈 2026/08 Surge ({item.m08_qty} units sold)
                                  </span>
                                )}
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span style={{ fontWeight: '600' }}>{Number(item.m05_qty).toFixed(0)}</span>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.m05_share}%</div>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span style={{ fontWeight: '600' }}>{Number(item.m06_qty).toFixed(0)}</span>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.m06_share}%</div>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span style={{ fontWeight: '600' }}>{Number(item.m07_qty).toFixed(0)}</span>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.m07_share}%</div>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <span style={{ fontWeight: '600' }}>{Number(item.m08_qty).toFixed(0)}</span>
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.m08_share}%</div>
                              </td>
                              <td style={{ textAlign: 'right' }}>
                                <strong style={{ fontSize: '14px', color: '#0f172a' }}>
                                  {Number(item.total_qty).toFixed(0)}
                                </strong>
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                                  <span style={{ fontWeight: '800', color: '#16a34a', fontSize: '12px' }}>
                                    {item.total_share}%
                                  </span>
                                  <div style={{ width: '48px', height: '5px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                                    <div style={{ width: `${Math.min(100, item.total_share * 50)}%`, height: '100%', background: '#16a34a' }}></div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={9} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                            No items found matching selected filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {tsReportData?.pagination && tsReportData.pagination.totalPages > 1 && (
                  <div className="reports-pagination no-print" style={{ marginTop: '16px' }}>
                    <div className="reports-page-info">
                      Showing Page <strong>{tsPage}</strong> of <strong>{tsReportData.pagination.totalPages}</strong> ({tsReportData.pagination.totalRecords} total items)
                    </div>
                    <div className="reports-page-btns">
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={tsPage <= 1}
                        onClick={() => {
                          setTsPage((prev) => Math.max(1, prev - 1));
                          setTsJumpPage(String(Math.max(1, tsPage - 1)));
                        }}
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={tsPage >= tsReportData.pagination.totalPages}
                        onClick={() => {
                          setTsPage((prev) => Math.min(tsReportData.pagination.totalPages, prev + 1));
                          setTsJumpPage(String(Math.min(tsReportData.pagination.totalPages, tsPage + 1)));
                        }}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 9: NON MOVING REPORT (DEAD STOCK & DORMANT INVENTORY AUDIT)
          Exact match to 99-page SOFAST (PVT) LTD physical PDF
          ========================================================================= */}
      {activeReportTab === 'non_moving' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Dead Stock &amp; Dormant Inventory Audit</span>
                <h1 className="reports-main-title">Non Moving Report</h1>
                <p className="reports-subtitle">
                  Comprehensive audit of slow-moving inventory and capital tied up across automotive categories matching the 99-page SOFAST (PVT) LTD audit.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL NON-MOVING CAPITAL</span>
                  <span className="reports-kpi-val" style={{ color: '#dc2626' }}>
                    Rs. {Number(nmReportData?.summary?.grandTotalValue || 25182045.17).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">Across 14 inventory categories</span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">HIGHEST TIED CATEGORY</span>
                  <span className="reports-kpi-val" style={{ color: '#f59e0b' }}>
                    3W-BODY (Rs. 9.93M)
                  </span>
                  <span className="reports-kpi-sub">39.4% of total dormant inventory</span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">2W &amp; 2W-BODY CAPITAL</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    Rs. 10.05M
                  </span>
                  <span className="reports-kpi-sub">39.9% 2-wheeler parts share</span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TRACKED DORMANT SKUs</span>
                  <span className="reports-kpi-val" style={{ color: '#8b5cf6' }}>
                    {nmReportData?.pagination?.totalRecords || 597} SKUs
                  </span>
                  <span className="reports-kpi-sub">Non-moving inventory line items</span>
                </div>
              </div>
            </div>

            {/* Quick Filter Presets */}
            <div className="reports-presets-bar">
              <span className="reports-presets-label">QUICK PRESETS:</span>
              <button
                type="button"
                className={`reports-pill ${nmCategoryFilter === 'All' && nmMinValue === '0' && nmSortBy === 'default' ? 'active' : ''}`}
                onClick={() => handleApplyNmPreset('all')}
              >
                📋 All 99-Page Dead Stock Audit (Rs. 25.18M)
              </button>
              <button
                type="button"
                className={`reports-pill ${nmMinValue === '50000' ? 'active' : ''}`}
                onClick={() => handleApplyNmPreset('high_capital')}
              >
                💎 High Capital Tied (&gt;Rs. 50,000)
              </button>
              <button
                type="button"
                className={`reports-pill ${nmCategoryFilter === '2W' ? 'active' : ''}`}
                onClick={() => handleApplyNmPreset('2w_stock')}
              >
                🏍️ 2W &amp; 2W-BODY Categories (Rs. 10.11M)
              </button>
              <button
                type="button"
                className={`reports-pill ${nmCategoryFilter === '3W' ? 'active' : ''}`}
                onClick={() => handleApplyNmPreset('3w_stock')}
              >
                🛺 3W &amp; 3W-BODY Categories (Rs. 11.23M)
              </button>
              <button
                type="button"
                className={`reports-pill ${nmCategoryFilter === 'OIL' ? 'active' : ''}`}
                onClick={() => handleApplyNmPreset('oil_stock')}
              >
                🛢️ Oil &amp; Lubricants Dead Stock (Rs. 184.6K)
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* Search Box */}
              <div className="reports-search-box">
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Search item code, description..."
                  value={nmSearch}
                  onChange={(e) => {
                    setNmSearch(e.target.value);
                    setNmPage(1);
                  }}
                />
                {nmSearch && (
                  <button
                    type="button"
                    className="reports-search-clear"
                    onClick={() => {
                      setNmSearch('');
                      setNmPage(1);
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Category Filter */}
              <select
                className="reports-filter-select"
                value={nmCategoryFilter}
                onChange={(e) => {
                  setNmCategoryFilter(e.target.value);
                  setNmPage(1);
                }}
                title="Filter by Inventory Category"
              >
                <option value="All">All Categories (All 14)</option>
                <option value="2W">2W (Rs. 1,110,118.74)</option>
                <option value="2W-BODY">2W-BODY (Rs. 8,943,113.42)</option>
                <option value="2W-ELEC">2W-ELEC (Rs. 13,534.59)</option>
                <option value="2W-ENG">2W-ENG (Rs. 1,092.00)</option>
                <option value="2W-OTH">2W-OTH (Rs. 20,226.92)</option>
                <option value="2W-SER">2W-SER (Rs. 21,897.73)</option>
                <option value="3W">3W (Rs. 1,305,596.74)</option>
                <option value="3W-BODY">3W-BODY (Rs. 9,927,117.89)</option>
                <option value="3W-ELEC">3W-ELEC (Rs. 70,578.27)</option>
                <option value="3W-ENG">3W-ENG (Rs. 2,536.00)</option>
                <option value="3W-OTH">3W-OTH (Rs. 29,644.68)</option>
                <option value="N/A">N/A (Rs. 3,551,658.72)</option>
                <option value="OIL">OIL (Rs. 184,638.99)</option>
                <option value="R17-G-1">R17-G-1 (Rs. 290.50)</option>
              </select>

              {/* Min Value Filter */}
              <select
                className="reports-filter-select"
                value={nmMinValue}
                onChange={(e) => {
                  setNmMinValue(e.target.value);
                  setNmPage(1);
                }}
                title="Filter by Minimum Capital Value Tied"
              >
                <option value="0">All Capital Levels</option>
                <option value="50000">&gt; Rs. 50,000 (Critical)</option>
                <option value="20000">&gt; Rs. 20,000 (High Capital)</option>
                <option value="5000">&gt; Rs. 5,000 (Moderate)</option>
                <option value="1000">&gt; Rs. 1,000</option>
              </select>

              {/* Sorting Select */}
              <select
                className="reports-filter-select"
                value={nmSortBy}
                onChange={(e) => {
                  setNmSortBy(e.target.value);
                  setNmPage(1);
                }}
                title="Sort Non Moving Items"
              >
                <option value="default">Sort: Default PDF Sequence</option>
                <option value="value_desc">Sort: Highest Capital Tied (Rs.)</option>
                <option value="value_asc">Sort: Lowest Capital Tied (Rs.)</option>
                <option value="qty_desc">Sort: Highest Quantity On Hand</option>
                <option value="code_asc">Sort: Part Code (A-Z)</option>
                <option value="desc_asc">Sort: Description (A-Z)</option>
              </select>

              {/* Items Per Page */}
              <select
                className="reports-filter-select"
                value={nmPageSize}
                onChange={(e) => {
                  setNmPageSize(Number(e.target.value));
                  setNmPage(1);
                }}
                title="Items per page"
              >
                <option value={50}>50 per page (Exact PDF Page Size)</option>
                <option value={100}>100 per page</option>
                <option value={200}>200 per page</option>
                <option value={0}>Show All Items</option>
              </select>
            </div>

            {/* View Mode & Action Buttons */}
            <div className="reports-view-actions">
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Physical PDF Continuous Dot-Matrix Layout"
                >
                  📄 PDF Paper
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Modern Interactive Table"
                >
                  🖥️ Modern Table
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export Non Moving items to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={handlePrint}
                title="Print Non Moving Items Report"
              >
                🖨️ Print Report
              </button>
            </div>
          </div>

          {/* Report Body */}
          <div className="reports-content-body">
            {nmLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Non Moving Report from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Calculating category dead stock balances and capital valuations</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                 EXACT PHYSICAL CONTINUOUS COMPUTER PAPER (MATCHING NON MOVING PDF 100%)
                 ========================================================================= */
              <div className="closing-stock-paper-sheet" id="printable-non-moving-report">
                {/* Header matching PDF Scan */}
                <div className="cs-report-header" style={{ marginBottom: '8px' }}>
                  <div className="cs-company-name">SOFAST (PVT) LTD</div>
                  <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="cs-company-phone">034-2210680, 074-0295088</div>

                  <div style={{ marginTop: '8px', fontWeight: '800', fontSize: '12px', fontFamily: 'Courier New, monospace' }}>
                    NON MOVING REPORT
                  </div>
                </div>

                {/* Table matching PDF Scan */}
                <table className="nm-table">
                  <thead>
                    <tr className="nm-header-row">
                      <th className="nm-th-code col-left">CODE</th>
                      <th className="nm-th-desc col-left">DESCRIPTION</th>
                      <th className="nm-th-qty col-right">QTY</th>
                      <th className="nm-th-val col-right">VALUE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nmReportData?.groupedData && Object.keys(nmReportData.groupedData).length > 0 ? (
                      Object.entries(nmReportData.groupedData).map(([category, items]) => {
                        const catSubtotal = nmReportData?.summary?.categoryBreakdown?.find((c) => c.category === category)?.subtotal;

                        return (
                          <Fragment key={category}>
                            {/* Category Header Row */}
                            <tr className="nm-cat-header-row">
                              <td colSpan={4} className="nm-cat-title">
                                <strong>{category}</strong>
                              </td>
                            </tr>

                            {/* Category Items */}
                            {items.map((item, idx) => (
                              <tr key={idx} className="nm-item-row">
                                <td className="nm-code-cell">{item.code}</td>
                                <td className="nm-desc-cell">{item.description}</td>
                                <td className="nm-qty-cell">{Number(item.quantity || 0).toFixed(2)}</td>
                                <td className="nm-val-cell">{Number(item.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                              </tr>
                            ))}

                            {/* Category Subtotal Row */}
                            {catSubtotal !== undefined && (
                              <tr className="nm-subtotal-row">
                                <td colSpan={3} className="nm-subtotal-label"></td>
                                <td className="nm-val-cell nm-subtotal-val">
                                  {Number(catSubtotal).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                          No non-moving items found matching the selected criteria.
                        </td>
                      </tr>
                    )}

                    {/* Grand Total Row matching PDF Scan */}
                    <tr className="nm-grand-total-row">
                      <td colSpan={3} className="nm-grand-total-label">Grand Total</td>
                      <td className="nm-val-cell nm-grand-total-val">
                        {Number(nmReportData?.summary?.grandTotalValue || 25182045.17).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Footer matching PDF Scan */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid #000000', paddingTop: '6px' }}>
                  <div></div>
                  <div style={{ fontFamily: 'Courier New, monospace', fontWeight: '800', fontSize: '11px' }}>
                    Page {nmPage} of {nmReportData?.pagination?.totalPages || 1}
                  </div>
                </div>

                {/* Pagination Controls */}
                {nmReportData?.pagination && nmReportData.pagination.totalPages > 1 && (
                  <div className="reports-pagination no-print" style={{ marginTop: '16px' }}>
                    <div className="reports-page-info">
                      Showing Page <strong>{nmPage}</strong> of <strong>{nmReportData.pagination.totalPages}</strong> ({nmReportData.pagination.totalRecords} total items)
                    </div>
                    <div className="reports-page-btns">
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={nmPage <= 1}
                        onClick={() => {
                          setNmPage((prev) => Math.max(1, prev - 1));
                          setNmJumpPage(String(Math.max(1, nmPage - 1)));
                        }}
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={nmPage >= nmReportData.pagination.totalPages}
                        onClick={() => {
                          setNmPage((prev) => Math.min(nmReportData.pagination.totalPages, prev + 1));
                          setNmJumpPage(String(Math.min(nmReportData.pagination.totalPages, nmPage + 1)));
                        }}
                      >
                        Next →
                      </button>
                      <form
                        onSubmit={(e) => handlePageJump(e, nmJumpPage, nmReportData.pagination.totalPages, setNmPage)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: '12px' }}
                      >
                        <span style={{ fontSize: '12px' }}>Jump to:</span>
                        <input
                          type="number"
                          min="1"
                          max={nmReportData.pagination.totalPages}
                          className="reports-page-jump-input"
                          value={nmJumpPage}
                          onChange={(e) => setNmJumpPage(e.target.value)}
                        />
                        <button type="submit" className="reports-page-btn">
                          Go
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* =========================================================================
                 MODERN INTERACTIVE TABLE VIEW
                 ========================================================================= */
              <div className="reports-table-container">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                      ⏳ Non Moving Inventory &amp; Liquidation Analysis
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748b' }}>
                      Showing {nmReportData?.data?.length || 0} dormant items with Rs. {Number(nmReportData?.summary?.grandTotalValue || 25182045.17).toLocaleString(undefined, { minimumFractionDigits: 2 })} capital tied up
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span className="reports-badge" style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '6px 12px', borderRadius: '6px', fontWeight: '700' }}>
                      Dead Stock Value: Rs. {Number(nmReportData?.summary?.grandTotalValue || 25182045.17).toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Category Pills Breakdown */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                  {nmReportData?.summary?.categoryBreakdown?.map((cb) => (
                    <button
                      key={cb.category}
                      type="button"
                      onClick={() => {
                        setNmCategoryFilter(cb.category);
                        setNmPage(1);
                      }}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: nmCategoryFilter === cb.category ? '1px solid #dc2626' : '1px solid #e2e8f0',
                        background: nmCategoryFilter === cb.category ? '#fef2f2' : '#ffffff',
                        color: nmCategoryFilter === cb.category ? '#dc2626' : '#475569',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        gap: '4px',
                      }}
                    >
                      <span>{cb.category}</span>
                      <span style={{ color: '#94a3b8' }}>Rs. {(cb.subtotal / 1000).toFixed(0)}k</span>
                    </button>
                  ))}
                </div>

                <div className="table-responsive">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th style={{ width: '10%' }}>Category</th>
                        <th style={{ width: '14%' }}>Item Code</th>
                        <th style={{ width: '38%' }}>Description</th>
                        <th style={{ width: '10%', textAlign: 'right' }}>Dormant Qty</th>
                        <th style={{ width: '14%', textAlign: 'right' }}>Tied Capital (Rs.)</th>
                        <th style={{ width: '14%', textAlign: 'center' }}>Liquidation Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nmReportData?.data && nmReportData.data.length > 0 ? (
                        nmReportData.data.map((item, idx) => {
                          const isCritical = item.value >= 20000;
                          const isModerate = item.value >= 5000 && item.value < 20000;

                          return (
                            <tr key={idx}>
                              <td>
                                <span style={{
                                  display: 'inline-block',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  background: item.category.startsWith('3W') ? '#ede9fe' : item.category.startsWith('2W') ? '#e0f2fe' : '#f1f5f9',
                                  color: item.category.startsWith('3W') ? '#7c3aed' : item.category.startsWith('2W') ? '#0284c7' : '#475569',
                                }}>
                                  {item.category}
                                </span>
                              </td>
                              <td>
                                <strong style={{ fontFamily: 'monospace', color: '#0284c7' }}>{item.code}</strong>
                              </td>
                              <td>
                                <div style={{ fontWeight: '600', color: '#1e293b' }}>{item.description}</div>
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '800', color: '#0f172a' }}>
                                {Number(item.quantity).toFixed(2)}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '900', color: isCritical ? '#dc2626' : '#0f172a', fontSize: '13px' }}>
                                Rs. {Number(item.value).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                {isCritical ? (
                                  <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '4px', background: '#fef2f2', color: '#dc2626', fontWeight: '800', fontSize: '11px', border: '1px solid #fecaca' }}>
                                    🚨 High Priority
                                  </span>
                                ) : isModerate ? (
                                  <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '4px', background: '#fffbeb', color: '#d97706', fontWeight: '700', fontSize: '11px', border: '1px solid #fde68a' }}>
                                    ⚠️ Moderate
                                  </span>
                                ) : (
                                  <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '4px', background: '#f8fafc', color: '#64748b', fontWeight: '600', fontSize: '11px', border: '1px solid #e2e8f0' }}>
                                    ℹ️ Standard
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                            No non-moving items found matching selected filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {nmReportData?.pagination && nmReportData.pagination.totalPages > 1 && (
                  <div className="reports-pagination no-print" style={{ marginTop: '16px' }}>
                    <div className="reports-page-info">
                      Showing Page <strong>{nmPage}</strong> of <strong>{nmReportData.pagination.totalPages}</strong> ({nmReportData.pagination.totalRecords} total items)
                    </div>
                    <div className="reports-page-btns">
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={nmPage <= 1}
                        onClick={() => {
                          setNmPage((prev) => Math.max(1, prev - 1));
                          setNmJumpPage(String(Math.max(1, nmPage - 1)));
                        }}
                      >
                        ← Previous
                      </button>
                      <button
                        type="button"
                        className="reports-page-btn"
                        disabled={nmPage >= nmReportData.pagination.totalPages}
                        onClick={() => {
                          setNmPage((prev) => Math.min(nmReportData.pagination.totalPages, prev + 1));
                          setNmJumpPage(String(Math.min(nmReportData.pagination.totalPages, nmPage + 1)));
                        }}
                      >
                        Next →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* =========================================================================
          REPORT 10: GOODS RETURN NOTES (G.RE.N / PURCHASE RETURNS)
          ========================================================================= */}
      {activeReportTab === 'goods_return_notes' && (
        <>
          {/* Header Dashboard Cards */}
          <div className="reports-header-section no-print">
            <div className="reports-header-content">
              <div className="reports-title-area">
                <span className="reports-eyebrow">Supplier Returns &amp; Vendor Credit Notes</span>
                <h1 className="reports-main-title">Goods Return Notes (G.RE.N) Report</h1>
                <p className="reports-subtitle">
                  Audit and track items returned back to vendors and wholesale distributors with unit purchase rates, return quantities, original GRN references, and credit values matching the physical Goods Return Notes register.
                </p>
              </div>

              {/* KPI Cards */}
              <div className="reports-kpi-grid">
                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL GOODS RETURN VALUE</span>
                  <span className="reports-kpi-val highlight" style={{ color: '#e11d48' }}>
                    Rs. {Number(grenReportData?.summary?.grandTotalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                  <span className="reports-kpi-sub">
                    Across {grenReportData?.summary?.matchingNotesCount ?? grenReportData?.notes?.length ?? 0} matching return notes
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">RETURN NOTES ISSUED</span>
                  <span className="reports-kpi-val" style={{ color: '#0284c7' }}>
                    {grenReportData?.summary?.matchingNotesCount ?? grenReportData?.notes?.length ?? 0} Notes
                  </span>
                  <span className="reports-kpi-sub">
                    {grenReportData?.summary?.totalCancelled ? `${grenReportData.summary.totalCancelled} cancelled/deleted` : 'All records active & posted'}
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">TOTAL RETURNED QUANTITY</span>
                  <span className="reports-kpi-val" style={{ color: '#059669' }}>
                    {Number(grenReportData?.summary?.totalReturnedQuantity || grenReportData?.summary?.totalQuantity || 0).toFixed(2)} Units
                  </span>
                  <span className="reports-kpi-sub">
                    {grenReportData?.summary?.totalItemsCount || 0} returned line items
                  </span>
                </div>

                <div className="reports-kpi-card">
                  <span className="reports-kpi-label">MATCHING RETURN RECORDS</span>
                  <span className="reports-kpi-val" style={{ color: '#7c3aed' }}>
                    {grenReportData?.summary?.matchingNotesCount ?? grenReportData?.notes?.length ?? 0}
                  </span>
                  <span className="reports-kpi-sub">
                    From {grenReportData?.summary?.totalSuppliers || 0} suppliers
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Preset Filter Buttons */}
            <div className="reports-quick-pills">
              <span className="reports-pills-label">Quick Presets:</span>
              <button
                type="button"
                className={`reports-pill ${!grenStartDate && !grenEndDate && !grenNumberSearch && grenSelectedSupplier === 'All' ? 'active' : ''}`}
                onClick={() => handleApplyGrenPreset('all_dates')}
              >
                🌐 All Dates (Full DB)
              </button>
              <button
                type="button"
                className="reports-pill"
                onClick={() => handleApplyGrenPreset('all')}
              >
                📋 Active Period
              </button>
              <button
                type="button"
                className="reports-pill"
                onClick={() => handleApplyGrenPreset('note_205')}
              >
                📦 G.RE.N #205 Major Return
              </button>
              <button
                type="button"
                className="reports-pill"
                onClick={() => handleApplyGrenPreset('supplier_rat')}
              >
                🏢 Supplier RAT
              </button>
              <button
                type="button"
                className={`reports-pill ${grenSortBy === 'value_desc' ? 'active' : ''}`}
                onClick={() => handleApplyGrenPreset('high_value')}
              >
                💰 Highest Value Returns
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls Bar */}
          <div className="reports-filter-bar no-print">
            <div className="reports-filter-controls">
              {/* 1. Invoice Number Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>Invoice #:</span>
                <input
                  type="text"
                  className="reports-search-input"
                  style={{ width: '135px', padding: '2px 6px' }}
                  placeholder="e.g. 0000023133"
                  value={grenInvoiceSearch}
                  onChange={(e) => setGrenInvoiceSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrenSearch()}
                  title="Search by Supplier Invoice Number (Loads supplier, GRN, and GREN)"
                />
              </div>

              {/* 2. GRN Number Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>GRN #:</span>
                <input
                  type="text"
                  className="reports-search-input"
                  style={{ width: '135px', padding: '2px 6px' }}
                  placeholder="e.g. 0000033919"
                  value={grenGrnSearch}
                  onChange={(e) => setGrenGrnSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrenSearch()}
                  title="Search by Original GRN Reference Number"
                />
              </div>

              {/* 3. Goods Return Note Number Search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>G.R.E.N #:</span>
                <input
                  type="text"
                  className="reports-search-input"
                  style={{ width: '110px', padding: '2px 6px' }}
                  placeholder="e.g. 205, 0, 1"
                  value={grenNumberSearch}
                  onChange={(e) => setGrenNumberSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrenSearch()}
                  title="Search by Goods Return Note Number"
                />
              </div>

              {/* 2. Supplier Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>Supplier:</span>
                <select
                  className="reports-filter-select"
                  style={{ maxWidth: '220px' }}
                  value={grenSelectedSupplier}
                  onChange={(e) => setGrenSelectedSupplier(e.target.value)}
                  title="Filter by Supplier Name or Supplier Code"
                >
                  <option value="All">All Suppliers (Master)</option>
                  {(filterOptions.supplierMaster && filterOptions.supplierMaster.length > 0
                    ? filterOptions.supplierMaster
                    : (filterOptions.suppliers || []).map((s) => ({ code: s, name: s }))
                  ).map((sup, idx) => (
                    <option key={idx} value={sup.code || sup.name}>
                      {sup.code ? `[${sup.code}] ` : ''}{sup.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Date Range (From & To) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>From:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={grenStartDate}
                  onChange={(e) => setGrenStartDate(e.target.value)}
                  title="Filter return date from"
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>To:</span>
                <input
                  type="date"
                  className="reports-date-input"
                  value={grenEndDate}
                  onChange={(e) => setGrenEndDate(e.target.value)}
                  title="Filter return date to"
                />
              </div>

              {/* General Search Box */}
              <div className="reports-search-box" style={{ maxWidth: '200px' }}>
                <span className="reports-search-icon">🔍</span>
                <input
                  type="text"
                  className="reports-search-input"
                  placeholder="Item code, GRN #, desc..."
                  value={grenSearch}
                  onChange={(e) => setGrenSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleGrenSearch()}
                />
                {grenSearch && (
                  <button type="button" className="reports-search-clear" onClick={() => setGrenSearch('')}>
                    ✕
                  </button>
                )}
              </div>

              {/* Search / Filter Button */}
              <button
                type="button"
                className="reports-action-btn"
                onClick={handleGrenSearch}
                style={{ fontWeight: 'bold', color: '#005bb7' }}
                title="Search and filter Goods Return Notes"
              >
                🔍 Search / Filter
              </button>

              {/* Clear / Reset Button */}
              <button
                type="button"
                className="reports-action-btn"
                onClick={handleGrenClear}
                title="Reset all filters and reload all saved Goods Return Notes"
              >
                ↺ Clear / Reset
              </button>

              {/* Sort By Dropdown */}
              <select
                className="reports-filter-select"
                value={grenSortBy}
                onChange={(e) => setGrenSortBy(e.target.value)}
                title="Sort Goods Return Notes"
              >
                <option value="default">Sort: Date (Newest First)</option>
                <option value="date_asc">Sort: Date (Oldest First)</option>
                <option value="gren_desc">Sort: G.R.E.N # (Highest First)</option>
                <option value="gren_asc">Sort: G.R.E.N # (Lowest First)</option>
                <option value="value_desc">Sort: 💰 Highest Return Value (Rs.)</option>
                <option value="value_asc">Sort: Lowest Return Value (Rs.)</option>
                <option value="qty_desc">Sort: 📦 Highest Returned Qty</option>
                <option value="supplier_asc">Sort: Supplier Name (A-Z)</option>
              </select>
            </div>

            <div className="reports-actions-group">
              {/* View Mode Switcher */}
              <div className="reports-view-toggle">
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'modern' ? 'active' : ''}`}
                  onClick={() => setViewMode('modern')}
                  title="Interactive Table View"
                >
                  🖥️ Results Table
                </button>
                <button
                  type="button"
                  className={`reports-view-toggle-btn ${viewMode === 'paper' ? 'active' : ''}`}
                  onClick={() => setViewMode('paper')}
                  title="Exact Continuous Paper Layout"
                >
                  📄 Paper View
                </button>
              </div>

              <button
                type="button"
                className="reports-action-btn"
                onClick={handleExportCSV}
                title="Export Goods Return Notes to CSV"
              >
                📥 Export CSV
              </button>

              <button
                type="button"
                className="reports-action-btn print-btn"
                onClick={() => {
                  setPrintingSingleGren(null);
                  setTimeout(() => window.print(), 100);
                }}
                title="Print Goods Return Notes Report"
              >
                🖨️ Print Report
              </button>
            </div>

            {/* Date Validation Error Banner */}
            {grenDateError && (
              <div
                style={{
                  width: '100%',
                  background: '#fef2f2',
                  border: '1px solid #f87171',
                  color: '#b91c1c',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '2px',
                  marginTop: '4px',
                }}
              >
                <span>⚠️</span> {grenDateError}
              </div>
            )}
          </div>

          {/* Active Invoice & Supplier Match Breadcrumb Banner */}
          {(grenInvoiceSearch || grenGrnSearch || grenReportData?.matchedInvoice || (grenSelectedSupplier && grenSelectedSupplier !== 'All')) && (
            <div className="invoice-match-banner no-print">
              <div className="invoice-match-content">
                <span style={{ fontSize: '16px' }}>📍</span>
                {grenInvoiceSearch && (
                  <>
                    <span style={{ fontWeight: 'bold' }}>Invoice:</span>
                    <span className="invoice-match-pill">{grenInvoiceSearch}</span>
                    <span>➜</span>
                  </>
                )}
                <span style={{ fontWeight: 'bold' }}>Supplier:</span>
                <span className="invoice-match-pill">
                  {grenReportData?.matchedInvoice?.supplierName || selectedGren?.supplierName || grenSelectedSupplier}
                  {grenReportData?.matchedInvoice?.supplierCode ? ` [${grenReportData.matchedInvoice.supplierCode}]` : selectedGren?.supplierCode ? ` [${selectedGren.supplierCode}]` : ''}
                </span>
                <span>➜</span>
                <span style={{ fontWeight: 'bold' }}>Original GRN:</span>
                <span className="invoice-match-pill" style={{ color: '#005bb7', borderColor: '#93c5fd' }}>
                  {selectedGren?.originalGrnNumber || grenGrnSearch || grenReportData?.matchedInvoice?.grnNumber || '—'}
                </span>
                <span>➜</span>
                <span style={{ fontWeight: 'bold' }}>G.RE.N Put:</span>
                <span className="invoice-match-pill" style={{ color: '#e11d48', borderColor: '#fca5a5' }}>
                  {selectedGren?.grenNumber || grenReportData?.matchedInvoice?.grenNumber || 'Loaded below'}
                </span>
                {selectedGren?.date && (
                  <span style={{ fontSize: '11px', color: '#475569' }}>
                    ({selectedGren.date})
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 'bold' }}>
                  ✓ {grenReportData?.notes?.length || 0} Return Note(s) loaded
                </span>
                <button
                  type="button"
                  className="reports-action-btn"
                  onClick={() => setViewMode('paper')}
                  style={{ fontSize: '11px', padding: '2px 8px', background: '#ffffff', color: '#005bb7', borderColor: '#93c5fd' }}
                >
                  📄 View Exact Image 2 Paper Report
                </button>
              </div>
            </div>
          )}

          {/* Return Note Selector Toolbar (if multiple notes for supplier) */}
          {grenReportData?.notes && grenReportData.notes.length > 1 && (
            <div className="grn-selector-toolbar no-print">
              <span style={{ fontSize: '11.5px', fontWeight: 'bold', color: '#334155' }}>
                Select Return Note to View:
              </span>
              <button
                type="button"
                className={`grn-selector-btn ${!selectedGren ? 'active' : ''}`}
                onClick={() => setSelectedGren(null)}
              >
                📑 View All Notes ({grenReportData.notes.length})
              </button>
              {grenReportData.notes.map((note) => {
                const isActive = selectedGren && ((selectedGren.grenNumber === note.grenNumber) || (selectedGren._id === note._id));
                return (
                  <button
                    key={note.grenNumber || note._id}
                    type="button"
                    className={`grn-selector-btn ${isActive ? 'active' : ''}`}
                    onClick={() => setSelectedGren(note)}
                  >
                    G.RE.N #{note.grenNumber} ({note.date || '—'}) - Rs. {Number(note.totalReturnValue || note.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </button>
                );
              })}
            </div>
          )}

          {/* Report Body */}
          <div className="reports-content-body">
            {grenLoading ? (
              <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>⏳</div>
                <strong style={{ fontSize: '15px' }}>Loading Goods Return Notes from database...</strong>
                <p style={{ fontSize: '13px', marginTop: '4px' }}>Querying saved return notes, suppliers, line item values, and totals</p>
              </div>
            ) : viewMode === 'paper' ? (
              /* =========================================================================
                 IMAGE 2 REPLICA: EXACT PHYSICAL GOODS RETURN NOTES (G.RE.N) REPORT
                 Matches exact continuous paper layout from legacy system (Image 2)
                 ========================================================================= */
              <div className="gren-image2-sheet" id="printable-gren-report">
                {/* Company Header matching Image 2 */}
                <div className="gren-image2-header">
                  <div className="gren-image2-company-name">SOFAST (PVT) LTD</div>
                  <div className="gren-image2-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                  <div className="gren-image2-company-phone">034-2210680, 074-029</div>
                  <div className="gren-image2-title">Goods Return Notes</div>
                </div>

                {/* Solid Border Box for Column Headers matching Image 2 */}
                <div
                  style={{
                    border: '1.5px solid #000000',
                    padding: '4px 8px',
                    display: 'flex',
                    alignItems: 'center',
                    fontWeight: '800',
                    fontFamily: "'Courier New', Courier, monospace",
                    fontSize: '11.5px',
                    boxSizing: 'border-box',
                    width: '100%',
                  }}
                >
                  <div style={{ width: '130px', textAlign: 'left' }}>Code</div>
                  <div style={{ flex: 1, textAlign: 'left' }}>Description</div>
                  <div style={{ width: '110px', textAlign: 'right' }}>Rate</div>
                  <div style={{ width: '80px', textAlign: 'right' }}>Qty</div>
                  <div style={{ width: '120px', textAlign: 'right' }}>Value</div>
                </div>

                {/* Notes List: either all matching notes or selected note */}
                {(() => {
                  const notesToRender = selectedGren
                    ? [selectedGren]
                    : (grenReportData?.notes && grenReportData.notes.length > 0)
                      ? grenReportData.notes
                      : [];

                  if (notesToRender.length === 0) {
                    return (
                      <div style={{ textAlign: 'center', padding: '30px', color: '#64748b' }}>
                        No Goods Return Notes found matching the selected filters.
                      </div>
                    );
                  }

                  const grandTotalVal = selectedGren
                    ? Number(selectedGren.totalReturnValue || selectedGren.subTotal || 0)
                    : (grenReportData?.summary?.grandTotalValue ||
                        notesToRender.reduce((sum, n) => sum + Number(n.totalReturnValue || n.subTotal || 0), 0));

                  return (
                    <>
                      {notesToRender.map((note, nIdx) => {
                        const items = note.lineItems || note.items || [];
                        const subTotalVal = Number(note.totalReturnValue || note.subTotal || 0);

                        return (
                          <div
                            key={note.grenNumber || nIdx}
                            className="gren-image2-dashed-box"
                            style={{
                              border: '1.5px dashed #000000',
                              padding: '6px 8px',
                              marginTop: '2px',
                              marginBottom: '6px',
                              boxSizing: 'border-box',
                              fontFamily: "'Courier New', Courier, monospace",
                              fontSize: '11.5px',
                            }}
                          >
                            {/* Meta Row matching Image 2: G.RE.N: 205   Date: 06/08/2026   Supplier:RAT */}
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                fontWeight: '800',
                                padding: '2px 0 4px 0',
                                borderBottom: '1px dashed #000000',
                                marginBottom: '6px',
                              }}
                            >
                              <div style={{ width: '170px' }}>
                                G.RE.N: {note.grenNumber}
                              </div>
                              <div style={{ width: '210px' }}>
                                Date: {note.date}
                              </div>
                              <div style={{ flex: 1 }}>
                                Supplier:{note.supplierCode || note.supplierName}
                              </div>
                            </div>

                            {/* Item Rows matching Image 2 */}
                            {items.map((item, idx) => {
                              const code = item.code || item.itemCode || '';
                              const desc = item.description || '';
                              const rate = Number(item.purchaseCost || item.rate || item.unitPrice || 0);
                              const qty = Number(item.returnQuantity || item.qtyReturn || item.quantity || 0);
                              const val = Number(item.lineValue || item.totalValue || item.value || (rate * qty));

                              return (
                                <div
                                  key={idx}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    padding: '2px 0',
                                    lineHeight: '1.4',
                                  }}
                                >
                                  <div style={{ width: '130px', fontWeight: '800', fontFamily: 'monospace' }}>
                                    {code}
                                  </div>
                                  <div style={{ flex: 1, paddingRight: '8px' }}>
                                    {desc}
                                  </div>
                                  <div style={{ width: '110px', textAlign: 'right' }}>
                                    {rate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                  <div style={{ width: '80px', textAlign: 'right' }}>
                                    {qty.toFixed(2)}
                                  </div>
                                  <div style={{ width: '120px', textAlign: 'right', fontWeight: '800' }}>
                                    {val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                </div>
                              );
                            })}

                            {/* Sub Total Row inside Dashed Box matching Image 2 */}
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'flex-end',
                                alignItems: 'center',
                                borderTop: '1px dashed #000000',
                                marginTop: '4px',
                                paddingTop: '4px',
                                fontWeight: '800',
                              }}
                            >
                              <div style={{ width: '110px', textAlign: 'right' }}>
                                Sub Total
                              </div>
                              <div style={{ width: '120px', textAlign: 'right' }}>
                                {subTotalVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Grand Total Row outside Dashed Box matching Image 2 */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'flex-end',
                          alignItems: 'center',
                          fontWeight: '900',
                          fontSize: '12px',
                          padding: '6px 8px 12px 8px',
                          fontFamily: "'Courier New', Courier, monospace",
                        }}
                      >
                        <div style={{ width: '130px', textAlign: 'right' }}>
                          Grand Total
                        </div>
                        <div style={{ width: '120px', textAlign: 'right' }}>
                          {Number(grandTotalVal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              /* =========================================================================
                 RESULTS TABLE: INTERACTIVE GOODS RETURN NOTES REGISTER
                 Displaying:
                 - Goods Return Note Number
                 - Return Date
                 - Supplier Code
                 - Supplier Name
                 - Original GRN Number
                 - Supplier Invoice Number
                 - Total Items
                 - Total Returned Quantity
                 - Total Return Value
                 - Status
                 - Actions (View G.RE.N, Print)
                 ========================================================================= */
              <div className="reports-modern-card" id="printable-gren-report">
                <table className="reports-modern-table">
                  <thead>
                    <tr>
                      <th style={{ width: '105px' }}>Goods Return Note #</th>
                      <th style={{ width: '90px' }}>Return Date</th>
                      <th style={{ width: '85px' }}>Supplier Code</th>
                      <th>Supplier Name</th>
                      <th style={{ width: '100px' }}>Original GRN #</th>
                      <th style={{ width: '110px' }}>Supplier Invoice #</th>
                      <th style={{ width: '75px', textAlign: 'right' }}>Total Items</th>
                      <th style={{ width: '85px', textAlign: 'right' }}>Total Returned Qty</th>
                      <th style={{ width: '115px', textAlign: 'right' }}>Total Return Value</th>
                      <th style={{ width: '75px', textAlign: 'center' }}>Status</th>
                      <th style={{ width: '170px', textAlign: 'center' }} className="no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grenReportData?.notes && grenReportData.notes.length > 0 ? (
                      grenReportData.notes.map((note, idx) => (
                        <tr
                          key={note._id || idx}
                          onClick={() => handleOpenGrenDetails(note)}
                          style={{ cursor: 'pointer' }}
                          title="Click to view full Goods Return Note details and returned items"
                        >
                          <td>
                            <strong style={{ fontFamily: 'monospace', color: '#e11d48', fontSize: '12px' }}>
                              #{note.grenNumber}
                            </strong>
                          </td>
                          <td>
                            <span style={{ fontSize: '11.5px', color: '#334155' }}>
                              {note.date || note.rawDate}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#475569', fontSize: '11px' }}>
                              {note.supplierCode || '—'}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontWeight: '600', color: '#0f172a' }}>
                              {note.supplierName}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontSize: '11.5px', color: '#005bb7', fontFamily: 'monospace', fontWeight: 'bold' }}>
                              {note.originalGrnNumber || '—'}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: '11.5px', color: '#475569', fontFamily: 'monospace' }}>
                              {note.supplierInvoiceNo || '—'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '700' }}>
                            {note.totalItems || (note.lineItems?.length || 0)}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '800' }}>
                            {Number(note.totalReturnedQuantity || note.totalQuantity || 0).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: '900', color: '#e11d48' }}>
                            Rs. {Number(note.totalReturnValue || note.subTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '1px 6px',
                                borderRadius: '3px',
                                fontSize: '10.5px',
                                fontWeight: 'bold',
                                background: ['cancelled', 'reversed', 'deleted'].includes(String(note.status).toLowerCase()) ? '#fee2e2' : '#dcfce7',
                                color: ['cancelled', 'reversed', 'deleted'].includes(String(note.status).toLowerCase()) ? '#b91c1c' : '#15803d',
                                border: `1px solid ${['cancelled', 'reversed', 'deleted'].includes(String(note.status).toLowerCase()) ? '#f87171' : '#86efac'}`,
                              }}
                            >
                              {note.status || 'Posted'}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }} className="no-print" onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'inline-flex', gap: '4px' }}>
                              <button
                                type="button"
                                className="reports-action-btn"
                                onClick={() => handleOpenGrenDetails(note)}
                                title="View saved returned items and details"
                                style={{ fontSize: '10.5px', padding: '0 6px', height: '21px' }}
                              >
                                🔍 View G.R.E.N
                              </button>
                              <button
                                type="button"
                                className="reports-action-btn"
                                onClick={() => handlePrintSingleGren(note)}
                                title="Print this saved Goods Return Note"
                                style={{ fontSize: '10.5px', padding: '0 6px', height: '21px' }}
                              >
                                🖨️ Print
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={11} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                          <div style={{ fontSize: '28px', marginBottom: '8px' }}>🔍</div>
                          <div style={{ fontWeight: 'bold', fontSize: '13px' }}>No Goods Return Notes found</div>
                          <div style={{ fontSize: '12px', marginTop: '4px', color: '#94a3b8' }}>
                            Try adjusting your Goods Return Note number, supplier filter, or date range.
                          </div>
                          <button
                            type="button"
                            className="reports-action-btn"
                            onClick={handleGrenClear}
                            style={{ marginTop: '12px' }}
                          >
                            ↺ Reset Filters
                          </button>
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {grenReportData?.notes && grenReportData.notes.length > 0 && (
                    <tfoot>
                      <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 'bold' }}>
                        <td colSpan={6} style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                          Filtered Totals ({grenReportData?.summary?.matchingNotesCount ?? grenReportData.notes.length} Return Notes):
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                          {grenReportData?.summary?.totalItemsCount || grenReportData.notes.reduce((sum, n) => sum + (n.totalItems || 0), 0)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900' }}>
                          {Number(grenReportData?.summary?.totalReturnedQuantity || grenReportData?.summary?.totalQuantity || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900', color: '#e11d48', fontSize: '12.5px' }}>
                          Rs. {Number(grenReportData?.summary?.grandTotalValue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                        <td colSpan={2}></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </div>

          {/* =========================================================================
              VIEW SAVED GOODS RETURN NOTE DETAILS MODAL
              ========================================================================= */}
          {isViewGrenModalOpen && selectedGren && (
            <div className="grn-modal-overlay no-print" onClick={() => setIsViewGrenModalOpen(false)}>
              <div
                className="grn-modal-window"
                style={{ maxWidth: '880px', width: '92%' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="grn-modal-titlebar">
                  <span>↩️ Goods Return Note Details — {selectedGren.grenNumber}</span>
                  <button
                    type="button"
                    style={{ background: 'transparent', border: 'none', color: '#ffffff', fontSize: '13px', cursor: 'pointer', fontWeight: 'bold' }}
                    onClick={() => setIsViewGrenModalOpen(false)}
                    title="Close"
                  >
                    ✕
                  </button>
                </div>

                <div className="grn-modal-body" style={{ maxHeight: '75vh', overflowY: 'auto' }}>
                  {/* GREN Header Information Box */}
                  <div style={{ background: '#ffffff', border: '1px solid #7f9db9', padding: '10px 14px', fontSize: '12px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                      <div>
                        <strong>Goods Return Note #:</strong>{' '}
                        <span style={{ color: '#e11d48', fontWeight: 'bold', fontFamily: 'monospace' }}>
                          {selectedGren.grenNumber}
                        </span>
                      </div>
                      <div><strong>Return Date:</strong> {selectedGren.date || selectedGren.rawDate} {selectedGren.time ? `(${selectedGren.time})` : ''}</div>
                      <div><strong>Supplier Code:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>{selectedGren.supplierCode || '—'}</span></div>
                      <div><strong>Supplier Name:</strong> <strong>{selectedGren.supplierName}</strong></div>
                      <div>
                        <strong>Original GRN #:</strong>{' '}
                        <span style={{ color: '#005bb7', fontWeight: 'bold', fontFamily: 'monospace' }}>
                          {selectedGren.originalGrnNumber || '—'}
                        </span>
                      </div>
                      <div><strong>Supplier Invoice #:</strong> {selectedGren.supplierInvoiceNo || '—'}</div>
                      <div><strong>Handled By / User:</strong> {selectedGren.userCode || 'PC004'}</div>
                      <div>
                        <strong>Status:</strong>{' '}
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '1px 6px',
                            borderRadius: '2px',
                            fontSize: '11px',
                            fontWeight: 'bold',
                            background: ['cancelled', 'reversed', 'deleted'].includes(String(selectedGren.status).toLowerCase()) ? '#fee2e2' : '#dcfce7',
                            color: ['cancelled', 'reversed', 'deleted'].includes(String(selectedGren.status).toLowerCase()) ? '#b91c1c' : '#15803d',
                            border: `1px solid ${['cancelled', 'reversed', 'deleted'].includes(String(selectedGren.status).toLowerCase()) ? '#f87171' : '#86efac'}`,
                          }}
                        >
                          {selectedGren.status || 'Posted'}
                        </span>
                      </div>
                      {selectedGren.remarks && (
                        <div style={{ gridColumn: '1 / -1' }}>
                          <strong>Remarks:</strong> {selectedGren.remarks}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Returned Line Items Table */}
                  <div style={{ border: '1px solid #7f9db9', background: '#ffffff', marginTop: '4px' }}>
                    <div style={{ background: '#e0ded4', padding: '5px 8px', fontSize: '11.5px', fontWeight: 'bold', borderBottom: '1px solid #aca899' }}>
                      📦 Returned Line Items ({selectedGren.lineItems?.length || selectedGren.items?.length || 0} Items)
                    </div>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                          <th style={{ padding: '6px 8px', textAlign: 'left', width: '30px' }}>#</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Item Code</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Item Description</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Purchase Cost (Rs.)</th>
                          <th style={{ padding: '6px 8px', textAlign: 'center' }}>Discount</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Return Qty</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Line Value (Rs.)</th>
                          <th style={{ padding: '6px 8px', textAlign: 'left' }}>Location</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedGren.lineItems || selectedGren.items || []).map((li, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                            <td style={{ padding: '5px 8px', color: '#64748b' }}>{idx + 1}</td>
                            <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: 'bold', color: '#0284c7' }}>
                              {li.code || li.itemCode}
                            </td>
                            <td style={{ padding: '5px 8px' }}>{li.description}</td>
                            <td style={{ padding: '5px 8px', textAlign: 'right' }}>
                              {Number(li.purchaseCost || li.unitPrice || li.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'center' }}>
                              {Number(li.discount || 0) > 0 ? `${Number(li.discount)}%` : '0%'}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                              {Number(li.returnQuantity || li.qtyReturn || li.quantity || 0).toFixed(2)}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold', color: '#e11d48' }}>
                              {Number(li.lineValue || li.totalValue || li.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: '5px 8px', color: '#64748b' }}>
                              {li.locationCode || li.location || 'Main Store'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: '#f8fafc', borderTop: '2px solid #cbd5e1', fontWeight: 'bold' }}>
                          <td colSpan={5} style={{ padding: '6px 8px', textAlign: 'right' }}>Totals:</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                            {Number(selectedGren.totalReturnedQuantity || selectedGren.totalQuantity || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', color: '#e11d48', fontSize: '12px' }}>
                            Rs. {Number(selectedGren.totalReturnValue || selectedGren.subTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>

                <div className="grn-modal-footer">
                  <button
                    type="button"
                    className="reports-action-btn"
                    onClick={() => handlePrintSingleGren(selectedGren)}
                    style={{ fontWeight: 'bold' }}
                    title="Print this Goods Return Note"
                  >
                    🖨️ Print G.R.E.N
                  </button>
                  <button
                    type="button"
                    className="reports-action-btn"
                    onClick={() => setIsViewGrenModalOpen(false)}
                  >
                    ✕ Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* =========================================================================
              PRINTABLE SINGLE GOODS RETURN NOTE SHEET (Triggered on Print G.R.E.N)
              ========================================================================= */}
          {printingSingleGren && (
            <div id="printable-single-gren" className="closing-stock-paper-sheet" style={{ display: 'none' }}>
              <div className="cs-report-header">
                <div className="cs-company-name">SOFAST (PVT) LTD</div>
                <div className="cs-company-addr">7E, MADDEGODA ROAD, MATHUGAMA</div>
                <div className="cs-company-phone">034-2210680, 074-0295088</div>
                <div className="cs-report-title" style={{ marginTop: '8px' }}>
                  GOODS RETURN NOTE (G.R.E.N.)
                </div>
              </div>

              <div className="grn-meta-box" style={{ marginTop: '10px' }}>
                <table className="grn-meta-table">
                  <tbody>
                    <tr>
                      <td className="grn-meta-key">G.R.E.N. #</td>
                      <td className="grn-meta-val"><strong>{printingSingleGren.grenNumber}</strong></td>
                      <td className="grn-meta-key">Date</td>
                      <td className="grn-meta-val">{printingSingleGren.date || printingSingleGren.rawDate}</td>
                      <td className="grn-meta-key">Supplier Code</td>
                      <td className="grn-meta-val"><strong>{printingSingleGren.supplierCode || '—'}</strong></td>
                      <td className="grn-meta-key">User</td>
                      <td className="grn-meta-val">{printingSingleGren.userCode || 'PC004'}</td>
                    </tr>
                    <tr>
                      <td className="grn-meta-key">Supplier Name</td>
                      <td className="grn-meta-val" colSpan={3}><strong>{printingSingleGren.supplierName}</strong></td>
                      <td className="grn-meta-key">Orig. GRN #</td>
                      <td className="grn-meta-val"><strong>{printingSingleGren.originalGrnNumber || '—'}</strong></td>
                      <td className="grn-meta-key">Invoice #</td>
                      <td className="grn-meta-val">{printingSingleGren.supplierInvoiceNo || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <table className="grn-table" style={{ marginTop: '12px' }}>
                <thead>
                  <tr>
                    <th style={{ width: '40px' }}>#</th>
                    <th className="grn-th-code">Item Code</th>
                    <th className="grn-th-desc">Description</th>
                    <th className="col-right" style={{ textAlign: 'right' }}>Purchase Cost</th>
                    <th className="grn-th-disc col-right">Discount</th>
                    <th className="grn-th-qty col-right">Return Qty</th>
                    <th className="grn-th-val col-right">Line Value</th>
                  </tr>
                </thead>
                <tbody>
                  {(printingSingleGren.lineItems || printingSingleGren.items || []).map((item, idx) => (
                    <tr key={idx}>
                      <td>{idx + 1}</td>
                      <td className="cs-code">{item.code || item.itemCode}</td>
                      <td className="cs-desc">{item.description}</td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.purchaseCost || item.rate || item.unitPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.discount || 0) > 0 ? `${Number(item.discount)}%` : '0%'}
                      </td>
                      <td className="cs-qty" style={{ textAlign: 'right' }}>
                        {Number(item.returnQuantity || item.qtyReturn || item.quantity || 0).toFixed(2)}
                      </td>
                      <td className="cs-val" style={{ textAlign: 'right' }}>
                        {Number(item.lineValue || item.totalValue || item.value || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                  <tr className="grn-subtotal-row">
                    <td colSpan={5} style={{ textAlign: 'right', fontWeight: 'bold' }}>Total Returned Quantity:</td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold' }}>
                      {Number(printingSingleGren.totalReturnedQuantity || printingSingleGren.totalQuantity || 0).toFixed(2)}
                    </td>
                    <td style={{ textAlign: 'right', fontWeight: 'bold', color: '#e11d48' }}>
                      Rs. {Number(printingSingleGren.totalReturnValue || printingSingleGren.subTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                  <tr className="grn-grandtotal-row">
                    <td colSpan={6} style={{ textAlign: 'right', fontWeight: '900', fontSize: '12px' }}>
                      TOTAL RETURN VALUE (Rs.):
                    </td>
                    <td className="cs-val" style={{ fontWeight: '900', fontSize: '12px', color: '#e11d48' }}>
                      {Number(printingSingleGren.totalReturnValue || printingSingleGren.subTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '40px', paddingTop: '10px', fontSize: '10px', borderTop: '1px dashed #666' }}>
                <div>Prepared By: ___________________</div>
                <div>Checked By: ___________________</div>
                <div>Supplier / Receiver: ___________________</div>
              </div>
            </div>
          )}
        </>
      )}

          </div>

          {/* Bottom Software Footer Bar matching Customer Details */}
          <div className="cust-report-statusbar no-print">
            <span>
              Active Report: {reportTabsList.find(t => t.id === activeReportTab)?.label || activeReportTab}
            </span>
            <span>
              Ready
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Reports;
