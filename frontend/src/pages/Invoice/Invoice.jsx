import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import ClassicNavbar from '../../components/navigation/ClassicNavbar';
import ManualInvoice from '../ManualInvoice/ManualInvoice';
import ErrorBoundary from '../../components/ErrorBoundary';
import api from '../../services/api';
import { useConfirm } from '../../context/ConfirmContext';
import { useConfirmDialog } from '../../context/ConfirmDialogContext';
import { handleEnterNavigation } from '../../hooks/useEnterKeyNavigation';
import { useKeyboardShortcut } from '../../hooks/useKeyboardShortcut';
import { compareBillPrintItems } from '../../utils/itemSort';
import { resolveColorHex, PRESET_COLORS } from '../ItemMaster/ItemMaster';
import './Invoice.css';

/**
 * Sales Invoice Module
 * Recreates the exact Visual Basic / Classic ERP layout and workflow from legacy SOFAST
 */
function Invoice() {
  const navigate = useNavigate();
  const location = useLocation();
  const { confirm } = useConfirm();
  const { confirmInvoicePrint, showConfirm } = useConfirmDialog();

  // Manual Invoice Modal State
  const [manualInvoiceModalOpen, setManualInvoiceModalOpen] = useState(false);

  // F6 & Alternative Items Selection State
  const [altModalTargetIndex, setAltModalTargetIndex] = useState(-1);
  const [altModalTargetCode, setAltModalTargetCode] = useState('');
  const [altHighlightedIndex, setAltHighlightedIndex] = useState(0);

  // Field Refs for smooth Enter Key navigation
  const quantityInputRef = useRef(null);
  const rateInputRef = useRef(null);
  const priceInputRef = useRef(null);
  const entryDiscountInputRef = useRef(null);

  // Invoice Return Mode State
  const [isReturnMode, setIsReturnMode] = useState(false);
  const [returnItems, setReturnItems] = useState([]);
  const [selectedReturnItemIndex, setSelectedReturnItemIndex] = useState(-1);
  const [lastReturnNumber, setLastReturnNumber] = useState('');
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const isSubmittingReturnRef = useRef(false);
  const returnQtyInputsRef = useRef([]);
  // Return Bill Print State
  const [lastProcessedReturn, setLastProcessedReturn] = useState(null);
  const [isReturnPrintMode, setIsReturnPrintMode] = useState(false);
  const invoiceNumberInputRef = useRef(null);
  const lastInvoiceEnterTimeRef = useRef(0);
  const isInvoiceSearchRunningRef = useRef(false);
  const consecutiveEnterCountRef = useRef(0);
  const [invoiceSearchState, setInvoiceSearchState] = useState({
    status: 'idle', // 'idle' | 'searching' | 'matched' | 'not_found'
    matchedInvoiceNumber: '',
    matchedInvoiceData: null,
  });

  // Navigation Menubar state
  const [activeDropdown, setActiveDropdown] = useState(null);
  const menuRef = useRef(null);

  // Backend Data State
  const [customersList, setCustomersList] = useState([]);
  const [itemsList, setItemsList] = useState([]);
  const [invoicesList, setInvoicesList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);

  // Active Invoice State
  const [activeInvoiceId, setActiveInvoiceId] = useState(null);
  const [invoiceHeader, setInvoiceHeader] = useState({
    no: '',
    invoiceNumber: '',
    date: new Date().toLocaleDateString('en-CA'),
    customerCode: '',
    customerName: '',
    customerAddress: '',
    customerTelephone: '',
    brand: '',
    puchaOn: '',
    model: '',
    engineNo: '',
    chassisNo: '',
    jobDoneBy: '',
    jobDoneBy2: '',
    meterReading: '',
    paymentMethod: 'Cash',
    type: 'Cash',
    cusPo: '',
    jobSheetMasterPo: '',
    jd: 'Invoice',
    isHold: false,
    jobType: 'Material',
    itemLookupMode: 'Item Code',
    remark: '',
    note: '',
  });

  // Multiple Invoice Items
  const [lineItems, setLineItems] = useState([]);
  const [selectedLineIndex, setSelectedLineIndex] = useState(-1);

  // Alternative Products State
  const [alternativeProducts, setAlternativeProducts] = useState([]);
  const [loadingAlternatives, setLoadingAlternatives] = useState(false);
  const [altModalOpen, setAltModalOpen] = useState(false);
  const [altSearchQuery, setAltSearchQuery] = useState('');

  // Filtered alternative products for modal
  const filteredAltProducts = useMemo(() => {
    if (!altSearchQuery || !altSearchQuery.trim()) return alternativeProducts;
    const q = altSearchQuery.toLowerCase().trim();
    return alternativeProducts.filter(
      (p) =>
        (p.code && p.code.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.location && p.location.toLowerCase().includes(q))
    );
  }, [alternativeProducts, altSearchQuery]);




  // Current Item Entry Draft
  const [itemEntry, setItemEntry] = useState({
    code: '',
    description: '',
    color: '',
    secondDesc: '',
    location: 'Main Store',
    storedLocation: 'Main Store',
    totalStoredStock: '',
    rackBin: '',
    availableQty: '',
    quantity: '1',
    rate: '0',
    standardRate: '',
    discountPercentage: '',
    discountAmount: '',
    finalPrice: '',
    itemCost: '',
    lastGrn: '',
    lastGrnDate: '',
    lastGrnFormatted: '',
    price: '',
    masterPack: '1',
    rateType: 'Retail',
    mpCost: '',
    roundOffOption: 'No Round Off',
    roundOffStep: 10,
    value: '0.00',
    due: '',
    balance: '',
    disc: '',
    total: '0.00',
    note: '',
  });

  // Locations State for Stock Location dropdown
  const [locationsList, setLocationsList] = useState([
    'Main Store',
    'Main Warehouse',
    'Store 2',
    'Shop Floor',
    'Front Shop',
    'Warehouse',
    'Rack B',
  ]);

  // Anti double-click refs
  const isAddingRef = useRef(false);
  const isSavingRef = useRef(false);

  // Customer Outstanding Due Balance
  const [customerDue, setCustomerDue] = useState('0.00');

  // Payment Details State
  const [payment, setPayment] = useState({
    paymentMethod: 'Cash',
    customerPaidAmount: '',
    amountReceived: '',
    specialDiscount: '0.00',
    chequeNo: '',
    bank: '',
    dateRealized: '',
  });

  // Lookup Modals
  const [lookupModal, setLookupModal] = useState({
    isOpen: false,
    type: null, // 'customer' | 'item'
    title: '',
    search: '',
  });
  const [lookupPage, setLookupPage] = useState(1);
  const ITEMS_PER_PAGE = 100;

  // Item Color Selection & Palette Popover State
  const [showInvoiceColorPalette, setShowInvoiceColorPalette] = useState(false);
  const invoiceColorPaletteRef = useRef(null);
  const invoiceNativeColorRef = useRef(null);

  // Customer Display - Item Photo Preview State
  const [selectedItemPreview, setSelectedItemPreview] = useState(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);

  // Active Item Preview for Customer Display Window
  const activePreviewItem = useMemo(() => {
    // 1. If explicit selectedItemPreview matches current itemEntry.code
    if (selectedItemPreview) {
      if (!itemEntry.code || selectedItemPreview.code?.toLowerCase() === itemEntry.code.trim().toLowerCase()) {
        return selectedItemPreview;
      }
    }
    // 2. If itemEntry.code matches an item in itemsList
    const code = String(itemEntry.code || '').trim().toLowerCase();
    if (code) {
      const match = itemsList.find(
        (i) =>
          i.code?.toLowerCase() === code ||
          (i.barcode && i.barcode.toLowerCase() === code) ||
          i.description?.toLowerCase() === code
      );
      if (match) return match;
    }
    // 3. Fallback to selectedItemPreview if available
    if (selectedItemPreview) return selectedItemPreview;
    // 4. Fallback to active lineItem selected in bottom table
    if (lineItems.length > 0 && selectedLineIndex >= 0 && lineItems[selectedLineIndex]) {
      const selCode = lineItems[selectedLineIndex].code?.toLowerCase();
      const match = itemsList.find((i) => i.code?.toLowerCase() === selCode);
      return match || lineItems[selectedLineIndex];
    }
    return null;
  }, [selectedItemPreview, itemEntry.code, itemsList, lineItems, selectedLineIndex]);

  // Receipt & Cash Invoice Preview Modal
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  // Dual print format: '80mm' (80mm Thermal Receipt) | 'a4' (A4 Cash Invoice)
  const [printFormat, setPrintFormat] = useState(() => localStorage.getItem('sofast_print_format') || '80mm');

  // Calculate Discount Modal State
  const [discountModalOpen, setDiscountModalOpen] = useState(false);
  const [discountInputPercentage, setDiscountInputPercentage] = useState('');
  const [discountInputError, setDiscountInputError] = useState('');
  const discountInputRef = useRef(null);

  // Invoice Note Modal State
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteInputText, setNoteInputText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const noteTextareaRef = useRef(null);

  // Input Refs
  const itemCodeInputRef = useRef(null);
  const paidAmountInputRef = useRef(null);
  const dateInputRef = useRef(null);

  // Menubar items
  const topMenuItems = [
    { id: 'master-files', label: 'Master Files', hasDropdown: true },
    { id: 'stock-control', label: 'Stock Control System', hasDropdown: true },
    { id: 'sales-service', label: 'Sales and Service', hasDropdown: true },
    { id: 'approvement', label: 'Approvement', path: '/approvement' },
    { id: 'reports', label: 'Reports', path: '/reports' },
    { id: 'accounting', label: 'Accounting', path: '/management' },
    { id: 'administration', label: 'Administration', path: '/management' },
  ];

  const masterFilesDropdownItems = [
    {
      id: 'item-master',
      label: 'Item Master',
      path: '/item-master',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#60a5fa" />
          <path d="M2 17l10 5V12L2 7v10z" fill="#2563eb" />
          <path d="M22 17l-10 5V12l10-5v10z" fill="#1d4ed8" />
        </svg>
      ),
    },
    {
      id: 'supplier-master',
      label: 'Supplier Master',
      path: '/supplier-master',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
    {
      id: 'customer-details',
      label: 'Customer Details',
      path: '/customer-details',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
        </svg>
      ),
    },
    {
      id: 'alternative-product',
      label: 'Alternative Product',
      path: '/alternative-product',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="17 1 21 5 17 9" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <polyline points="7 23 3 19 7 15" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
      ),
    },
  ];

  const stockControlDropdownItems = [
    {
      id: 'good-receive-note',
      label: 'Good Receive Note (GRN)',
      path: '/grn',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2">
          <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      ),
    },
    {
      id: 'good-return-note',
      label: 'Good Return Note (GREN)',
      path: '/good-return-note',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2">
          <path d="M9 14l-4-4 4-4" />
          <path d="M5 10h11a4 4 0 1 1 0 8h-1" />
        </svg>
      ),
    },
    {
      id: 'damage',
      label: 'Damage',
      path: '/damage',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ea580c" strokeWidth="2">
          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      ),
    },
  ];



  const salesServiceDropdownItems = [
    {
      id: 'create-invoice',
      label: 'Create Invoice',
      path: '/invoice',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2">
          <path d="M9 14l6-6m-6 0l6 6m-9 7h12a2 2 0 002-2V5a2 2 0 00-2-2H6a2 2 0 00-2 2v14a2 2 0 002 2z" />
        </svg>
      ),
    },
    {
      id: 'settlement-invoice',
      label: 'Settlement Invoice',
      path: '/settlement-invoice',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      ),
    },
    {
      id: 'remaining-balance',
      label: 'Remaining Balance',
      path: '/remaining-balance',
      renderIcon: () => (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2">
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
    },
  ];

  // Fetch initial data (Next Invoice Number, Customers, Items, Invoices)
  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [nextNumRes, custRes, itemsRes, invsRes] = await Promise.all([
        api.get('/invoices/next-number').catch(() => null),
        api.get('/customers').catch(() => null),
        api.get('/items?limit=all').catch(() => null),
        api.get('/invoices?type=standard&limit=50').catch(() => null),
      ]);

      if (nextNumRes?.data?.data) {
        const invNum = nextNumRes.data.data.invoiceNumber || String(nextNumRes.data.data.no || 1).padStart(4, '0');
        setInvoiceHeader((prev) => ({
          ...prev,
          no: nextNumRes.data.data.no,
          invoiceNumber: invNum,
        }));
      }
      if (custRes?.data?.data) {
        setCustomersList(custRes.data.data);
      }
      if (itemsRes?.data?.data) {
        setItemsList(itemsRes.data.data);
      }
      if (invsRes?.data?.data) {
        const standardOnly = invsRes.data.data.filter(
          (inv) => !inv.isManualInvoice && inv.invoiceType !== 'Manual' && !String(inv.invoiceNumber || '').toUpperCase().startsWith('MAN-')
        );
        setInvoicesList(standardOnly);
      }

      // Fetch dynamic locations list from Item Master metadata
      api.get('/items/lookup-options').then((mRes) => {
        if (mRes.data?.data?.locations && Array.isArray(mRes.data.data.locations)) {
          setLocationsList((prev) => Array.from(new Set([...prev, ...mRes.data.data.locations])).filter(Boolean));
        }
      }).catch(() => null);
    } catch (e) {
      showNotification('Failed to initialize Sales Invoice data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  // Close menubar and item dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setActiveDropdown(null);
      }
      if (invoiceColorPaletteRef.current && !invoiceColorPaletteRef.current.contains(e.target)) {
        setShowInvoiceColorPalette(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const showNotification = (msg, type = 'success') => {
    setNotification({ message: msg, type });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  // Fetch Alternative Products for an Item Code
  const fetchAlternativeProducts = async (itemCode) => {
    if (!itemCode || !String(itemCode).trim()) {
      setAlternativeProducts([]);
      return;
    }
    try {
      setLoadingAlternatives(true);
      const res = await api.get(`/alternative-products/${encodeURIComponent(String(itemCode).trim())}`);
      if (res.data?.success && res.data?.data) {
        const altItems = res.data.data.alternativeItems || [];
        setAlternativeProducts(altItems);
      } else {
        setAlternativeProducts([]);
      }
    } catch (e) {
      setAlternativeProducts([]);
    } finally {
      setLoadingAlternatives(false);
    }
  };

  // Automatically fetch alternative products whenever itemEntry.code changes (search/select/typing)
  useEffect(() => {
    const code = String(itemEntry.code || '').trim();
    if (!code) {
      setAlternativeProducts([]);
      return;
    }

    const timer = setTimeout(() => {
      fetchAlternativeProducts(code);
    }, 250);

    return () => clearTimeout(timer);
  }, [itemEntry.code]);

  // Fetch real outstanding due balance whenever selected customer changes
  useEffect(() => {
    let isCancelled = false;
    const code = String(invoiceHeader.customerCode || '').trim();
    if (!code) {
      setCustomerDue('0.00');
      return;
    }

    const fetchCustomerBalance = async () => {
      try {
        const res = await api.get(`/customers/${encodeURIComponent(code)}`);
        if (!isCancelled && res.data?.success && res.data.data) {
          const due = res.data.data.dueAmount !== undefined
            ? res.data.data.dueAmount
            : (res.data.data.outstandingBalance || 0);
          setCustomerDue(Number(due).toFixed(2));
          return;
        }
      } catch (err) {
        // fallback to customersList if API error
      }
      if (!isCancelled) {
        const local = customersList.find(
          (c) => (c.code || c.customerCode || '').toLowerCase() === code.toLowerCase()
        );
        if (local) {
          const due = local.dueAmount !== undefined ? local.dueAmount : (local.outstandingBalance || 0);
          setCustomerDue(Number(due).toFixed(2));
        } else {
          setCustomerDue('0.00');
        }
      }
    };

    fetchCustomerBalance();
    return () => {
      isCancelled = true;
    };
  }, [invoiceHeader.customerCode, customersList]);

  // Load an existing invoice into the form (restoring all details, line items, and payment method)
  const loadInvoiceData = (inv, explicitLines = null) => {
    if (!inv) return;
    setActiveInvoiceId(inv._id);
    const hasReturns = Boolean(inv.hasReturns);
    const totalReturnedAmount = Number(inv.totalReturnedAmount || 0);

    setInvoiceHeader({
      no: inv.no !== undefined ? inv.no : '',
      invoiceNumber: inv.invoiceNumber || '',
      date: inv.date ? new Date(inv.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      customerCode: inv.customerCode || inv.cuscode || '',
      customerName: inv.customerName || inv.cusname || 'Walk In Customer',
      customerAddress: inv.customerAddress || 'No Address',
      customerTelephone: inv.customerTelephone || inv.telephone || '-',
      jd: inv.jd || 'Invoice',
      isHold: Boolean(inv.isHold),
      jobType: inv.jobType || 'Material',
      itemLookupMode: 'Item Code',
      isManualInvoice: false,
      remark: inv.remark || inv.note || '',
      note: inv.note || inv.remark || '',
      hasReturns,
      totalReturnedAmount,
    });

    const sourceLines = explicitLines || inv.lineItems || [];
    const lines = sourceLines.map((li) => {
      const isLabour = li.jobType === 'Labour' || li.type === 'Labour' || Boolean(li.isService);
      const code = li.code || li.itemCode || li.sku || (isLabour ? 'DELIVERY' : '');
      const description = li.description || li.itemName || (isLabour ? 'Delivery Charge' : '');
      const origQty = Number(li.quantity !== undefined ? li.quantity : (li.qty !== undefined ? li.qty : (li.purchasedQuantity || 1)));
      const retQty = Number(li.returnedQuantity !== undefined ? li.returnedQuantity : (li.previouslyReturnedQuantity || 0));
      const activeQty = Math.max(0, Math.round((origQty - retQty) * 100) / 100);
      const isFullyReturned = retQty > 0 && activeQty === 0;
      const isPartiallyReturned = retQty > 0 && activeQty > 0;

      const unitRate = li.rate !== undefined && li.rate !== null && li.rate !== '' ? Number(li.rate) : Number(li.price || li.unitPrice || li.sellingPrice || 0);
      const unitPrice = Number(li.sellingPrice !== undefined ? li.sellingPrice : (li.price || li.unitPrice || unitRate));
      const discPct = Number(li.discountPercentage || 0);
      const discAmt = Number(li.discountAmount || 0);

      let activeLineValue = 0;
      if (!isFullyReturned) {
        if (retQty > 0) {
          activeLineValue = Math.round(unitPrice * activeQty * 100) / 100;
        } else {
          activeLineValue = Number(li.finalPrice !== undefined ? li.finalPrice : (li.value || (unitPrice * origQty)));
        }
      }

      return {
        code,
        description,
        color: li.color || '',
        jobType: isLabour ? 'Labour' : (li.jobType || 'Material'),
        type: isLabour ? 'Labour' : (li.type || 'Material'),
        isService: isLabour,
        location: isLabour ? '-' : (li.location || 'Main Store'),
        quantity: activeQty, // active remaining quantity
        originalQuantity: origQty,
        returnedQuantity: retQty,
        isFullyReturned,
        isPartiallyReturned,
        price: unitPrice,
        sellingPrice: unitPrice,
        rate: unitRate.toFixed(2),
        discountPercentage: discPct,
        discountAmount: discAmt,
        finalPrice: activeLineValue,
        value: activeLineValue,
        total: activeLineValue,
        itemCost: isLabour ? '-' : Number(li.itemCost || 0),
        lastGrn: isLabour ? '-' : (li.lastGrn || ''),
        lastGrnDate: isLabour ? '-' : (li.lastGrnDate || ''),
        masterPack: String(li.masterPack || '1'),
        rateType: li.rateType || 'Retail',
        mpCost: isLabour ? 0 : Number(li.mpCost || 0),
        balance: isLabour ? '-' : (li.balance !== undefined ? li.balance : (li.availableQty || 0)),
        availableQty: isLabour ? '-' : (li.availableQty !== undefined ? li.availableQty : (li.balance || 0)),
      };
    });
    setLineItems(lines);

    const loadedMethod = inv.paymentMethod || inv.paidBy || 'Cash';
    const loadedPaid =
      inv.customerPaidAmount !== undefined && inv.customerPaidAmount !== null
        ? String(inv.customerPaidAmount)
        : (inv.amountReceived !== undefined && inv.amountReceived !== null
            ? String(inv.amountReceived)
            : (inv.paidAmount !== undefined ? String(inv.paidAmount) : ''));

    setPayment({
      paymentMethod: loadedMethod,
      customerPaidAmount: loadedPaid,
      amountReceived: String(inv.amountReceived !== undefined ? inv.amountReceived : ''),
      specialDiscount: inv.specialDiscount !== undefined ? String(inv.specialDiscount) : '0.00',
      chequeNo: inv.chequeNo || '',
      bank: inv.bank || '',
      dateRealized: inv.dateRealized || '',
    });

    showNotification(`Loaded Invoice '${inv.invoiceNumber}' (${loadedMethod})`, 'info');
  };

  // Auto-load invoice if navigated from Settlement or Invoices list
  useEffect(() => {
    if (location.state?.invoiceNumber || location.state?.invoiceId) {
      const target = location.state.invoiceNumber || location.state.invoiceId;
      api.get(`/invoices/${encodeURIComponent(target)}`)
        .then((res) => {
          if (res.data?.success && res.data?.data) {
            const loaded = res.data.data;
            if (loaded.isManualInvoice || loaded.invoiceType === 'Manual' || String(loaded.invoiceNumber || '').toUpperCase().startsWith('MAN-')) {
              showNotification(`Invoice '${loaded.invoiceNumber || target}' is a Manual Invoice. Please use the Manual Invoice screen to manage manual invoices.`, 'warning');
              return;
            }
            loadInvoiceData(loaded);
          }
        })
        .catch(() => null);
    }
  }, [location.state]);

  // Fetch GRN History for an Item Code to obtain last GRN and last GRN Date
  const fetchItemGrnHistory = async (itemCode) => {
    if (!itemCode || !String(itemCode).trim()) return null;
    try {
      const res = await api.get(`/grn/item-history/${encodeURIComponent(String(itemCode).trim())}`);
      if (res.data?.success && res.data?.data) {
        return res.data.data;
      }
    } catch (e) {
      // ignore
    }
    return null;
  };

  // Helper: compute line item pricing with discount and ceiling round off
  const computeLinePricing = (
    baseRateVal,
    qtyVal,
    discPctVal,
    discAmtVal,
    source = 'percentage',
    roundOption = 'No Round Off',
    roundStep = 10,
    isRoundOff = false
  ) => {
    const rate = parseFloat(baseRateVal) || 0;
    const qty = Math.max(0, parseFloat(qtyVal) || 0);
    let discPct = parseFloat(discPctVal) || 0;
    let discAmt = parseFloat(discAmtVal) || 0;

    let rawUnitDiscount = 0;
    if (source === 'amount') {
      rawUnitDiscount = qty > 0 ? (discAmt / qty) : discAmt;
      discPct = rate > 0 ? (rawUnitDiscount / rate) * 100 : 0;
    } else {
      rawUnitDiscount = (rate * discPct) / 100;
      discAmt = rawUnitDiscount * qty;
    }

    const rawDiscountedUnit = Math.max(0, rate - rawUnitDiscount);

    // Apply Round Off rule if configured or if any discount is applied:
    // Core Requirement: "Part Discounted Value to be Roundoff up 10/-"
    // Audio: "discount එක අඩු වුනාම වැඩි 10 ට price එක round off වෙන්න ඕනිනේ"
    const opt = (roundOption || itemEntry?.roundOffOption || 'No Round Off').trim();
    const hasDiscount = Boolean(discPct > 0 || discAmt > 0);
    const shouldCeil = Boolean(isRoundOff || opt === 'Round Up' || opt === 'Up' || itemEntry?.is_round_off || hasDiscount);

    let unitSellingPrice = rawDiscountedUnit;
    if (shouldCeil) {
      // Formula: RoundedAmount = Math.ceil(UnitSellingPrice / 10.0) * 10
      unitSellingPrice = Math.ceil(rawDiscountedUnit / 10.0) * 10;
    } else if (opt === 'Round Down' || opt === 'Down') {
      const step = Number(roundStep) || 10;
      unitSellingPrice = Math.floor(rawDiscountedUnit / step) * step;
    }

    const netValue = Math.round(unitSellingPrice * qty * 100) / 100;
    const grossTotal = Math.round(rate * qty * 100) / 100;
    const effectiveDiscAmt = Math.max(0, grossTotal - netValue);
    const effectiveDiscPct = grossTotal > 0 ? (effectiveDiscAmt / grossTotal) * 100 : 0;

    return {
      rate: rate.toFixed(2),
      price: unitSellingPrice.toFixed(2),
      quantity: qtyVal,
      discountPercentage: hasDiscount
        ? (source === 'percentage' && discPctVal !== '' ? String(discPctVal) : effectiveDiscPct.toFixed(2))
        : (discPctVal !== '' ? String(discPctVal) : ''),
      discountAmount: hasDiscount
        ? effectiveDiscAmt.toFixed(2)
        : (discAmtVal !== '' ? String(discAmtVal) : ''),
      finalPrice: netValue.toFixed(2),
      value: netValue.toFixed(2),
      total: netValue.toFixed(2),
      is_round_off: shouldCeil,
    };
  };

  // Grand Total of Invoice Items
  const invoiceSubTotal = lineItems.reduce(
    (acc, item) => acc + (parseFloat(item.finalPrice !== undefined ? item.finalPrice : item.value) || 0),
    0
  );
  const specialDiscVal = parseFloat(payment.specialDiscount) || 0;
  const totalAmount = Math.max(0, invoiceSubTotal - specialDiscVal);
  const paidAmount =
    payment.customerPaidAmount !== '' && !isNaN(parseFloat(payment.customerPaidAmount))
      ? parseFloat(payment.customerPaidAmount)
      : (payment.amountReceived !== '' && !isNaN(parseFloat(payment.amountReceived))
          ? parseFloat(payment.amountReceived)
          : 0);

  // Balance: Paid - Total (matches screenshot: Paid 5,000, Total 4,564.80 => Balance 435.20)
  const balanceAmount =
    payment.customerPaidAmount !== '' || payment.amountReceived !== ''
      ? (paidAmount - totalAmount)
      : 0;

  const amountToPay = totalAmount;
  const amountReceivedVal = paidAmount;
  const dueAmount = balanceAmount < 0 ? Math.abs(balanceAmount) : 0;

  // Handle Customer Dropdown Selection
  const handleCustomerDropdownChange = (e) => {
    const val = e.target.value;
    if (!val) {
      setInvoiceHeader((prev) => ({
        ...prev,
        customerCode: '',
        customerName: 'Walk In Customer',
        customerAddress: 'No Address',
        customerTelephone: '-',
      }));
      return;
    }
    const match = customersList.find((c) => (c.code || c.customerCode) === val);
    if (match) {
      setInvoiceHeader((prev) => ({
        ...prev,
        customerCode: match.code || match.customerCode || '',
        customerName: match.name || '',
        customerAddress: match.address || 'No Address',
        customerTelephone: match.telephone1 || match.telephone || '-',
      }));

      // Apply customer discount if configured
      if (match.discount && Number(match.discount) > 0 && !itemEntry.discountPercentage && (itemEntry.rate || itemEntry.price)) {
        const baseRate = itemEntry.rate || itemEntry.price || '0';
        const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
        const comp = computeLinePricing(
          baseRate,
          itemEntry.quantity || '1',
          Number(match.discount).toFixed(2),
          '',
          'percentage',
          itemEntry.roundOffOption,
          itemEntry.roundOffStep,
          isRound
        );
        setItemEntry((prev) => ({
          ...prev,
          price: comp.price,
          discountPercentage: comp.discountPercentage,
          discountAmount: comp.discountAmount,
          finalPrice: comp.finalPrice,
          value: comp.finalPrice,
          total: comp.finalPrice,
          is_round_off: comp.is_round_off,
        }));
      }
    }
  };

  // Select Customer from Lookup Modal
  const handleSelectCustomerFromLookup = (cust) => {
    setInvoiceHeader((prev) => ({
      ...prev,
      customerCode: cust.code || cust.customerCode || '',
      customerName: cust.name || '',
      customerAddress: cust.address || 'No Address',
      customerTelephone: cust.telephone1 || cust.telephone || '-',
    }));

    if (cust.discount && Number(cust.discount) > 0 && !itemEntry.discountPercentage && (itemEntry.rate || itemEntry.price)) {
      const baseRate = itemEntry.rate || itemEntry.price || '0';
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const comp = computeLinePricing(
        baseRate,
        itemEntry.quantity || '1',
        Number(cust.discount).toFixed(2),
        '',
        'percentage',
        itemEntry.roundOffOption,
        itemEntry.roundOffStep,
        isRound
      );
      setItemEntry((prev) => ({
        ...prev,
        price: comp.price,
        discountPercentage: comp.discountPercentage,
        discountAmount: comp.discountAmount,
        finalPrice: comp.finalPrice,
        value: comp.finalPrice,
        total: comp.finalPrice,
        is_round_off: comp.is_round_off,
      }));
    }
    setLookupModal({ isOpen: false, type: null, title: '', search: '' });
  };

  // Select Customer from Left Listbox
  const handleSelectCustomerFromListbox = (cust) => {
    if (!cust) return;
    const code = cust.code || cust.customerCode || '';
    setInvoiceHeader((prev) => ({
      ...prev,
      customerCode: code,
      customerName: cust.name || '',
      customerAddress: cust.address || 'No Address',
      customerTelephone: cust.telephone1 || cust.telephone || '-',
    }));

    if (cust.discount && Number(cust.discount) > 0 && (itemEntry.rate || itemEntry.price)) {
      const baseRate = itemEntry.rate || itemEntry.price || '0';
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const comp = computeLinePricing(
        baseRate,
        itemEntry.quantity || '1',
        Number(cust.discount).toFixed(2),
        '',
        'percentage',
        itemEntry.roundOffOption,
        itemEntry.roundOffStep,
        isRound
      );
      setItemEntry((prev) => ({
        ...prev,
        price: comp.price,
        discountPercentage: comp.discountPercentage,
        discountAmount: comp.discountAmount,
        finalPrice: comp.finalPrice,
        value: comp.finalPrice,
        total: comp.finalPrice,
        is_round_off: comp.is_round_off,
      }));
    }
  };

  // Calculate subtotal, discount amounts, and preview totals for Calculate Discount Modal
  const discountCalculationSummary = useMemo(() => {
    // 1. Filter eligible material items (excluding Labour / delivery charge lines)
    const eligibleItems = lineItems.filter(
      (li) => !li.isService && li.jobType !== 'Labour' && li.type !== 'Labour'
    );
    const nonEligibleItems = lineItems.filter(
      (li) => li.isService || li.jobType === 'Labour' || li.type === 'Labour'
    );

    // 2. Gross subtotal of eligible items based on original unit selling prices
    const eligibleGrossSubTotal = eligibleItems.reduce((acc, item) => {
      const p = parseFloat(item.sellingPrice !== undefined ? item.sellingPrice : (item.price || 0)) || 0;
      const q = parseFloat(item.quantity) || 1;
      return acc + (p * q);
    }, 0);

    // 3. Gross subtotal of non-eligible items (Labour/delivery charges)
    const nonEligibleGrossSubTotal = nonEligibleItems.reduce((acc, item) => {
      const p = parseFloat(item.sellingPrice !== undefined ? item.sellingPrice : (item.price || 0)) || 0;
      const q = parseFloat(item.quantity) || 1;
      return acc + (p * q);
    }, 0);

    const totalGrossSubTotal = eligibleGrossSubTotal + nonEligibleGrossSubTotal;

    const parsedPct = parseFloat(discountInputPercentage);
    const isValidPct = !isNaN(parsedPct) && parsedPct >= 0 && parsedPct <= 100;
    const effectivePct = isValidPct ? parsedPct : 0;

    // 4. Calculate total discount amount across eligible items with per-line 2-decimal precision
    const calculatedDiscountAmount = eligibleItems.reduce((acc, item) => {
      const p = parseFloat(item.sellingPrice !== undefined ? item.sellingPrice : (item.price || 0)) || 0;
      const q = parseFloat(item.quantity) || 1;
      const gross = Math.round(p * q * 100) / 100;
      const discAmt = Math.round((gross * effectivePct) / 100 * 100) / 100;
      return acc + discAmt;
    }, 0);

    const specDisc = parseFloat(payment.specialDiscount) || 0;
    const newNetTotal = Math.max(0, Math.round((totalGrossSubTotal - calculatedDiscountAmount - specDisc) * 100) / 100);

    return {
      eligibleCount: eligibleItems.length,
      nonEligibleCount: nonEligibleItems.length,
      eligibleGrossSubTotal: Math.round(eligibleGrossSubTotal * 100) / 100,
      totalGrossSubTotal: Math.round(totalGrossSubTotal * 100) / 100,
      effectivePct,
      isValidPct,
      calculatedDiscountAmount: Math.round(calculatedDiscountAmount * 100) / 100,
      newNetTotal,
    };
  }, [lineItems, discountInputPercentage, payment.specialDiscount]);

  // Button: Cal. Discount (Open Calculate Discount Modal)
  const handleCalculateDiscount = () => {
    // Check if eligible items share an existing discount percentage
    const eligibleItems = lineItems.filter(
      (li) => !li.isService && li.jobType !== 'Labour' && li.type !== 'Labour'
    );
    if (eligibleItems.length > 0) {
      const firstDisc = eligibleItems[0].discountPercentage;
      const allSame = eligibleItems.every((li) => Number(li.discountPercentage) === Number(firstDisc));
      setDiscountInputPercentage(allSame && Number(firstDisc) > 0 ? String(firstDisc) : '');
    } else {
      setDiscountInputPercentage('');
    }
    setDiscountInputError('');
    setDiscountModalOpen(true);
    setTimeout(() => {
      discountInputRef.current?.focus();
      discountInputRef.current?.select();
    }, 50);
  };

  // Close Calculate Discount Modal
  const handleCloseDiscountModal = () => {
    setDiscountModalOpen(false);
    setDiscountInputError('');
  };

  // Clear Calculate Discount Modal input
  const handleClearDiscountModal = () => {
    setDiscountInputPercentage('');
    setDiscountInputError('');
    discountInputRef.current?.focus();
  };

  // Handle Percentage Input Change
  const handleDiscountPercentageInputChange = (val) => {
    setDiscountInputPercentage(val);
    if (val === '') {
      setDiscountInputError('');
      return;
    }
    const num = parseFloat(val);
    if (isNaN(num)) {
      setDiscountInputError('Please enter a valid number');
    } else if (num < 0 || num > 100) {
      setDiscountInputError('Percentage must be between 0% and 100%');
    } else {
      setDiscountInputError('');
    }
  };

  // Apply Common Discount to All Eligible Items
  const handleApplyDiscountModal = () => {
    const rawVal = String(discountInputPercentage || '').trim();
    if (rawVal === '') {
      setDiscountInputError('Please enter a discount percentage');
      discountInputRef.current?.focus();
      return;
    }

    const pct = parseFloat(rawVal);
    if (isNaN(pct) || pct < 0 || pct > 100) {
      setDiscountInputError('Percentage must be between 0% and 100%');
      discountInputRef.current?.focus();
      return;
    }

    const eligibleCount = lineItems.filter(
      (li) => !li.isService && li.jobType !== 'Labour' && li.type !== 'Labour'
    ).length;

    if (eligibleCount === 0) {
      showNotification('No eligible material items in invoice to apply discount', 'warning');
      setDiscountModalOpen(false);
      return;
    }

    // Apply common discount percentage to all eligible items
    // Replaces previous discount percentage rather than stacking
    setLineItems((prev) =>
      prev.map((item) => {
        const isLabour = item.jobType === 'Labour' || item.type === 'Labour' || Boolean(item.isService);
        if (isLabour) return item;

        const baseRate = Number(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
        const qty = Number(item.quantity) || 1;
        const isRound = Boolean(item.is_round_off || item.roundOff || item.roundOffOption === 'Round Up' || item.roundOffOption === 'Up');
        const comp = computeLinePricing(baseRate, qty, pct, 0, 'percentage', item.roundOffOption, item.roundOffStep, isRound);

        return {
          ...item,
          is_round_off: comp.is_round_off,
          roundOff: comp.is_round_off,
          sellingPrice: parseFloat(comp.price) || baseRate,
          price: parseFloat(comp.price) || baseRate,
          rate: baseRate.toFixed(2),
          discountPercentage: pct,
          discountAmount: parseFloat(comp.discountAmount) || 0,
          discount: pct > 0 ? `${pct}%` : '0%',
          value: parseFloat(comp.finalPrice) || 0,
          finalPrice: parseFloat(comp.finalPrice) || 0,
          total: parseFloat(comp.finalPrice) || 0,
        };
      })
    );

    // Also update draft itemEntry if an eligible item is currently loaded
    if (itemEntry.code && invoiceHeader.jobType !== 'Labour') {
      const baseRate = parseFloat(itemEntry.rate !== '' && itemEntry.rate !== undefined ? itemEntry.rate : (itemEntry.price || 0)) || 0;
      const qty = parseFloat(itemEntry.quantity) || 1;
      const comp = computeLinePricing(
        baseRate,
        qty,
        pct,
        0,
        'percentage',
        itemEntry.roundOffOption,
        itemEntry.roundOffStep,
        itemEntry.is_round_off
      );
      setItemEntry((prev) => ({
        ...prev,
        price: comp.price,
        discountPercentage: String(pct),
        discountAmount: comp.discountAmount,
        finalPrice: comp.finalPrice,
        value: comp.finalPrice,
        total: comp.finalPrice,
        is_round_off: comp.is_round_off,
      }));
    }

    setDiscountModalOpen(false);
    setDiscountInputError('');
    showNotification(`Applied ${pct}% discount to all eligible invoice items`, 'success');
  };

  // Button: Rem. Discount (Remove Discount)
  const handleRemoveDiscount = () => {
    setItemEntry((prev) => {
      const baseRate = parseFloat(prev.rate !== '' && prev.rate !== undefined ? prev.rate : (prev.price || 0)) || 0;
      const comp = computeLinePricing(
        baseRate,
        prev.quantity || '1',
        '0',
        '0',
        'percentage',
        prev.roundOffOption,
        prev.roundOffStep,
        prev.is_round_off
      );
      return {
        ...prev,
        price: comp.price,
        rate: baseRate.toFixed(2),
        discountPercentage: '0',
        discountAmount: '0',
        finalPrice: comp.finalPrice,
        value: comp.finalPrice,
        total: comp.finalPrice,
      };
    });
    setLineItems((prev) =>
      prev.map((item) => {
        const isLabour = item.jobType === 'Labour' || item.type === 'Labour' || Boolean(item.isService);
        if (isLabour) return item;
        const baseRate = Number(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
        const qty = Number(item.quantity) || 1;
        const gross = Math.round(baseRate * qty * 100) / 100;
        return {
          ...item,
          sellingPrice: baseRate,
          price: baseRate,
          rate: baseRate.toFixed(2),
          discountPercentage: 0,
          discountAmount: 0,
          discount: '0%',
          value: gross,
          finalPrice: gross,
          total: gross,
        };
      })
    );
    showNotification('Discounts removed');
  };

  // Open Invoice Note Modal
  const handleOpenNoteModal = () => {
    setNoteInputText(invoiceHeader.note || invoiceHeader.remark || '');
    setNoteModalOpen(true);
    setTimeout(() => {
      noteTextareaRef.current?.focus();
    }, 50);
  };

  // Close Invoice Note Modal (Cancel)
  const handleCloseNoteModal = () => {
    setNoteModalOpen(false);
  };

  // Clear Note input
  const handleClearNoteModal = () => {
    setNoteInputText('');
    noteTextareaRef.current?.focus();
  };

  // Save Note to invoice
  const handleSaveNoteModal = async () => {
    const trimmed = (noteInputText || '').trim();

    // 1. Update local invoiceHeader state immediately
    setInvoiceHeader((prev) => ({
      ...prev,
      note: trimmed,
      remark: trimmed,
    }));

    // 2. If invoice is already persisted in database, save directly via dedicated note endpoint
    if (activeInvoiceId) {
      try {
        setSavingNote(true);
        const res = await api.patch(`/invoices/${activeInvoiceId}/note`, {
          note: trimmed,
          remark: trimmed,
        });
        if (res.data?.success) {
          showNotification('Invoice note saved successfully', 'success');
        } else {
          showNotification('Note attached to invoice', 'info');
        }
      } catch (err) {
        console.error('Error saving invoice note:', err);
        try {
          await api.put(`/invoices/${activeInvoiceId}`, {
            note: trimmed,
            remark: trimmed,
          });
          showNotification('Invoice note saved successfully', 'success');
        } catch (e2) {
          showNotification('Note saved locally in invoice session', 'info');
        }
      } finally {
        setSavingNote(false);
      }
    } else {
      // 3. Draft invoice: retained in draft state, will persist upon invoice save
      showNotification('Note attached to draft invoice', 'info');
    }

    setNoteModalOpen(false);
  };

  // Select Invoice from Lookup Modal
  const handleSelectInvoiceFromLookup = async (inv) => {
    if (inv.isManualInvoice || inv.invoiceType === 'Manual' || String(inv.invoiceNumber || '').toUpperCase().startsWith('MAN-')) {
      showNotification(`Invoice '${inv.invoiceNumber}' is a Manual Invoice. Please use the Manual Invoice screen to manage manual invoices.`, 'warning');
      return;
    }
    const invNum = inv.invoiceNumber || String(inv.no || '');
    setLookupModal({ isOpen: false, type: null, title: '', search: '' });

    try {
      setLoading(true);
      const returnData = await fetchInvoiceReturnData(invNum);
      if (returnData && returnData.invoice) {
        loadInvoiceData(returnData.invoice, returnData.lineItems);
        setInvoiceSearchState({
          status: 'matched',
          matchedInvoiceNumber: invNum,
          matchedInvoiceData: returnData,
        });
        showNotification(`Loaded Invoice #${invNum}`, 'success');
        return;
      }
    } catch {
      // Fallback to loading inv directly
    } finally {
      setLoading(false);
    }

    loadInvoiceData(inv);
    setInvoiceSearchState({
      status: 'matched',
      matchedInvoiceNumber: invNum,
    });
    showNotification(`Loaded Invoice #${invNum}`, 'success');
  };

  // Handle typing in Invoice Number field
  const handleInvoiceNumberChange = (e) => {
    const val = e.target.value;
    setInvoiceHeader((prev) => ({ ...prev, invoiceNumber: val }));
    if (invoiceSearchState.status !== 'idle') {
      setInvoiceSearchState({
        status: 'idle',
        matchedInvoiceNumber: '',
        matchedInvoiceData: null,
      });
    }
  };

  // Helper to fetch invoice details for return with seamless fallback between endpoints
  const fetchInvoiceReturnData = async (invoiceNumber) => {
    const encNum = encodeURIComponent(invoiceNumber);
    try {
      const res = await api.get(`/invoices/return-details/${encNum}?bypassSameDay=true`);
      if (res.data?.success && res.data?.data) {
        return res.data.data;
      }
      if (res.data && res.data.found === false) {
        throw new Error(res.data.message || `Invoice '${invoiceNumber}' not found.`);
      }
      if (res.data && res.data.success === false && res.data.message) {
        throw new Error(res.data.message);
      }
    } catch (err) {
      if (err.message && !err.response) {
        throw err;
      }
      if (err.response?.status === 404 || err.response?.data?.message?.includes('Resource not found') || err.response?.data?.message?.includes('not found')) {
        // Seamless fallback to /damage-returns/invoice/:invoiceNumber
        try {
          const fallbackRes = await api.get(`/damage-returns/invoice/${encNum}?bypassSameDay=true`);
          if (fallbackRes.data?.success && fallbackRes.data?.data) {
            return fallbackRes.data.data;
          }
        } catch (fallbackErr) {
          throw fallbackErr;
        }
      }
      throw err;
    }
    throw new Error(`Invoice '${invoiceNumber}' not found.`);
  };

  // Activate Invoice Return Mode directly in the Sales Invoice screen
  const handleActivateReturnMode = async (targetInvNum = null, cachedData = null) => {
    const rawNum = targetInvNum !== null ? targetInvNum : invoiceHeader.invoiceNumber;
    const queryNum = String(rawNum || '').trim();
    if (!queryNum) {
      showNotification('Please enter an Invoice Number to search for return', 'warning');
      invoiceNumberInputRef.current?.focus();
      return;
    }

    let returnData = cachedData;
    if (!returnData) {
      try {
        setLoading(true);
        showNotification(`Searching for Invoice '${queryNum}'...`, 'info');
        returnData = await fetchInvoiceReturnData(queryNum);
      } catch (err) {
        setInvoiceSearchState({
          status: 'not_found',
          matchedInvoiceNumber: queryNum,
          matchedInvoiceData: null,
        });
        showNotification(err.response?.data?.message || err.message || 'Invoice not found.', 'error');
        return;
      } finally {
        setLoading(false);
      }
    }

    const { invoice, lineItems, previousReturns = [] } = returnData;
    if (invoice.isManualInvoice || invoice.invoiceType === 'Manual' || String(invoice.invoiceNumber || '').toUpperCase().startsWith('MAN-')) {
      showNotification(`Invoice '${invoice.invoiceNumber || queryNum}' is a Manual Invoice. Manual invoices cannot be processed in Sales Return.`, 'warning');
      return;
    }
    const canonicalNum = invoice.invoiceNumber || String(invoice.no || queryNum);

    // Load original invoice details into header and form
    loadInvoiceData(invoice, lineItems);

    // If invoice has prior return records in MongoDB, prepare lastReturnNumber and printable return history
    if (previousReturns && previousReturns.length > 0) {
      const latestPrev = previousReturns[previousReturns.length - 1];
      if (latestPrev.returnNumber) {
        setLastReturnNumber(latestPrev.returnNumber);
      }
      const historicalItems = previousReturns.map((r) => {
        const itemInfo = r.returnedItem || {};
        const matchedLi = (lineItems || []).find(
          (li) => String(li.itemCode || li.code || '').toUpperCase() === String(itemInfo.itemCode || '').toUpperCase()
        );
        return {
          itemCode: itemInfo.itemCode || '',
          description: itemInfo.description || (matchedLi?.description || ''),
          originalSoldQuantity: Number(itemInfo.purchasedQuantity || matchedLi?.purchasedQuantity || 0),
          previouslyReturnedQuantity: 0,
          currentReturnQuantity: Number(itemInfo.returnedQuantity || 0),
          sellingPrice: Number(itemInfo.unitPrice || matchedLi?.unitPrice || 0),
          discountPercentage: Number(matchedLi?.discountPercentage || 0),
          discountAmount: Number(matchedLi?.discountAmount || 0),
          effectiveUnitPrice: Number(itemInfo.unitPrice || matchedLi?.effectiveUnitPrice || 0),
          returnValue: Number(r.refundAmount || 0),
        };
      });

      const totalRetAmt = previousReturns.reduce((acc, r) => acc + (Number(r.refundAmount) || 0), 0);

      setLastProcessedReturn({
        returnNumber: latestPrev.returnNumber || 'CDR-0001',
        originalInvoiceNumber: canonicalNum,
        originalInvoiceDate: invoice.date,
        returnDate: new Date(latestPrev.date || latestPrev.createdAt || Date.now()).toLocaleDateString('en-CA'),
        returnTime: new Date(latestPrev.date || latestPrev.createdAt || Date.now()).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        customerCode: invoice.customerCode || invoice.cuscode || '',
        customerName: invoice.customerName || invoice.cusname || 'Walk In Customer',
        customerTelephone: invoice.customerTelephone || invoice.telephone || '',
        customerAddress: invoice.customerAddress || '',
        paymentMethod: invoice.paymentMethod || 'Cash',
        returnedItems: historicalItems,
        totalReturnAmount: totalRetAmt,
        balanceAdjusted: 0,
        refundPaid: totalRetAmt,
        user: latestPrev.createdBy || 'PC004',
        returnReason: latestPrev.returnedItem?.returnReason || 'Customer Return',
      });
    }

    // Map all original invoice line items into Return Mode items
    const mappedItems = (lineItems || []).map((li) => {
      const soldQty = Number(li.purchasedQuantity || 0);
      const prevRet = Number(li.previousReturnedQuantity || 0);
      const availRet = Math.max(0, Math.round((soldQty - prevRet) * 100) / 100);
      const unitPrice = Number(li.unitPrice || 0);
      const discPct = Number(li.discountPercentage || 0);
      const discAmt = Number(li.discountAmount || 0);
      const effectiveUnitPrice = Number(li.effectiveUnitPrice || unitPrice);

      return {
        itemCode: li.itemCode,
        description: li.description || '',
        originalSoldQuantity: soldQty,
        previouslyReturnedQuantity: prevRet,
        availableReturnQuantity: availRet,
        returnQuantity: '',
        sellingPrice: unitPrice,
        discountPercentage: discPct,
        discountAmount: discAmt,
        effectiveUnitPrice: effectiveUnitPrice,
        returnValue: 0,
        canReturn: availRet > 0,
      };
    });

    setReturnItems(mappedItems);
    setIsReturnMode(true);
    setSelectedReturnItemIndex(mappedItems.findIndex((it) => it.canReturn));
    setInvoiceSearchState({
      status: 'matched',
      matchedInvoiceNumber: canonicalNum,
      matchedInvoiceData: returnData,
    });

    const allFullyReturned = mappedItems.length > 0 && mappedItems.every((it) => it.availableReturnQuantity === 0);
    if (allFullyReturned) {
      showNotification('This invoice has already been fully returned.', 'warning');
    } else {
      showNotification(
        `Invoice Return Mode activated for Invoice #${canonicalNum}. Enter return quantities in the table below.`,
        'success'
      );
    }

    setTimeout(() => {
      const firstEditableInput = document.querySelector('.sofast-return-table-qty-input:not([disabled])');
      firstEditableInput?.focus();
      firstEditableInput?.select();
    }, 120);
  };

  // Exit Return Mode and switch back to normal Sales Invoice mode
  const handleExitReturnMode = () => {
    setIsReturnMode(false);
    setIsReturnPrintMode(false);
    setReturnItems([]);
    setSelectedReturnItemIndex(-1);
    setInvoiceSearchState({
      status: 'idle',
      matchedInvoiceNumber: '',
      matchedInvoiceData: null,
    });
    showNotification('Exited Invoice Return Mode.', 'info');
  };

  // Double-Enter Trigger & Keyboard Handler for Invoice Number field:
  // - Pressing Enter once: Performs standard invoice search/lookup and loads invoice details.
  // - Pressing Enter twice consecutively (within 600ms threshold or after invoice is loaded): Initiates Return Mode.
  // - Validates that invoice exists and has not already been fully returned before opening Return Mode.
  const handleInvoiceNumberKeyDown = async (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();

      const inputVal = String(invoiceHeader.invoiceNumber || '').trim();
      if (!inputVal) {
        showNotification('Please enter an Invoice Number to search.', 'warning');
        return;
      }

      const now = Date.now();
      const timeSinceLastEnter = now - (lastInvoiceEnterTimeRef.current || 0);
      lastInvoiceEnterTimeRef.current = now;
      const isConsecutiveQuickEnter = timeSinceLastEnter > 0 && timeSinceLastEnter < 600;

      // Case 1: Invoice was ALREADY searched and matched on screen.
      // Pressing Enter now triggers Return Mode immediately!
      if (
        invoiceSearchState.status === 'matched' &&
        invoiceSearchState.matchedInvoiceNumber.toUpperCase() === inputVal.toUpperCase()
      ) {
        const cachedData = invoiceSearchState.matchedInvoiceData;
        const allFullyReturned =
          cachedData?.allFullyReturned ||
          (cachedData?.lineItems &&
            cachedData.lineItems.length > 0 &&
            cachedData.lineItems.every((it) => it.availableReturnQuantity === 0));

        if (allFullyReturned) {
          showNotification(
            `All items on Invoice #${inputVal} have already been fully returned. Cannot initiate return.`,
            'warning'
          );
          return;
        }

        handleActivateReturnMode(inputVal, cachedData);
        return;
      }

      // If a search is already in flight, record rapid second Enter
      if (isInvoiceSearchRunningRef.current) {
        if (isConsecutiveQuickEnter) {
          consecutiveEnterCountRef.current = (consecutiveEnterCountRef.current || 1) + 1;
        }
        return;
      }

      // Case 2: First Enter or Rapid Double-Enter initiation
      try {
        setLoading(true);
        isInvoiceSearchRunningRef.current = true;
        consecutiveEnterCountRef.current = 1;
        showNotification(`Searching for Invoice '${inputVal}'...`, 'info');

        const returnData = await fetchInvoiceReturnData(inputVal);
        const { invoice, lineItems } = returnData;

        if (
          invoice.isManualInvoice ||
          invoice.invoiceType === 'Manual' ||
          String(invoice.invoiceNumber || '').toUpperCase().startsWith('MAN-')
        ) {
          showNotification(
            `Invoice '${inputVal}' is a Manual Invoice. Please use the Manual Invoice screen to manage manual invoices.`,
            'warning'
          );
          return;
        }

        const canonicalNum = invoice.invoiceNumber || String(invoice.no || inputVal);

        // Load original invoice details onto screen so user sees the validated invoice
        loadInvoiceData(invoice, lineItems);

        setInvoiceSearchState({
          status: 'matched',
          matchedInvoiceNumber: canonicalNum,
          matchedInvoiceData: returnData,
        });

        const allFullyReturned =
          returnData?.allFullyReturned ||
          (lineItems &&
            lineItems.length > 0 &&
            lineItems.every((it) => it.availableReturnQuantity === 0));

        // If double Enter occurred within 600ms threshold or second enter arrived while loading
        if (isConsecutiveQuickEnter || consecutiveEnterCountRef.current > 1) {
          if (allFullyReturned) {
            showNotification(
              `All items on Invoice #${canonicalNum} have already been fully returned. Cannot initiate return.`,
              'warning'
            );
          } else {
            handleActivateReturnMode(canonicalNum, returnData);
          }
        } else {
          // Single Enter: invoice loaded, ready for next enter or review
          if (allFullyReturned) {
            showNotification(
              `Invoice #${canonicalNum} loaded. All items have already been fully returned.`,
              'warning'
            );
          } else {
            showNotification(
              `Invoice #${canonicalNum} loaded. Press Enter again to initiate Return Mode.`,
              'info'
            );
          }
        }
      } catch (err) {
        setInvoiceSearchState({
          status: 'not_found',
          matchedInvoiceNumber: inputVal,
          matchedInvoiceData: null,
        });
        showNotification(err.response?.data?.message || err.message || `Invoice '${inputVal}' not found.`, 'error');
      } finally {
        setLoading(false);
        isInvoiceSearchRunningRef.current = false;
        consecutiveEnterCountRef.current = 0;
      }
    } else if (e.key === 'Escape') {
      if (isReturnMode) {
        handleExitReturnMode();
      }
    }
  };

  // One-click helper: Select all available item return quantities
  const handleReturnAllItems = () => {
    setReturnItems((prev) =>
      prev.map((it) => {
        if (!it.canReturn || it.availableReturnQuantity <= 0) return it;
        const lineVal = Math.round(it.availableReturnQuantity * it.effectiveUnitPrice * 100) / 100;
        return {
          ...it,
          returnQuantity: it.availableReturnQuantity,
          returnValue: lineVal,
        };
      })
    );
    showNotification('All available item quantities selected for return.', 'info');
  };

  // Helper: Clear return quantities in Return Mode
  const handleClearReturnQuantities = () => {
    setReturnItems((prev) =>
      prev.map((it) => ({
        ...it,
        returnQuantity: '',
        returnValue: 0,
      }))
    );
    showNotification('Return quantities cleared.', 'info');
  };

  // Handle return quantity change in Return Mode table
  const handleReturnItemQtyChange = (idx, rawVal) => {
    setReturnItems((prev) => {
      const next = [...prev];
      const target = next[idx];
      if (!target) return prev;

      if (!target.canReturn) {
        showNotification(`Item '${target.itemCode}' has already been fully returned.`, 'warning');
        return prev;
      }

      if (rawVal === '' || rawVal === null) {
        next[idx] = { ...target, returnQuantity: '', returnValue: 0 };
        return next;
      }

      let numVal = Number(rawVal);
      if (isNaN(numVal) || numVal < 0) {
        showNotification('Return quantity must be greater than zero and not negative.', 'warning');
        numVal = 0;
      }

      if (numVal > target.availableReturnQuantity) {
        showNotification(
          `Cannot return ${numVal}. Maximum available return quantity for ${target.itemCode} is ${target.availableReturnQuantity}.`,
          'warning'
        );
        numVal = target.availableReturnQuantity;
      }

      const lineVal = Math.round(numVal * target.effectiveUnitPrice * 100) / 100;
      next[idx] = {
        ...target,
        returnQuantity: numVal === 0 ? '' : numVal,
        returnValue: lineVal,
      };
      return next;
    });
  };

  // Keyboard navigation inside Return Mode table
  const handleReturnQtyKeyDown = (e, index) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();

      const nextIndex = returnItems.findIndex((it, i) => i > index && it.canReturn);
      if (nextIndex !== -1 && returnQtyInputsRef.current[nextIndex]) {
        returnQtyInputsRef.current[nextIndex].focus();
        returnQtyInputsRef.current[nextIndex].select();
        setSelectedReturnItemIndex(nextIndex);
      } else {
        handleConfirmAndProcessReturn();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = returnItems.findIndex((it, i) => i > index && it.canReturn);
      if (nextIndex !== -1 && returnQtyInputsRef.current[nextIndex]) {
        returnQtyInputsRef.current[nextIndex].focus();
        setSelectedReturnItemIndex(nextIndex);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      for (let i = index - 1; i >= 0; i--) {
        if (returnItems[i]?.canReturn && returnQtyInputsRef.current[i]) {
          returnQtyInputsRef.current[i].focus();
          setSelectedReturnItemIndex(i);
          break;
        }
      }
    } else if (e.key === 'Escape') {
      handleExitReturnMode();
    }
  };

  // Confirm and Process Invoice Return
  const handleConfirmAndProcessReturn = async () => {
    if (isSubmittingReturnRef.current) return;

    const selectedLines = returnItems.filter((it) => Number(it.returnQuantity) > 0);

    if (selectedLines.length === 0) {
      showNotification('Please enter return quantity (> 0) for at least one item.', 'warning');
      return;
    }

    for (const it of selectedLines) {
      const qty = Number(it.returnQuantity);
      if (qty <= 0) {
        showNotification(`Invalid return quantity for item ${it.itemCode}`, 'error');
        return;
      }
      if (qty > it.availableReturnQuantity) {
        showNotification(
          `Cannot return ${qty} of ${it.itemCode}. Max available is ${it.availableReturnQuantity}.`,
          'error'
        );
        return;
      }
    }

    const invNum = invoiceHeader.invoiceNumber || String(invoiceHeader.no || '');

    // Confirmation message matching exact specification:
    // Message: "Do you wish to return this invoice?"
    // Buttons: YES / NO
    const confirmedAction = await showConfirm({
      title: 'Confirm Invoice Return',
      message: 'Do you wish to return this invoice?',
      type: 'question',
      buttons: [
        { key: 'yes', label: 'YES', isPrimary: true, isDefault: true, title: 'Confirm Return' },
        { key: 'no', label: 'NO', isDefault: false, title: 'Cancel Return' },
      ],
    });

    if (confirmedAction !== 'yes') {
      return; // NO: Cancel the return confirmation and keep current return screen open
    }

    try {
      setIsSubmittingReturn(true);
      isSubmittingReturnRef.current = true;

      const payload = {
        invoiceNumber: invNum,
        returnedItems: selectedLines.map((it) => ({
          itemCode: it.itemCode,
          returnedQuantity: Number(it.returnQuantity),
          itemCondition: 'GOOD',
          returnReason: 'Customer Return',
        })),
        returnReason: 'Customer Return',
        returnNotes: `Invoice Return #${invNum}`,
        adjustCustomerBalance: true,
      };

      let res;
      try {
        res = await api.post(`/invoices/${encodeURIComponent(invNum)}/return`, payload);
      } catch (postErr) {
        if (postErr.response?.status === 404) {
          res = await api.post('/damage-returns/process-return', {
            ...payload,
            invoiceNumber: invNum,
          });
        } else {
          throw postErr;
        }
      }

      if (res.data?.success) {
        const returnData = res.data.data;
        const returnNumber = returnData?.returnNumber || 'CDR-0001';
        setLastReturnNumber(returnNumber);

        // Build complete Return Bill document referencing the original invoice number
        const returnBillDoc = {
          returnNumber: returnNumber,
          originalInvoiceNumber: invNum,
          originalInvoiceDate: returnData?.invoiceDate || invoiceHeader.date,
          returnDate: new Date().toLocaleDateString('en-CA'),
          returnTime: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
          customerCode: invoiceHeader.customerCode || returnData?.customerCode || '',
          customerName: invoiceHeader.customerName || returnData?.customerName || 'Walk In Customer',
          customerTelephone: invoiceHeader.customerTelephone || returnData?.customerTelephone || '',
          customerAddress: invoiceHeader.customerAddress || returnData?.customerAddress || '',
          paymentMethod: invoiceHeader.paymentMethod || returnData?.paymentMethod || 'Cash',
          returnedItems: selectedLines.map((it) => {
            const retQty = Number(it.returnQuantity);
            const price = Number(it.sellingPrice || 0);
            const discPct = Number(it.discountPercentage || 0);
            const discAmt = Number(it.discountAmount || 0);
            const effUnit = Number(it.effectiveUnitPrice || (price * (1 - discPct / 100)));
            const lineVal = Number(it.returnValue || (retQty * effUnit));
            return {
              itemCode: it.itemCode,
              description: it.description || '',
              originalSoldQuantity: Number(it.originalSoldQuantity || 0),
              previouslyReturnedQuantity: Number(it.previouslyReturnedQuantity || 0),
              currentReturnQuantity: retQty,
              sellingPrice: price,
              discountPercentage: discPct,
              discountAmount: discAmt,
              effectiveUnitPrice: effUnit,
              returnValue: lineVal,
            };
          }),
          totalReturnAmount: Number(returnData?.totalReturnAmount || selectedLines.reduce((acc, it) => acc + (Number(it.returnValue) || 0), 0)),
          balanceAdjusted: Number(returnData?.balanceAdjusted || 0),
          refundPaid: Number(returnData?.refundPaid !== undefined ? returnData.refundPaid : (returnData?.totalReturnAmount || 0)),
          user: 'PC004',
          returnReason: 'Customer Return',
        };

        setLastProcessedReturn(returnBillDoc);
        setIsReturnPrintMode(true);
        setPreviewModalOpen(true);

        // Display: "Invoice Return Successfully Completed."
        showNotification(`Invoice Return Successfully Completed for Invoice #${invNum}. Opening Return Bill print layout...`, 'success');

        // Automatically trigger print dialog
        requestAnimationFrame(() => {
          setTimeout(() => {
            try {
              window.print();
            } catch (printErr) {
              console.error('window.print error on return:', printErr);
              showNotification('Printing failed. Return remains saved. Click Print Return Bill to retry.', 'error');
            }
          }, 150);
        });

        // Refresh live item stock in background
        api.get('/items?limit=all').then((r) => {
          if (r.data?.data) setItemsList(r.data.data);
        }).catch(() => null);

        // Refresh invoices list
        api.get('/invoices?type=standard&limit=50').then((r) => {
          if (r.data?.data) {
            const standardOnly = r.data.data.filter(
              (inv) => !inv.isManualInvoice && inv.invoiceType !== 'Manual' && !String(inv.invoiceNumber || '').toUpperCase().startsWith('MAN-')
            );
            setInvoicesList(standardOnly);
          }
        }).catch(() => null);

        // Reload fresh invoice details & return limits
        const refreshedData = await fetchInvoiceReturnData(invNum).catch(() => null);
        if (refreshedData) {
          const { invoice, lineItems } = refreshedData;
          loadInvoiceData(invoice, lineItems);

          const updatedReturnItems = (lineItems || []).map((li) => {
            const soldQty = Number(li.purchasedQuantity || 0);
            const prevRet = Number(li.previousReturnedQuantity || 0);
            const availRet = Math.max(0, Math.round((soldQty - prevRet) * 100) / 100);
            return {
              itemCode: li.itemCode,
              description: li.description || '',
              originalSoldQuantity: soldQty,
              previouslyReturnedQuantity: prevRet,
              availableReturnQuantity: availRet,
              returnQuantity: '',
              sellingPrice: Number(li.unitPrice || 0),
              discountPercentage: Number(li.discountPercentage || 0),
              discountAmount: Number(li.discountAmount || 0),
              effectiveUnitPrice: Number(li.effectiveUnitPrice || li.unitPrice || 0),
              returnValue: 0,
              canReturn: availRet > 0,
            };
          });

          setReturnItems(updatedReturnItems);

          const allFullyReturned = updatedReturnItems.every((it) => it.availableReturnQuantity === 0);
          if (allFullyReturned) {
            showNotification('This invoice has already been fully returned.', 'warning');
          }
        }
      } else {
        showNotification(res.data?.message || 'Failed to process return', 'error');
      }
    } catch (err) {
      showNotification(err.response?.data?.message || err.message || 'Failed to process return', 'error');
    } finally {
      setIsSubmittingReturn(false);
      isSubmittingReturnRef.current = false;
    }
  };

  // Print Return Bill for completed or historical return without modifying database or updating stock again
  const handlePrintReturnBill = (returnDoc = null) => {
    const toPrint = returnDoc || lastProcessedReturn;
    if (!toPrint) {
      showNotification('No return bill available to print', 'warning');
      return;
    }
    setLastProcessedReturn(toPrint);
    setIsReturnPrintMode(true);
    setPreviewModalOpen(true);

    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          window.print();
        } catch (e) {
          console.error('window.print error on return bill:', e);
          showNotification('Printing failed. Return remains saved. Click Print Return Bill to retry.', 'error');
        }
      }, 150);
    });
  };

  // =========================================================================
  // ITEM SELECTION & STOCK MANAGEMENT
  // =========================================================================

  // Central function: Load item into entry draft with real stock, location, price, cost, and discount
  const loadItemIntoEntry = async (itemOrCode, requestedQty = '1') => {
    if (!itemOrCode) return;
    const code = typeof itemOrCode === 'string' ? itemOrCode.trim() : (itemOrCode.code || '').trim();
    if (!code) return;

    let item = typeof itemOrCode === 'object' && itemOrCode.description ? itemOrCode : null;
    if (!item || item.quantity === undefined) {
      item = itemsList.find(
        (i) =>
          i.code?.toLowerCase() === code.toLowerCase() ||
          i.barcode?.toLowerCase() === code.toLowerCase() ||
          i.barCode?.toLowerCase() === code.toLowerCase()
      );
    }

    // Always fetch latest data from backend API to guarantee real-time stock and GRN cost
    try {
      const res = await api.get(`/items/${encodeURIComponent(code)}?silent=true`);
      if (res.data?.success && res.data?.data) {
        item = res.data.data;
      }
    } catch (e) {
      // fallback to preloaded item if network call fails
    }

    if (!item) {
      showNotification('Item Code Not Found.', 'error');
      return;
    }

    setSelectedItemPreview(item);

    // 1. Location: Selected item's actual stock location from database
    const actualLocation = item.location || 'Main Store';

    // 2. Stock: Actual available quantity for selected item and location
    const storedStock = Number(
      item.quantity !== undefined
        ? item.quantity
        : (item.stockInHand !== undefined ? item.stockInHand : 0)
    );

    // 3. Selling Price: From Item Master
    const sellingPrice = Number(
      item.sellingPrice !== undefined && Number(item.sellingPrice) >= 0
        ? item.sellingPrice
        : (item.finalSellingPrice !== undefined ? item.finalSellingPrice : 0)
    );

    // 4. Discount: Customer discount configured in Item Master / Customer Details
    let initDiscPct = '';
    if (invoiceHeader.customerCode) {
      const cust = customersList.find((c) => (c.code || c.customerCode) === invoiceHeader.customerCode);
      if (cust && cust.discount && Number(cust.discount) > 0) {
        initDiscPct = String(cust.discount);
      }
    }
    if (!initDiscPct && item.discountPercentage && Number(item.discountPercentage) > 0) {
      initDiscPct = String(item.discountPercentage);
    }

    const isRound = Boolean(item.is_round_off || item.roundOff || item.roundOffOption === 'Round Up' || item.roundOffOption === 'Up');
    const roundOpt = item.roundOffOption || (isRound ? 'Round Up' : 'No Round Off');
    const roundStp = item.roundOffStep || 10;

    // 5. Quantity & Value: Default customer purchase quantity (editable, default 1)
    const validQty = requestedQty && !isNaN(parseFloat(requestedQty)) && parseFloat(requestedQty) > 0 ? String(requestedQty) : '1';
    const comp = computeLinePricing(
      sellingPrice,
      validQty,
      initDiscPct,
      '',
      'percentage',
      roundOpt,
      roundStp,
      isRound
    );

    // 6. Cost: Last GRN purchase cost from supplier
    const grnHistory = await fetchItemGrnHistory(item.code);
    const hasHistory = Boolean(grnHistory?.summary?.hasGrnHistory);
    const latestCost = grnHistory?.summary?.latestGrnCost;
    const costDisplay =
      hasHistory && latestCost !== null && latestCost !== undefined
        ? Number(latestCost).toFixed(2)
        : (item.lastGrnPrice ? Number(item.lastGrnPrice).toFixed(2) : (item.averageCost ? Number(item.averageCost).toFixed(2) : '0.00'));

    const lastGrnFormatted = grnHistory?.summary?.lastGrnFormatted || item.lastGrn || '-';
    const grnNum = grnHistory?.summary?.latestGrnNumber || item.lastGrn || '';
    const grnDate = grnHistory?.summary?.latestGrnDate
      ? new Date(grnHistory.summary.latestGrnDate).toISOString().split('T')[0]
      : (item.lastGrnDate ? String(item.lastGrnDate).split('T')[0] : '');

    // Populate draft item entry
    setItemEntry({
      code: item.code,
      description: item.description || '',
      color: item.color || '',
      secondDesc: item.secondDesc || '',
      location: actualLocation,
      storedLocation: actualLocation,
      totalStoredStock: storedStock,
      availableQty: storedStock, // actual database stock!
      quantity: validQty, // customer purchase quantity (editable)
      price: comp.price,
      rate: sellingPrice ? Number(sellingPrice).toFixed(2) : '0.00',
      itemCost: costDisplay,
      lastGrn: grnNum,
      lastGrnDate: grnDate,
      lastGrnFormatted: lastGrnFormatted,
      is_round_off: comp.is_round_off,
      roundOff: comp.is_round_off,
      roundOffOption: roundOpt,
      roundOffStep: roundStp,
      discountPercentage: comp.discountPercentage,
      discountAmount: comp.discountAmount,
      finalPrice: comp.finalPrice,
      masterPack: item.masterPack || '1',
      rateType: 'Retail',
      mpCost: item.averageCost || 0,
      value: comp.finalPrice,
      balance: storedStock,
      total: comp.finalPrice,
      note: '',
    });

    // Make sure locationsList has this item's location
    if (actualLocation) {
      setLocationsList((prev) => {
        if (!prev.includes(actualLocation)) {
          return [...prev, actualLocation];
        }
        return prev;
      });
    }

    // Stock display rules: Warn if out of stock
    if (storedStock <= 0) {
      showNotification(`Warning: Item '${item.code}' has NO available stock (Available: 0) in ${actualLocation}`, 'error');
    }

    fetchAlternativeProducts(item.code);
    setLookupModal({ isOpen: false, type: null, title: '', search: '' });
    setTimeout(() => {
      quantityInputRef.current?.focus();
      quantityInputRef.current?.select();
    }, 60);
  };

  // Change location for selected item & refresh available stock
  const handleItemLocationChange = (newLocation) => {
    setItemEntry((prev) => {
      if (!prev.code) {
        return { ...prev, location: newLocation };
      }

      const storedLoc = prev.storedLocation || 'Main Store';
      const storedQty = prev.totalStoredStock !== undefined ? Number(prev.totalStoredStock) : Number(prev.availableQty || 0);

      if (newLocation.toLowerCase() === storedLoc.toLowerCase()) {
        showNotification(`Location switched to '${newLocation}'. Available stock: ${storedQty}`, 'info');
        return {
          ...prev,
          location: newLocation,
          availableQty: storedQty,
          balance: storedQty,
        };
      } else {
        showNotification(
          `Warning: Item '${prev.code}' is not stored in '${newLocation}' (Available: 0). Stored in: '${storedLoc}' (${storedQty})`,
          'error'
        );
        return {
          ...prev,
          location: newLocation,
          availableQty: 0,
          balance: 0,
        };
      }
    });
  };

  // Handle Job Type Change (Material, Labour / Delivery, Group, J.G.)
  const handleJobTypeChange = (newJobType) => {
    const prevJobType = invoiceHeader.jobType;
    setInvoiceHeader((prev) => ({ ...prev, jobType: newJobType }));

    if (newJobType === 'Labour') {
      // Switching to Labour: pre-populate delivery charge defaults
      setAlternativeProducts([]);
      setSelectedItemPreview(null);
      setItemEntry((prev) => {
        const isAlreadyLabour = prev.code === 'DELIVERY' || prev.description === 'Delivery Charge';
        const currentQty = prev.quantity && parseFloat(prev.quantity) > 0 ? prev.quantity : '1';
        const currentRate = isAlreadyLabour && prev.rate ? prev.rate : (prev.rate && prev.rate !== '0' && prev.rate !== '0.00' ? prev.rate : '');
        const currentPrice = currentRate || '';
        const comp = computeLinePricing(
          currentPrice || '0',
          currentQty,
          prev.discountPercentage || '',
          prev.discountAmount || '',
          'percentage',
          prev.roundOffOption,
          prev.roundOffStep
        );

        return {
          ...prev,
          code: prev.code && prev.code !== '' && prev.code !== 'DELIVERY' && prevJobType === 'Labour' ? prev.code : 'DELIVERY',
          description: prev.description && prev.description.trim() !== '' && prevJobType === 'Labour' ? prev.description : 'Delivery Charge',
          secondDesc: '',
          location: '-',
          storedLocation: '-',
          totalStoredStock: '-',
          rackBin: '',
          availableQty: '-',
          quantity: currentQty,
          rate: currentRate,
          price: currentPrice,
          standardRate: '',
          discountPercentage: comp.discountPercentage,
          discountAmount: comp.discountAmount,
          finalPrice: comp.finalPrice,
          itemCost: '-',
          lastGrn: '-',
          lastGrnDate: '-',
          lastGrnFormatted: '-',
          masterPack: '1',
          rateType: 'Retail',
          mpCost: '',
          roundOffOption: 'No Round Off',
          roundOffStep: 10,
          value: comp.finalPrice,
          due: '',
          balance: '-',
          disc: '',
          total: comp.finalPrice,
          note: prev.note || '',
        };
      });
      showNotification('Switched to Labour mode: Enter delivery charge details', 'info');
    } else if (newJobType === 'Material' && prevJobType === 'Labour') {
      // Switching back to Material from Labour: clear delivery entry ready for stock items
      if (itemEntry.code === 'DELIVERY' || itemEntry.description === 'Delivery Charge') {
        setItemEntry({
          code: '',
          description: '',
          secondDesc: '',
          location: 'Main Store',
          storedLocation: 'Main Store',
          totalStoredStock: '',
          rackBin: '',
          availableQty: '',
          quantity: '1',
          rate: '0',
          standardRate: '',
          discountPercentage: '',
          discountAmount: '',
          finalPrice: '',
          itemCost: '',
          lastGrn: '',
          lastGrnDate: '',
          lastGrnFormatted: '',
          price: '',
          masterPack: '1',
          rateType: 'Retail',
          mpCost: '',
          roundOffOption: 'No Round Off',
          roundOffStep: 10,
          value: '0.00',
          due: '',
          balance: '',
          disc: '',
          total: '0.00',
          note: '',
        });
      }
      showNotification('Switched to Material mode: Select items from Item Master', 'info');
    }
  };

  // Select Item from Lookup Modal
  const handleSelectItemFromLookup = async (item) => {
    if (!item) return;
    setSelectedItemPreview(item);
    await loadItemIntoEntry(item, itemEntry.quantity || '1');
  };

  // Handle Keyboard navigation on Item Code input
  const handleCodeKeyDown = async (e) => {
    if (invoiceHeader.jobType === 'Labour') {
      if (e.key === 'Enter') {
        e.preventDefault();
        const price = parseFloat(itemEntry.price !== '' ? itemEntry.price : (itemEntry.rate || 0));
        if (price > 0) {
          handleAddOrUpdateItem();
        }
      }
      return;
    }

    if (e.key === 'F2' || e.key === 'F4') {
      e.preventDefault();
      e.stopPropagation();
      setLookupModal({
        isOpen: true,
        type: 'item',
        title: 'Select Item from Item Master',
        search: itemEntry.code || '',
      });
      setLookupPage(1);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      const rawQuery = String(itemEntry.code || '').trim();
      if (!rawQuery) {
        return;
      }

      const queryLower = rawQuery.toLowerCase();

      // 1. Search locally in itemsList for an EXACT match on code, itemCode, barcode, or barCode
      // Case-insensitive exact match that preserves leading zeros (e.g. '0005' === '0005')
      const match = itemsList.find((i) => {
        const c = String(i.code !== undefined && i.code !== null ? i.code : (i.itemCode || '')).trim().toLowerCase();
        const b = String(i.barcode !== undefined && i.barcode !== null ? i.barcode : (i.barCode || '')).trim().toLowerCase();
        return c === queryLower || (b && b === queryLower);
      });

      if (match) {
        await loadItemIntoEntry(match, itemEntry.quantity || '1');
        return;
      }

      // 2. Query backend directly in case item wasn't preloaded (exact code or barcode)
      try {
        const res = await api.get(`/items/${encodeURIComponent(rawQuery)}?silent=true`);
        if (res.data?.success && res.data.data) {
          await loadItemIntoEntry(res.data.data, itemEntry.quantity || '1');
          return;
        }
      } catch (err) {
        // Backend search failed
      }

      // 3. Exact item not found: Display exact user-specified message
      // DO NOT automatically select a different item with a similar code!
      showNotification('Item Code Not Found.', 'error');
    }
  };

  // Handle Item Entry Changes
  const handleItemEntryChange = (e) => {
    const { name, value } = e.target;
    let updated = { ...itemEntry, [name]: value };
    const isLabour = invoiceHeader.jobType === 'Labour';

    // Item Code field typing
    if (name === 'code') {
      if (isLabour) {
        setItemEntry(updated);
        return;
      }

      // If user clears the code field, clear loaded item details so they can enter another code
      if (!value || !value.trim()) {
        setItemEntry({
          ...itemEntry,
          code: '',
          description: '',
          color: '',
          secondDesc: '',
          price: 0,
          rate: '0.00',
          availableQty: 0,
          totalStoredStock: 0,
          itemCost: '0.00',
          lastGrn: '',
          lastGrnDate: '',
          lastGrnFormatted: '',
          quantity: '1',
          discountPercentage: '',
          discountAmount: 0,
          finalPrice: 0,
          value: 0,
          total: 0,
          note: '',
        });
        setAlternativeProducts([]);
        setSelectedItemPreview(null);
        return;
      }

      // While typing, update the code text without auto-selecting similar items or showing dropdown
      setItemEntry(updated);
      return;
    }

    // Quantity change: validate customer purchase quantity against available stock and recalculate Value
    if (name === 'quantity') {
      let qtyVal = value;
      const numQty = parseFloat(qtyVal);
      if (!isLabour) {
        const avail = parseFloat(itemEntry.availableQty !== undefined && itemEntry.availableQty !== '' ? itemEntry.availableQty : 0);

        if (!isNaN(numQty) && !isNaN(avail) && avail > 0 && numQty > avail) {
          showNotification(`Warning: Requested purchase quantity (${numQty}) exceeds available stock (${avail})!`, 'error');
        } else if (!isNaN(numQty) && numQty <= 0) {
          showNotification('Purchase quantity must be greater than 0', 'error');
        }
      }

      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const roundOpt = itemEntry.roundOffOption || (isRound ? 'Round Up' : 'No Round Off');
      const roundStp = itemEntry.roundOffStep || 10;
      const baseRate = itemEntry.rate || itemEntry.price || '0';

      const comp = computeLinePricing(
        baseRate,
        qtyVal,
        itemEntry.discountPercentage,
        itemEntry.discountAmount,
        'percentage',
        roundOpt,
        roundStp,
        isRound
      );
      updated.quantity = qtyVal;
      updated.price = comp.price;
      updated.discountPercentage = comp.discountPercentage;
      updated.discountAmount = comp.discountAmount;
      updated.finalPrice = comp.finalPrice;
      updated.value = comp.finalPrice;
      updated.total = comp.finalPrice;
      updated.is_round_off = comp.is_round_off;
    } else if (name === 'rate') {
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const roundOpt = itemEntry.roundOffOption || (isRound ? 'Round Up' : 'No Round Off');
      const roundStp = itemEntry.roundOffStep || 10;

      const comp = computeLinePricing(
        value,
        itemEntry.quantity || '1',
        itemEntry.discountPercentage,
        itemEntry.discountAmount,
        'percentage',
        roundOpt,
        roundStp,
        isRound
      );
      updated.rate = value;
      updated.price = comp.price;
      updated.discountPercentage = comp.discountPercentage;
      updated.discountAmount = comp.discountAmount;
      updated.finalPrice = comp.finalPrice;
      updated.value = comp.finalPrice;
      updated.total = comp.finalPrice;
      updated.is_round_off = comp.is_round_off;
    } else if (name === 'price') {
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const newSellingPrice = parseFloat(value) || 0;
      const currentRate = parseFloat(itemEntry.rate) || newSellingPrice;
      const currentQty = Math.max(0, parseFloat(itemEntry.quantity) || 1);
      const lineVal = Math.round(newSellingPrice * currentQty * 100) / 100;
      const gross = Math.round(currentRate * currentQty * 100) / 100;
      const discAmt = Math.max(0, gross - lineVal);
      const discPct = gross > 0 ? (discAmt / gross) * 100 : 0;

      updated.price = value;
      if (!itemEntry.rate || parseFloat(itemEntry.rate) === 0) {
        updated.rate = value;
      }
      updated.discountPercentage = discPct > 0 ? discPct.toFixed(2) : '';
      updated.discountAmount = discAmt > 0 ? discAmt.toFixed(2) : '';
      updated.finalPrice = lineVal.toFixed(2);
      updated.value = lineVal.toFixed(2);
      updated.total = lineVal.toFixed(2);
      updated.is_round_off = isRound;
    } else if (name === 'discountPercentage') {
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const roundOpt = itemEntry.roundOffOption || (isRound ? 'Round Up' : 'No Round Off');
      const roundStp = itemEntry.roundOffStep || 10;
      const baseRate = itemEntry.rate || itemEntry.price || '0';

      const comp = computeLinePricing(
        baseRate,
        itemEntry.quantity || '1',
        value,
        '',
        'percentage',
        roundOpt,
        roundStp,
        isRound
      );
      updated.discountPercentage = value;
      updated.discountAmount = comp.discountAmount;
      updated.price = comp.price;
      updated.finalPrice = comp.finalPrice;
      updated.value = comp.finalPrice;
      updated.total = comp.finalPrice;
      updated.is_round_off = comp.is_round_off;
    } else if (name === 'discountAmount') {
      const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
      const roundOpt = itemEntry.roundOffOption || (isRound ? 'Round Up' : 'No Round Off');
      const roundStp = itemEntry.roundOffStep || 10;
      const baseRate = itemEntry.rate || itemEntry.price || '0';

      const comp = computeLinePricing(
        baseRate,
        itemEntry.quantity || '1',
        itemEntry.discountPercentage,
        value,
        'amount',
        roundOpt,
        roundStp,
        isRound
      );
      updated.discountPercentage = comp.discountPercentage;
      updated.discountAmount = value;
      updated.price = comp.price;
      updated.finalPrice = comp.finalPrice;
      updated.value = comp.finalPrice;
      updated.total = comp.finalPrice;
      updated.is_round_off = comp.is_round_off;
    }

    setItemEntry(updated);
  };

  // Select an Alternative Product to load into item entry or replace selected line
  const handleSelectAlternativeProduct = async (alt) => {
    if (!alt || !alt.code) return;
    setAltModalOpen(false);

    if (altModalTargetIndex >= 0 && lineItems[altModalTargetIndex]) {
      try {
        setLoading(true);
        // Fetch actual Item Master record to get real stock, price, and location
        const res = await api.get(`/items/${encodeURIComponent(alt.code)}?silent=true`);
        const fullItem = res.data?.data || alt;
        const currentLine = lineItems[altModalTargetIndex];
        const qty = currentLine.quantity || 1;
        const price = Number(fullItem.sellingPrice || alt.sellingPrice || alt.price || 0);
        const discPct = Number(currentLine.discountPercentage || 0);
        const discAmt = Number(currentLine.discountAmount || 0);
        const comp = computeLinePricing(price, qty, discPct, discAmt, 'percentage', fullItem.roundOffOption, fullItem.roundOffStep);
        const finalPrice = parseFloat(comp.finalPrice) || (price * qty);

        const updatedLine = {
          ...currentLine,
          code: fullItem.code,
          description: fullItem.description,
          color: fullItem.color || '',
          location: fullItem.location || 'Main Store',
          availableQty: fullItem.quantity !== undefined ? fullItem.quantity : (fullItem.stockInHand !== undefined ? fullItem.stockInHand : (alt.stock || 0)),
          sellingPrice: price,
          price: price,
          rate: String(price),
          discountPercentage: discPct,
          discountAmount: parseFloat(comp.discountAmount) || 0,
          discount: discPct > 0 ? `${discPct}%` : (discAmt > 0 ? discAmt.toFixed(2) : '0%'),
          value: finalPrice,
          finalPrice: finalPrice,
          itemCost: fullItem.costPrice || fullItem.averageCost || '-',
          lastGrn: fullItem.lastGrn || '',
          lastGrnDate: fullItem.lastGrnDate || '',
        };

        const updatedLines = [...lineItems];
        updatedLines[altModalTargetIndex] = updatedLine;
        setLineItems(updatedLines);
        setSelectedLineIndex(-1);
        setAltModalTargetIndex(-1);
        showNotification(`Replaced line item with alternative '${fullItem.code} - ${fullItem.description}'`, 'success');
      } catch (err) {
        console.error('Error applying alternative item:', err);
        showNotification('Failed to load alternative item details', 'error');
      } finally {
        setLoading(false);
      }
    } else {
      await loadItemIntoEntry(alt.code, itemEntry.quantity || '1');
      showNotification(`Selected alternative product '${alt.code} - ${alt.description || ''}'`, 'success');
      setTimeout(() => {
        quantityInputRef.current?.focus();
        quantityInputRef.current?.select();
      }, 60);
    }
  };

  // Keyboard shortcut F6 to open Alternative Items for currently selected item
  const handleOpenAlternativeItemsF6 = async () => {
    let targetCode = '';
    let targetIndex = -1;

    if (selectedLineIndex >= 0 && lineItems[selectedLineIndex]) {
      targetCode = (lineItems[selectedLineIndex].code || '').trim();
      targetIndex = selectedLineIndex;
    } else if (itemEntry.code && itemEntry.code.trim()) {
      targetCode = itemEntry.code.trim();
    }

    if (!targetCode) {
      showNotification('Please select an item first.', 'info');
      return;
    }

    setAltModalTargetCode(targetCode);
    setAltModalTargetIndex(targetIndex);
    setAltSearchQuery('');
    setAltHighlightedIndex(0);
    setLoadingAlternatives(true);

    try {
      const res = await api.get(`/alternative-products/${encodeURIComponent(targetCode)}`);
      const alts = res.data?.data?.alternativeItems || [];
      setAlternativeProducts(alts);
      setAltModalOpen(true);
      if (alts.length === 0) {
        showNotification('No alternative items available.', 'info');
      }
    } catch (err) {
      console.error('Error fetching alternative products:', err);
      setAlternativeProducts([]);
      setAltModalOpen(true);
      showNotification('No alternative items available.', 'info');
    } finally {
      setLoadingAlternatives(false);
    }
  };

  // Register F6 shortcut exclusively for Sales Invoice
  useKeyboardShortcut('F6', handleOpenAlternativeItemsF6, { enabled: true, allowInInputs: true });

  // Modal Keyboard Navigation (Escape to close, Up/Down to navigate, Enter to select)
  useEffect(() => {
    if (!altModalOpen) return;

    const handleAltModalKeys = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setAltModalOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAltHighlightedIndex((prev) => (prev < filteredAltProducts.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAltHighlightedIndex((prev) => (prev > 0 ? prev - 1 : 0));
      } else if (e.key === 'Enter') {
        if (filteredAltProducts.length > 0 && altHighlightedIndex >= 0 && altHighlightedIndex < filteredAltProducts.length) {
          e.preventDefault();
          handleSelectAlternativeProduct(filteredAltProducts[altHighlightedIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleAltModalKeys);
    return () => window.removeEventListener('keydown', handleAltModalKeys);
  }, [altModalOpen, filteredAltProducts, altHighlightedIndex]);

  // Add or Update Line Item in Table (Add Item Button or Enter key)
  const handleAddOrUpdateItem = () => {
    if (isAddingRef.current) return;
    isAddingRef.current = true;
    setTimeout(() => {
      isAddingRef.current = false;
    }, 350);

    const isLabour = invoiceHeader.jobType === 'Labour';

    // 1. Validate Item Code / Description
    if (isLabour) {
      if (!itemEntry.description || itemEntry.description.trim() === '') {
        showNotification('Please enter a description for the delivery charge', 'error');
        return;
      }
    } else {
      if (!itemEntry.code || itemEntry.code.trim() === '') {
        showNotification('Please enter or select an Item Code first', 'error');
        itemCodeInputRef.current?.focus();
        return;
      }
      if (!itemEntry.description || itemEntry.description.trim() === '') {
        const raw = String(itemEntry.code).trim();
        const rawLower = raw.toLowerCase();
        const match = itemsList.find((i) => {
          const c = String(i.code !== undefined && i.code !== null ? i.code : (i.itemCode || '')).trim().toLowerCase();
          const b = String(i.barcode !== undefined && i.barcode !== null ? i.barcode : (i.barCode || '')).trim().toLowerCase();
          return c === rawLower || (b && b === rawLower);
        });
        if (!match) {
          showNotification('Item Code Not Found.', 'error');
          itemCodeInputRef.current?.focus();
          return;
        }
        loadItemIntoEntry(match, itemEntry.quantity || '1');
        return;
      }
    }

    // 2. Validate quantity and selling price / delivery charge
    const saleQty = parseFloat(itemEntry.quantity);
    if (isNaN(saleQty) || saleQty <= 0) {
      showNotification('Please enter a valid purchase quantity greater than 0', 'error');
      return;
    }

    const price = parseFloat(itemEntry.price !== '' ? itemEntry.price : (itemEntry.rate || 0));
    if (isNaN(price) || price < 0) {
      showNotification(isLabour ? 'Please enter a valid delivery charge amount' : 'Please enter a valid selling price', 'error');
      return;
    }

    // 3. Stock validation (Physical Material items only!)
    let avail = 0;
    if (!isLabour) {
      avail = parseFloat(itemEntry.availableQty !== undefined && itemEntry.availableQty !== '' ? itemEntry.availableQty : 0);
      if (isNaN(avail) || avail <= 0) {
        if (alternativeProducts && alternativeProducts.length > 0) {
          showNotification(
            `Item '${itemEntry.code}' has 0 stock! ${alternativeProducts.length} Alternative Product(s) are available. Opening alternative list...`,
            'info'
          );
          setAltModalOpen(true);
        } else {
          showNotification(
            `Cannot add item '${itemEntry.code}' — No stock available in location '${itemEntry.location || 'Main Store'}' (Available: 0)`,
            'error'
          );
        }
        return;
      }

      if (saleQty > avail) {
        if (alternativeProducts && alternativeProducts.length > 0) {
          showNotification(
            `Requested quantity (${saleQty}) exceeds available stock (${avail}) for '${itemEntry.code}'! ${alternativeProducts.length} Alternative Product(s) are available.`,
            'info'
          );
          setAltModalOpen(true);
        } else {
          showNotification(
            `Cannot add item '${itemEntry.code}' — Requested purchase quantity (${saleQty}) exceeds available stock (${avail})`,
            'error'
          );
        }
        return;
      }
    }

    const baseRate = parseFloat(itemEntry.rate !== '' && itemEntry.rate !== undefined ? itemEntry.rate : (itemEntry.price || 0)) || 0;
    const discPct = parseFloat(itemEntry.discountPercentage) || 0;
    const discAmt = parseFloat(itemEntry.discountAmount) || 0;
    const isRound = Boolean(itemEntry.is_round_off || itemEntry.roundOff || itemEntry.roundOffOption === 'Round Up' || itemEntry.roundOffOption === 'Up');
    const comp = computeLinePricing(
      baseRate,
      saleQty,
      discPct,
      discAmt,
      'percentage',
      itemEntry.roundOffOption,
      itemEntry.roundOffStep,
      isRound
    );
    const finalPrice = parseFloat(comp.finalPrice) || Math.max(0, (baseRate * saleQty) - discAmt);
    const unitPrice = parseFloat(comp.price) || (saleQty > 0 ? finalPrice / saleQty : baseRate);

    const newLineItem = {
      code: isLabour
        ? (itemEntry.code ? itemEntry.code.trim().toUpperCase() : 'DELIVERY')
        : itemEntry.code.trim().toUpperCase(),
      description: isLabour
        ? (itemEntry.description?.trim() || 'Delivery Charge')
        : (itemEntry.description || ''),
      color: isLabour ? '' : (itemEntry.color || '').trim(),
      jobType: isLabour ? 'Labour' : 'Material',
      type: isLabour ? 'Labour' : 'Material',
      isService: isLabour,
      location: isLabour ? '-' : (itemEntry.location || 'Main Store'),
      rackBin: itemEntry.rackBin || '',
      is_round_off: comp.is_round_off,
      roundOff: comp.is_round_off,
      roundOffOption: itemEntry.roundOffOption || (comp.is_round_off ? 'Round Up' : 'No Round Off'),
      availableQty: isLabour ? '-' : avail,
      quantity: saleQty,
      sellingPrice: unitPrice,
      price: unitPrice,
      rate: baseRate.toFixed(2),
      discountPercentage: discPct,
      discountAmount: parseFloat(comp.discountAmount) || 0,
      discount: discPct > 0 ? `${discPct}%` : (discAmt > 0 ? discAmt.toFixed(2) : '0%'),
      value: finalPrice,
      finalPrice: finalPrice,
      itemCost: isLabour ? '-' : (itemEntry.itemCost || '-'),
      lastGrn: isLabour ? '-' : (itemEntry.lastGrn || ''),
      lastGrnDate: isLabour ? '-' : (itemEntry.lastGrnDate || ''),
      note: itemEntry.note || '',
    };

    if (selectedLineIndex >= 0) {
      // Editing an existing line item in the table
      const updated = [...lineItems];
      updated[selectedLineIndex] = newLineItem;
      setLineItems(updated);
      setSelectedLineIndex(-1);
      showNotification(`Updated ${isLabour ? 'delivery charge' : `item ${newLineItem.code}`} in invoice`, 'success');
    } else if (isLabour) {
      // Labour delivery charge: always add as a separate line (supports multiple delivery/labour charges)
      setLineItems([...lineItems, newLineItem]);
      showNotification(`Added ${newLineItem.description} (Rs. ${finalPrice.toFixed(2)}) to invoice`, 'success');
    } else {
      // Material items: merge with existing line if same code & location
      const existingIdx = lineItems.findIndex(
        (li) => !li.isService && li.code?.toUpperCase() === newLineItem.code && (li.location || 'Main Store') === newLineItem.location && (li.color || '') === (newLineItem.color || '')
      );

      if (existingIdx >= 0) {
        const existingLine = lineItems[existingIdx];
        const combinedQty = (parseFloat(existingLine.quantity) || 0) + saleQty;
        if (combinedQty > avail) {
          showNotification(
            `Cannot add ${saleQty} more of '${newLineItem.code}'. Already in invoice: ${existingLine.quantity}. Total (${combinedQty}) would exceed available stock (${avail}).`,
            'error'
          );
          return;
        }

        const baseRate = parseFloat(existingLine.rate !== '' && existingLine.rate !== undefined ? existingLine.rate : (existingLine.sellingPrice || existingLine.price || 0)) || 0;
        const combinedComp = computeLinePricing(
          baseRate,
          combinedQty,
          discPct,
          discAmt,
          'percentage',
          itemEntry.roundOffOption,
          itemEntry.roundOffStep,
          isRound
        );
        const combinedFinalPrice = parseFloat(combinedComp.finalPrice) || (baseRate * combinedQty);
        const combinedUnitPrice = parseFloat(combinedComp.price) || (combinedFinalPrice / combinedQty);

        const updated = [...lineItems];
        updated[existingIdx] = {
          ...existingLine,
          quantity: combinedQty,
          sellingPrice: combinedUnitPrice,
          price: combinedUnitPrice,
          rate: baseRate.toFixed(2),
          discountPercentage: discPct,
          discountAmount: parseFloat(combinedComp.discountAmount) || 0,
          discount: discPct > 0 ? `${discPct}%` : (discAmt > 0 ? discAmt.toFixed(2) : '0%'),
          value: combinedFinalPrice,
          finalPrice: combinedFinalPrice,
        };
        setLineItems(updated);
        showNotification(`Updated item ${newLineItem.code} quantity to ${combinedQty} in invoice`, 'success');
      } else {
        setLineItems([...lineItems, newLineItem]);
        showNotification(`Added item ${newLineItem.code} to invoice`, 'success');
      }
    }

    // Reset item entry fields
    if (isLabour) {
      setItemEntry({
        code: 'DELIVERY',
        description: 'Delivery Charge',
        color: '',
        secondDesc: '',
        location: '-',
        storedLocation: '-',
        totalStoredStock: '-',
        rackBin: '',
        availableQty: '-',
        quantity: '1',
        rate: '',
        standardRate: '',
        discountPercentage: '',
        discountAmount: '',
        finalPrice: '0.00',
        itemCost: '-',
        lastGrn: '-',
        lastGrnDate: '-',
        lastGrnFormatted: '-',
        price: '',
        masterPack: '1',
        rateType: 'Retail',
        mpCost: '',
        roundOffOption: 'No Round Off',
        roundOffStep: 10,
        value: '0.00',
        due: '',
        balance: '-',
        disc: '',
        total: '0.00',
        note: '',
      });
    } else {
      setItemEntry({
        code: '',
        description: '',
        color: '',
        secondDesc: '',
        location: 'Main Store',
        storedLocation: 'Main Store',
        totalStoredStock: '',
        rackBin: '',
        availableQty: '',
        quantity: '1',
        rate: '0',
        standardRate: '',
        discountPercentage: '',
        discountAmount: '',
        finalPrice: '',
        itemCost: '',
        lastGrn: '',
        lastGrnDate: '',
        lastGrnFormatted: '',
        price: '',
        masterPack: '1',
        rateType: 'Retail',
        mpCost: '',
        roundOffOption: 'No Round Off',
        roundOffStep: 10,
        value: '0.00',
        due: '',
        balance: '',
        disc: '',
        total: '0.00',
        note: '',
      });
    }
    setSelectedItemPreview(null);
    setAlternativeProducts([]);
    itemCodeInputRef.current?.focus();
  };

  // Click row in table to load back into item entry
  const handleRowClick = (index) => {
    setSelectedLineIndex(index);
    const item = lineItems[index];
    if (item) {
      const isLabour = item.jobType === 'Labour' || item.isService;
      if (isLabour) {
        setInvoiceHeader((prev) => ({ ...prev, jobType: 'Labour' }));
        setSelectedItemPreview(null);
        setAlternativeProducts([]);
        setItemEntry({
          code: item.code || 'DELIVERY',
          description: item.description || 'Delivery Charge',
          color: '',
          secondDesc: '',
          location: '-',
          storedLocation: '-',
          totalStoredStock: '-',
          rackBin: '',
          availableQty: '-',
          quantity: String(item.quantity || 1),
          rate: item.rate !== undefined && item.rate !== null && item.rate !== '' ? String(item.rate) : String(item.price || 0),
          price: item.price !== undefined ? item.price : (item.sellingPrice || 0),
          standardRate: '',
          discountPercentage: item.discountPercentage !== undefined && item.discountPercentage !== '' ? String(item.discountPercentage) : '',
          discountAmount: item.discountAmount !== undefined && item.discountAmount !== '' ? String(item.discountAmount) : '',
          finalPrice: Number(item.finalPrice !== undefined ? item.finalPrice : item.value).toFixed(2),
          itemCost: '-',
          lastGrn: '-',
          lastGrnDate: '-',
          lastGrnFormatted: '-',
          masterPack: '1',
          rateType: 'Retail',
          mpCost: '',
          roundOffOption: 'No Round Off',
          roundOffStep: 10,
          value: Number(item.value !== undefined ? item.value : item.finalPrice).toFixed(2),
          due: '',
          balance: '-',
          disc: '',
          total: Number(item.value !== undefined ? item.value : item.finalPrice).toFixed(2),
          note: item.note || '',
        });
      } else {
        setInvoiceHeader((prev) => ({ ...prev, jobType: 'Material' }));
        const matched = itemsList.find((i) => i.code?.toLowerCase() === item.code?.toLowerCase());
        setSelectedItemPreview(matched || item);
        setItemEntry({
          code: item.code,
          description: item.description,
          color: item.color || matched?.color || '',
          secondDesc: '',
          location: item.location || 'Main Store',
          storedLocation: item.location || 'Main Store',
          totalStoredStock: item.availableQty !== undefined ? item.availableQty : '',
          rackBin: '',
          availableQty: item.availableQty !== undefined ? item.availableQty : '',
          quantity: String(item.quantity),
          rate: item.rate || '0',
          standardRate: '',
          discountPercentage: item.discountPercentage !== undefined && item.discountPercentage !== '' ? String(item.discountPercentage) : '',
          discountAmount: item.discountAmount !== undefined && item.discountAmount !== '' ? String(item.discountAmount) : '',
          finalPrice: Number(item.finalPrice !== undefined ? item.finalPrice : item.value).toFixed(2),
          itemCost: item.itemCost || '-',
          lastGrn: item.lastGrn || '',
          lastGrnDate: item.lastGrnDate || '',
          lastGrnFormatted: item.lastGrn || '',
          price: item.sellingPrice !== undefined ? item.sellingPrice : (item.price || 0),
          masterPack: '1',
          rateType: item.rateType || 'Retail',
          mpCost: '',
          roundOffOption: 'No Round Off',
          roundOffStep: 10,
          value: Number(item.value !== undefined ? item.value : item.finalPrice).toFixed(2),
          due: '',
          balance: item.availableQty || '',
          disc: '',
          total: Number(item.value !== undefined ? item.value : item.finalPrice).toFixed(2),
          note: item.note || '',
        });
        fetchAlternativeProducts(item.code);
      }
    }
  };

  // Remove line item
  const handleRemoveLineItem = (index, e) => {
    if (e) e.stopPropagation();
    const updated = lineItems.filter((_, i) => i !== index);
    setLineItems(updated);
    if (selectedLineIndex === index) {
      setSelectedLineIndex(-1);
    }
  };

  // BUTTON: NEW INVOICE
  const handleNew = async (force = false) => {
    setIsReturnPrintMode(false);
    if (isReturnMode) {
      handleExitReturnMode();
    }
    if (!force && lineItems.length > 0 && !activeInvoiceId) {
      const confirmClear = await confirm({
        title: 'SOFAST POS - New Invoice',
        message: 'Current invoice contains unsaved items. Would you like to discard them and create a New invoice?',
        icon: 'question',
        defaultFocus: 'yes',
      });
      if (!confirmClear) return;
    }

    setActiveInvoiceId(null);
    setInvoiceSearchState({
      status: 'idle',
      matchedInvoiceNumber: '',
      matchedInvoiceData: null,
    });
    setLineItems([]);
    setSelectedLineIndex(-1);
    setSelectedItemPreview(null);
    setAlternativeProducts([]);
    setCustomerDue('0.00');
    setItemEntry({
      code: '',
      description: '',
      color: '',
      secondDesc: '',
      location: 'Main Store',
      storedLocation: 'Main Store',
      totalStoredStock: '',
      rackBin: '',
      availableQty: '',
      quantity: '1',
      rate: '0',
      standardRate: '',
      discountPercentage: '',
      discountAmount: '',
      finalPrice: '',
      itemCost: '',
      lastGrn: '',
      lastGrnDate: '',
      lastGrnFormatted: '',
      price: '',
      masterPack: '1',
      rateType: 'Retail',
      mpCost: '',
      roundOffOption: 'No Round Off',
      roundOffStep: 10,
      value: '0.00',
      due: '',
      balance: '',
      disc: '',
      total: '0.00',
      note: '',
    });
    setPayment({
      paymentMethod: 'Cash',
      customerPaidAmount: '',
      amountReceived: '',
      specialDiscount: '0.00',
      chequeNo: '',
      bank: '',
      dateRealized: '',
    });

    try {
      setLoading(true);
      const nextNumRes = await api.get('/invoices/next-number');
      const numData = nextNumRes?.data?.data || nextNumRes?.data;
      if (numData) {
        const invNum = numData.invoiceNumber || String(numData.no || 1).padStart(4, '0');
        setInvoiceHeader({
          no: numData.no || 1,
          invoiceNumber: invNum,
          date: new Date().toISOString().split('T')[0],
          customerCode: '',
          customerName: 'Walk In Customer',
          customerAddress: '',
          customerTelephone: '',
          jd: 'Invoice',
          isHold: false,
          jobType: 'Material',
          itemLookupMode: 'Item Code',
          isManualInvoice: false,
          remark: '',
          note: '',
        });
      }
    } catch (e) {
      setInvoiceHeader({
        no: 1,
        invoiceNumber: '0001',
        date: new Date().toISOString().split('T')[0],
        customerCode: '',
        customerName: 'Walk In Customer',
        customerAddress: '',
        customerTelephone: '',
        jd: 'Invoice',
        isHold: false,
        jobType: 'Material',
        itemLookupMode: 'Item Code',
        isManualInvoice: false,
        remark: '',
        note: '',
      });
    } finally {
      setLoading(false);
    }

    showNotification('Prepared New Invoice', 'info');
  };

  // BUTTON: MANUAL INVOICE - Open dedicated Manual Invoice form modal over Sales Invoice
  const handleManualInvoiceClick = () => {
    setManualInvoiceModalOpen(true);
  };


  // BUTTON: HOLD INVOICE
  const handleHoldInvoice = async () => {
    if (lineItems.length === 0) {
      showNotification('Add at least one item before putting invoice on Hold', 'error');
      return;
    }
    setInvoiceHeader((prev) => ({ ...prev, isHold: true }));
    await handleSaveInvoice(true);
  };

  // BUTTON: SAVE / COMPLETE INVOICE
  const handleSaveInvoice = async (forceHold = false, suppressPrintPrompt = false) => {
    if (isSavingRef.current) return null;
    isSavingRef.current = true;

    // 1. Validation
    if (lineItems.length === 0) {
      showNotification('Please add at least one item before saving the invoice', 'error');
      isSavingRef.current = false;
      return null;
    }

    for (const li of lineItems) {
      if (!li.quantity || Number(li.quantity) <= 0) {
        showNotification(`Invalid quantity for item '${li.code}'`, 'error');
        isSavingRef.current = false;
        return null;
      }
    }

    const isHoldVal = forceHold || invoiceHeader.isHold;

    const payload = {
      no: invoiceHeader.no,
      invoiceNumber: invoiceHeader.invoiceNumber,
      date: invoiceHeader.date,
      customerCode: invoiceHeader.customerCode,
      customerName: invoiceHeader.customerName || 'Walk In Customer',
      customerAddress: invoiceHeader.customerAddress || '',
      customerTelephone: invoiceHeader.customerTelephone || '',
      jobType: invoiceHeader.jobType || 'Material',
      jd: invoiceHeader.jd || 'Invoice',
      isHold: isHoldVal,
      status: isHoldVal ? 'hold' : 'completed',
      remark: (invoiceHeader.note || invoiceHeader.remark || '').trim(),
      note: (invoiceHeader.note || invoiceHeader.remark || '').trim(),
      lineItems: lineItems.map((li) => {
        const isLabour = li.jobType === 'Labour' || li.type === 'Labour' || Boolean(li.isService);
        return {
          code: (li.code || (isLabour ? 'DELIVERY' : '')).trim(),
          itemCode: (li.code || (isLabour ? 'DELIVERY' : '')).trim(),
          description: li.description || (isLabour ? 'Delivery Charge' : ''),
          color: isLabour ? '' : (li.color || '').trim(),
          jobType: isLabour ? 'Labour' : (li.jobType || 'Material'),
          type: isLabour ? 'Labour' : (li.type || 'Material'),
          isService: isLabour,
          location: isLabour ? '-' : (li.location || 'Main Store'),
          quantity: Number(li.quantity),
          qty: Number(li.quantity),
          masterPack: li.masterPack || '1',
          rateType: li.rateType || 'Retail',
          rate: Number(li.rate !== undefined && !isNaN(Number(li.rate)) ? li.rate : (li.sellingPrice !== undefined ? li.sellingPrice : li.price)),
          price: Number(li.sellingPrice !== undefined ? li.sellingPrice : li.price),
          unitPrice: Number(li.sellingPrice !== undefined ? li.sellingPrice : li.price),
          itemCost: isLabour ? 0 : Number(li.itemCost || 0),
          mpCost: isLabour ? 0 : Number(li.mpCost || 0),
          discountPercentage: Number(li.discountPercentage || 0),
          discountAmount: Number(li.discountAmount || 0),
          finalPrice: Number(li.finalPrice !== undefined ? li.finalPrice : li.value),
          availableQty: isLabour ? 0 : Number(li.availableQty !== undefined && !isNaN(Number(li.availableQty)) ? li.availableQty : 0),
          lastGrn: isLabour ? '' : (li.lastGrn || ''),
          lastGrnDate: isLabour ? '' : (li.lastGrnDate || ''),
          value: Number(li.value !== undefined ? li.value : li.finalPrice),
          total: Number(li.total || li.value || li.finalPrice),
          balance: isLabour ? 0 : Number(li.balance || 0),
        };
      }),
      subTotal: invoiceSubTotal,
      specialDiscount: specialDiscVal,
      amountToPay: totalAmount,
      paymentMethod: payment.paymentMethod || 'Cash',
      paidBy: payment.paymentMethod || 'Cash',
      customerPaidAmount: paidAmount,
      amountReceived: Math.min(paidAmount, totalAmount),
      paidAmount: Math.min(paidAmount, totalAmount),
      balance: balanceAmount >= 0 ? balanceAmount : 0,
      dueAmount: balanceAmount < 0 ? Math.abs(balanceAmount) : 0,
    };

    try {
      setLoading(true);
      let res;
      if (activeInvoiceId) {
        // Prevent duplicate creation: update existing invoice
        res = await api.put(`/invoices/${activeInvoiceId}`, payload);
      } else {
        res = await api.post('/invoices', payload);
      }

      if (res.data && res.data.success) {
        const savedData = res.data.data;
        const savedId = savedData?._id || activeInvoiceId;
        const savedInvNum = savedData?.invoiceNumber || invoiceHeader.invoiceNumber;

        // Preserve invoice on screen: set activeInvoiceId and keep lineItems
        setActiveInvoiceId(savedId);
        setInvoiceHeader((prev) => ({
          ...prev,
          invoiceNumber: savedInvNum,
          no: savedData?.no || prev.no,
          note: savedData?.note !== undefined ? savedData.note : (savedData?.remark !== undefined ? savedData.remark : prev.note),
          remark: savedData?.remark !== undefined ? savedData.remark : (savedData?.note !== undefined ? savedData.note : prev.remark),
        }));

        showNotification(
          `Invoice '${savedInvNum}' ${isHoldVal ? 'saved on HOLD' : 'saved successfully! Stock updated.'}`,
          'success'
        );

        // Prompt: "Do you wish to print this invoice?" (Standard Windows Yes/No dialog)
        if (!forceHold && !isHoldVal && !suppressPrintPrompt) {
          setTimeout(async () => {
            const shouldPrint = await confirm({
              title: 'SOFAST POS - Print Invoice',
              message: 'Do you wish to print this invoice?',
              icon: 'print',
              defaultFocus: 'yes',
            });
            if (shouldPrint) {
              handlePrint();
            }
          }, 150);
        }

        // Refresh invoices list and items in background
        Promise.all([
          api.get('/invoices?type=standard&limit=50').catch(() => null),
          api.get('/items?limit=all').catch(() => null),
        ]).then(([invsRes, itemsRes]) => {
          if (invsRes?.data?.data) {
            const standardOnly = invsRes.data.data.filter(
              (inv) => !inv.isManualInvoice && inv.invoiceType !== 'Manual' && !String(inv.invoiceNumber || '').toUpperCase().startsWith('MAN-')
            );
            setInvoicesList(standardOnly);
          }
          if (itemsRes?.data?.data) setItemsList(itemsRes.data.data);
        });

        return savedData || { _id: savedId, invoiceNumber: savedInvNum };
      }
      return null;
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save Invoice';
      const isConflict =
        err.response?.status === 409 ||
        err.response?.data?.conflict === true ||
        (msg && msg.toLowerCase().includes('already exists'));

      if (isConflict && !activeInvoiceId) {
        try {
          let nextNum = err.response?.data?.nextInvoiceNumber;
          let nextNo = err.response?.data?.nextNo;
          if (!nextNum) {
            const nextRes = await api.get('/invoices/next-number');
            nextNum = nextRes.data?.invoiceNumber;
            nextNo = nextRes.data?.no;
          }
          if (nextNum) {
            setInvoiceHeader((prev) => ({
              ...prev,
              invoiceNumber: nextNum,
              no: nextNo || prev.no,
            }));
            payload.invoiceNumber = nextNum;
            payload.no = nextNo || payload.no;
            showNotification(`Invoice number was already taken. Automatically updated to '${nextNum}'. Saving...`, 'info');
            const retryRes = await api.post('/invoices', payload);
            if (retryRes.data && retryRes.data.success) {
              const savedData = retryRes.data.data;
              const savedId = savedData?._id;
              const savedInvNum = savedData?.invoiceNumber || nextNum;
              setActiveInvoiceId(savedId);
              setInvoiceHeader((prev) => ({
                ...prev,
                invoiceNumber: savedInvNum,
                no: savedData?.no || prev.no,
                note: savedData?.note !== undefined ? savedData.note : (savedData?.remark !== undefined ? savedData.remark : prev.note),
                remark: savedData?.remark !== undefined ? savedData.remark : (savedData?.note !== undefined ? savedData.note : prev.remark),
              }));
              showNotification(
                `Invoice '${savedInvNum}' ${isHoldVal ? 'saved on HOLD' : 'saved successfully! Stock updated.'}`,
                'success'
              );
              return savedData || { _id: savedId, invoiceNumber: savedInvNum };
            }
          }
        } catch (retryErr) {
          console.warn('Auto-retry on invoice number conflict failed:', retryErr);
        }
      }
      showNotification(msg, 'error');
      return null;
    } finally {
      setLoading(false);
      setTimeout(() => {
        isSavingRef.current = false;
      }, 350);
    }
  };

  // BUTTON: CREATE INVOICE (Clicking this button goes to Settlement Invoice)
  const handleCreateInvoiceButtonClick = async () => {
    if (lineItems.length > 0) {
      const saved = await handleSaveInvoice(false, true);
      if (saved) {
        navigate('/settlement-invoice', {
          state: { invoiceNumber: saved.invoiceNumber || invoiceHeader.invoiceNumber }
        });
        return;
      }
    } else if (invoiceHeader.invoiceNumber) {
      navigate('/settlement-invoice', {
        state: { invoiceNumber: invoiceHeader.invoiceNumber }
      });
      return;
    }
    navigate('/settlement-invoice');
  };

  // COMBINED BUTTON: SAVE + BILL PRINT
  // Unifies Save and Bill Print into one single action:
  // 1. Validate the invoice
  // 2. Save invoice to MongoDB (if not already saved) & deduct stock exactly once
  // 3. Wait for backend confirmation
  // 4. Print invoice automatically
  // 5. After successful printing, automatically open a fresh new blank invoice with next number
  const handleSaveAndPrint = async () => {
    // In Return Mode, Save button confirms and processes the Return
    if (isReturnMode) {
      handleConfirmAndProcessReturn();
      return;
    }

    // 1. Validation
    if (lineItems.length === 0) {
      showNotification('Please add at least one item before saving the invoice', 'error');
      return;
    }

    for (const li of lineItems) {
      if (!li.quantity || Number(li.quantity) <= 0) {
        showNotification(`Invalid quantity for item '${li.code}'`, 'error');
        return;
      }
    }

    // 2. If invoice is already saved in database, proceed directly to print (never duplicate save or deduct stock twice)
    if (activeInvoiceId) {
      handlePrint();
      return;
    }

    // 3. If invoice has unsaved items, save it to MongoDB first (deducts stock once, records payment once)
    showNotification('Saving invoice and updating stock...', 'info');
    try {
      const saved = await handleSaveInvoice(false, true);
      if (saved) {
        showNotification(`Invoice #${saved.invoiceNumber || invoiceHeader.invoiceNumber} saved successfully. Printing bill...`, 'success');
        handlePrint();
      } else {
        // If save failed, do NOT print and do NOT clear current invoice data!
        showNotification('Failed to save invoice. Printing cancelled to protect data integrity.', 'error');
      }
    } catch (err) {
      console.error('Error during combined save & print:', err);
      showNotification('Failed to save invoice. Printing cancelled.', 'error');
    }
  };

  // Backwards-compatible aliases
  const handleSaveInvoiceWithPrintConfirmation = handleSaveAndPrint;
  const handleBillPrint = handleSaveAndPrint;

  // BUTTON: DELETE INVOICE
  const handleDeleteInvoice = async () => {
    // 1. If an active saved invoice is loaded
    if (activeInvoiceId) {
      const confirmDel = await confirm({
        title: 'SOFAST POS - Delete Invoice',
        message: `Are you sure you want to delete / cancel Invoice '${invoiceHeader.invoiceNumber}'?\n\nThis will restore deducted inventory stock and update customer outstanding balance.`,
        icon: 'warning',
        defaultFocus: 'no',
      });
      if (!confirmDel) return;

      try {
        setLoading(true);
        const res = await api.delete(`/invoices/${activeInvoiceId}`);
        if (res.data && res.data.success) {
          showNotification(
            res.data.message || `Invoice '${invoiceHeader.invoiceNumber}' cancelled and stock restored`,
            'success'
          );
          // Refresh background items to show restored stock
          api.get('/items?limit=all').then((r) => {
            if (r.data?.data) setItemsList(r.data.data);
          }).catch(() => null);
          await handleNew(true);
        }
      } catch (err) {
        const errMsg = err.response?.data?.message || 'Failed to delete invoice';
        showNotification(errMsg, 'error');
      } finally {
        setLoading(false);
      }
      return;
    }

    // 2. If a line item is selected in the bottom table
    if (selectedLineIndex >= 0 && selectedLineIndex < lineItems.length) {
      const itemToDelete = lineItems[selectedLineIndex];
      const confirmItem = await confirm({
        title: 'SOFAST POS - Remove Item',
        message: `Remove item '${itemToDelete?.code || 'selected'}' from invoice?`,
        icon: 'question',
        defaultFocus: 'yes',
      });
      if (confirmItem) {
        handleRemoveLineItem(selectedLineIndex);
        showNotification(`Removed item '${itemToDelete?.code || ''}' from invoice`, 'info');
      }
      return;
    }

    // 3. If there are unsaved line items in the table
    if (lineItems.length > 0) {
      const confirmLines = await confirm({
        title: 'SOFAST POS - Clear Line Items',
        message: 'Clear all unsaved line items from the invoice?',
        icon: 'warning',
        defaultFocus: 'no',
      });
      if (confirmLines) {
        setLineItems([]);
        showNotification('Cleared unsaved invoice lines', 'info');
      }
      return;
    }

    showNotification('No saved invoice or line item selected to delete', 'info');
  };

// Note: handleBillPrint is unified with handleSaveAndPrint

  // Print updated customer bill for an invoice that has returns or after return is processed
  const handlePrintUpdatedCustomerBill = () => {
    setIsReturnPrintMode(false);
    handlePrint();
  };

  // Print Invoice (Dual formats: 80mm Thermal Receipt or A4 Cash Invoice)
  const handlePrint = async (formatOverride = null) => {
    setIsReturnPrintMode(false);
    if (lineItems.length === 0) {
      showNotification('Please add items or select an invoice first before printing', 'error');
      return;
    }

    const activeFormat = formatOverride || printFormat;
    const isReprintExisting = Boolean(activeInvoiceId);

    // Safety guard: Ensure invoice is saved before printing if not yet saved
    if (!activeInvoiceId) {
      try {
        const saved = await handleSaveInvoice(false, true);
        if (!saved) {
          showNotification('Failed to save invoice. Printing cancelled.', 'error');
          return;
        }
      } catch (err) {
        console.error('Error auto-saving in handlePrint:', err);
        showNotification('Failed to save invoice. Printing cancelled.', 'error');
        return;
      }
    }

    setPreviewModalOpen(true);

    // Dynamic @page styling injection for exact printer paper handling
    const pageStyleId = 'sofast-dynamic-print-page-style';
    let styleTag = document.getElementById(pageStyleId);
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = pageStyleId;
      document.head.appendChild(styleTag);
    }

    if (activeFormat === 'a4') {
      document.body.classList.remove('print-80mm-mode');
      document.body.classList.add('print-a4-mode');
      styleTag.innerHTML = `@page { size: A4 portrait; margin: 8mm 10mm; }`;
    } else {
      document.body.classList.remove('print-a4-mode');
      document.body.classList.add('print-80mm-mode');
      styleTag.innerHTML = `@page { size: 80mm auto; margin: 0; }`;
    }

    let hasTransitioned = false;
    const transitionToNewBill = () => {
      if (hasTransitioned) return;
      hasTransitioned = true;
      window.removeEventListener('afterprint', transitionToNewBill);
      document.body.classList.remove('print-80mm-mode', 'print-a4-mode');
      if (styleTag && styleTag.parentNode) {
        styleTag.parentNode.removeChild(styleTag);
      }
      setPreviewModalOpen(false);
      // Automatically reset to a fresh new blank invoice for the next customer only if not reprinting an existing viewed bill
      if (!isReprintExisting) {
        handleNew(true);
        setTimeout(() => {
          itemCodeInputRef.current?.focus();
          itemCodeInputRef.current?.select();
        }, 150);
      }
    };

    window.addEventListener('afterprint', transitionToNewBill, { once: true });

    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          window.print();
        } catch (e) {
          console.error('window.print error:', e);
          showNotification('Printing failed. Invoice remains saved.', 'error');
          window.removeEventListener('afterprint', transitionToNewBill);
          document.body.classList.remove('print-80mm-mode', 'print-a4-mode');
          return;
        }
        // Fallback transition for environments where afterprint may not trigger or synchronous print returns
        setTimeout(() => {
          transitionToNewBill();
        }, 300);
      }, 120);
    });
  };

  // Keyboard Shortcuts (F1, F2, F3, F4, F5, F7, F11)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'F1') {
        e.preventDefault();
        paidAmountInputRef.current?.focus();
        paidAmountInputRef.current?.select();
      } else if (e.key === 'F2') {
        e.preventDefault();
        handleCreateInvoiceButtonClick();
      } else if (e.key === 'F3') {
        e.preventDefault();
        handlePrint();
      } else if (e.key === 'F4') {
        e.preventDefault();
        setLookupModal({
          isOpen: true,
          type: 'item',
          title: 'Select Item from Item Master',
          search: '',
        });
      } else if (e.key === 'F5') {
        e.preventDefault();
        itemCodeInputRef.current?.focus();
        itemCodeInputRef.current?.select();
      } else if (e.key === 'F7') {
        e.preventDefault();
        handleCalculateDiscount();
      } else if (e.key === 'F11') {
        e.preventDefault();
        setInvoiceHeader((prev) => ({
          ...prev,
          itemLookupMode: prev.itemLookupMode === 'Item Code' ? 'Bar Code' : 'Item Code',
        }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lineItems, invoiceHeader, activeInvoiceId, payment, discountModalOpen, discountInputPercentage]);

  // Filtered items for quick catalog table (right column)
  const filteredCatalogItems = useMemo(() => {
    const raw = String(itemEntry.code || '').trim().toLowerCase();
    if (!raw) return itemsList;
    const tokens = raw.split(/\s+/).filter(Boolean);
    return itemsList.filter((i) => {
      const codeStr = String(i.code || i.itemCode || '').toLowerCase();
      const descStr = String(i.description || i.name || i.itemName || '').toLowerCase();
      const catStr = String(i.category || '').toLowerCase();
      const subCatStr = String(i.subCategory || '').toLowerCase();
      const suppStr = String(i.suppCode || i.supplierCode || '').toLowerCase();
      const barStr = String(i.barcode || i.barCode || '').toLowerCase();
      const cleanCode = codeStr.replace(/[^a-z0-9]/gi, '');
      const combined = `${codeStr} ${cleanCode} ${descStr} ${catStr} ${subCatStr} ${suppStr} ${barStr}`;
      return tokens.every((token) => {
        const cleanToken = token.replace(/[^a-z0-9]/gi, '');
        return combined.includes(token) || (cleanToken && cleanCode.includes(cleanToken));
      });
    });
  }, [itemsList, itemEntry.code]);

  // Filtered customers / items for lookup modal
  const filteredCustomers = useMemo(() => {
    const q = lookupModal.search.toLowerCase().trim();
    if (!q) return customersList;
    return customersList.filter(
      (c) =>
        c.code?.toLowerCase().includes(q) ||
        c.customerCode?.toLowerCase().includes(q) ||
        c.name?.toLowerCase().includes(q) ||
        c.telephone?.toLowerCase().includes(q) ||
        c.address?.toLowerCase().includes(q) ||
        c.vehicleNo?.toLowerCase().includes(q)
    );
  }, [customersList, lookupModal.search]);

  const filteredInvoices = useMemo(() => {
    const q = lookupModal.search.toLowerCase().trim();
    const standardInvoices = invoicesList.filter(
      (inv) =>
        !inv.isManualInvoice &&
        inv.invoiceType !== 'Manual' &&
        !String(inv.invoiceNumber || '').toUpperCase().startsWith('MAN-')
    );
    if (!q) return standardInvoices;
    return standardInvoices.filter(
      (inv) =>
        inv.invoiceNumber?.toLowerCase().includes(q) ||
        String(inv.no || '').toLowerCase().includes(q) ||
        inv.customerName?.toLowerCase().includes(q) ||
        inv.customerCode?.toLowerCase().includes(q) ||
        (inv.paymentMethod && inv.paymentMethod.toLowerCase().includes(q))
    );
  }, [invoicesList, lookupModal.search]);

  const filteredItems = useMemo(() => {
    const raw = lookupModal.search.toLowerCase().trim();
    if (!raw) return itemsList;
    const tokens = raw.split(/\s+/).filter(Boolean);
    return itemsList.filter((i) => {
      const codeStr = String(i.code || i.itemCode || '').toLowerCase();
      const descStr = String(i.description || i.name || i.itemName || '').toLowerCase();
      const catStr = String(i.category || '').toLowerCase();
      const subCatStr = String(i.subCategory || '').toLowerCase();
      const suppStr = String(i.suppCode || i.supplierCode || '').toLowerCase();
      const barStr = String(i.barcode || i.barCode || '').toLowerCase();
      const combined = `${codeStr} ${descStr} ${catStr} ${subCatStr} ${suppStr} ${barStr}`;
      return tokens.every((token) => combined.includes(token));
    });
  }, [itemsList, lookupModal.search]);

  const totalLookupPages = Math.ceil(filteredItems.length / ITEMS_PER_PAGE) || 1;
  const pagedItems = useMemo(() => {
    const start = (lookupPage - 1) * ITEMS_PER_PAGE;
    return filteredItems.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredItems, lookupPage]);


  // Date formatting helpers for dual printing formats
  const formatInvoiceDate = (dateVal) => {
    if (!dateVal) return new Date().toLocaleDateString('en-GB');
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const formatPrintOnDateTime = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const year = now.getFullYear();
    const timeStr = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
    return `${month}/${day}/${year} - ${timeStr}`;
  };

  // 1. COMPACT 80MM THERMAL RECEIPT TEMPLATE
  const renderThermalReceiptContent = () => {
    // Sort purchased line items using Feature 2 strict priority order:
    // Priority 1: A-Z (excl. SF) -> Priority 2: 0-9 -> Priority 3: SF* prefix at very bottom
    const sortedPrintLineItems = [...lineItems].sort(compareBillPrintItems);

    const grossTotal = lineItems.reduce((acc, item) => {
      const p = parseFloat(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
      const q = item.quantity !== undefined && item.quantity !== null && item.quantity !== ''
        ? Number(item.quantity)
        : (item.qty !== undefined && item.qty !== null && item.qty !== '' ? Number(item.qty) : 0);
      return acc + (p * q);
    }, 0);
    const calculatedDiscount = (grossTotal - amountToPay) > 0 ? (grossTotal - amountToPay) : specialDiscVal;

    const formattedDate = formatInvoiceDate(invoiceHeader.date);
    const currentTimeStr = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

    return (
      <div className="thermal-receipt">
        {/* Header (Centered) */}
        <div className="thermal-receipt-header" style={{ textAlign: 'center' }}>
          <div className="thermal-receipt-title" style={{ color: '#cc0000', fontWeight: 'bold', fontSize: '18px' }}>
            SOFAST (PVT) LTD
          </div>
          <div className="thermal-receipt-subtitle" style={{ fontSize: '11px', fontWeight: 'bold' }}>
            Dealer for David Peris Motor Company
          </div>
          <div className="thermal-receipt-address" style={{ fontSize: '10.5px' }}>
            7E, MADDEGODA ROAD, MATHUGAMA
          </div>
          <div className="thermal-receipt-address" style={{ fontSize: '10.5px' }}>
            034-2210680, 074-0295088
          </div>
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* Metadata Block */}
        <div className="thermal-receipt-meta" style={{ fontSize: '11px' }}>
          <div className="thermal-receipt-meta-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Date:{formattedDate}</span>
            <span>Time: {currentTimeStr}</span>
          </div>
          <div className="thermal-receipt-meta-row" style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Inv No:{invoiceHeader.invoiceNumber || '-'}</span>
            <span>User: PC004</span>
          </div>
          {invoiceHeader.customerName && (
            <div className="thermal-receipt-meta-row">
              <span>Customer: {invoiceHeader.customerCode ? `${invoiceHeader.customerCode} - ` : ''}{invoiceHeader.customerName}</span>
            </div>
          )}
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* Line Items (Two-row layout per item) */}
        <div className="thermal-receipt-items">
          {sortedPrintLineItems.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#555', fontStyle: 'italic', padding: '3px 0' }}>
              No line items
            </div>
          ) : (
            sortedPrintLineItems.map((item, idx) => {
              const itemQty = item.quantity !== undefined && item.quantity !== null && item.quantity !== ''
                ? Number(item.quantity)
                : (item.qty !== undefined && item.qty !== null && item.qty !== '' ? Number(item.qty) : 0);
              const itemRate = parseFloat(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
              const itemTotal = parseFloat(item.value !== undefined && item.value !== '' ? item.value : (item.finalPrice !== undefined ? item.finalPrice : itemRate * itemQty)) || 0;
              const grossLine = itemRate * itemQty;
              const lineDisc = Math.max(0, parseFloat((grossLine - itemTotal).toFixed(2)));
              const loc = String(item.rackBin || item.bin || item.location || '').trim();
              const hasLoc = loc && loc !== '-' && loc.toLowerCase() !== 'main store';
              const code = String(item.code || item.itemCode || '').trim();
              const desc = String(item.description || item.name || '').trim();
              const isRet = item.isFullyReturned || (item.returnedQuantity > 0 && itemQty === 0);

              // Row 1: [LocationCode]-[ItemCode] - [ItemDescription]
              let row1Text = (item.jobType === 'Labour' || item.isService)
                ? (desc || 'Delivery Charge')
                : hasLoc
                  ? `${loc}-${code} - ${desc}${item.color ? ` (${item.color})` : ''}`
                  : `${code ? `${code} - ` : ''}${desc}${item.color ? ` (${item.color})` : ''}`;

              if (isRet) {
                row1Text += ' [RETURNED]';
              }

              return (
                <div key={idx} className="thermal-item-block" style={{ marginBottom: '3px', opacity: isRet ? 0.75 : 1 }}>
                  {/* Row 1 */}
                  <div style={{ fontSize: '11px', fontWeight: 'bold', wordBreak: 'break-word', lineHeight: '1.2', color: isRet ? '#666' : '#000' }}>
                    {row1Text}
                  </div>
                  {/* Row 2: [Qty] x [Rate] (Dis: ...) (indented/centered) and [LineAmount] (right-aligned) */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', marginTop: '1px', color: isRet ? '#666' : '#000' }}>
                    <span style={{ paddingLeft: '18px' }}>
                      {itemQty.toFixed(2)} &nbsp;&nbsp;x&nbsp;&nbsp; {itemRate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      {lineDisc > 0 && !isRet && (
                        <span style={{ marginLeft: '6px', fontSize: '10px', color: '#222' }}>
                          (Dis: {lineDisc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                        </span>
                      )}
                    </span>
                    <span style={{ fontWeight: 'bold' }}>
                      {itemTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* Totals Section */}
        <div className="thermal-receipt-totals">
          <div className="thermal-receipt-total-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: 'bold' }}>
            <span>Amount to Be Paid:</span>
            <span style={{ color: '#cc0000', fontWeight: 'bold' }}>
              {Number(amountToPay || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="thermal-receipt-total-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
            <span>Total Discount:</span>
            <span>
              {Number(calculatedDiscount || 0).toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>

          {(invoiceHeader.hasReturns || Number(invoiceHeader.totalReturnedAmount || 0) > 0) && (
            <div className="thermal-receipt-total-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: '#b91c1c' }}>
              <span>Total Returned:</span>
              <span style={{ fontWeight: 'bold' }}>
                -Rs. {Number(invoiceHeader.totalReturnedAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          )}

          <div className="thermal-receipt-dashed"></div>

          <div className="thermal-receipt-total-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
            <span>Amount Received:</span>
            <span style={{ fontWeight: 'bold' }}>
              {Number(amountReceivedVal || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="thermal-receipt-total-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
            <span>Balance :</span>
            <span style={{ fontWeight: 'bold' }}>
              {Number(dueAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {(invoiceHeader.note || invoiceHeader.remark) && (
          <>
            <div className="thermal-receipt-dashed"></div>
            <div className="thermal-receipt-note" style={{ fontSize: '10.5px', padding: '2px 0', wordBreak: 'break-word' }}>
              <strong>Note:</strong> {invoiceHeader.note || invoiceHeader.remark}
            </div>
          </>
        )}

        <div className="thermal-receipt-dashed"></div>

        {/* Footer */}
        <div className="thermal-receipt-notice" style={{ fontSize: '10px', textAlign: 'center', lineHeight: '1.25', margin: '4px 0' }}>
          In case of price discrepancy, return the items & bill within 3 days for refund of difference
        </div>

        <div style={{ textAlign: 'center', fontStyle: 'italic', fontFamily: 'Courier New, monospace', fontSize: '10px', marginTop: '4px' }}>
          Software by<br />
          S.L.M.D.Chinthana-0777722076
        </div>
      </div>
    );
  };

  // 2. FULL A4 CASH INVOICE TEMPLATE
  const renderA4CashInvoiceContent = () => {
    // Sort purchased line items using Feature 2 strict priority order:
    // Priority 1: A-Z (excl. SF) -> Priority 2: 0-9 -> Priority 3: SF* prefix at very bottom
    const sortedPrintLineItems = [...lineItems].sort(compareBillPrintItems);

    const grossTotal = lineItems.reduce((acc, item) => {
      const p = parseFloat(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
      const q = item.quantity !== undefined && item.quantity !== null && item.quantity !== ''
        ? Number(item.quantity)
        : (item.qty !== undefined && item.qty !== null && item.qty !== '' ? Number(item.qty) : 0);
      return acc + (p * q);
    }, 0);
    const calculatedDiscount = (grossTotal - amountToPay) > 0 ? (grossTotal - amountToPay) : specialDiscVal;

    const formattedDate = formatInvoiceDate(invoiceHeader.date);
    const printOnFormatted = formatPrintOnDateTime();

    const customerDisplay = invoiceHeader.customerName
      ? `${invoiceHeader.customerName}${invoiceHeader.customerAddress ? `, ${invoiceHeader.customerAddress}` : ''}`
      : 'Walk-in Customer';

    const vehicleDisplay = invoiceHeader.vehicleNo || invoiceHeader.model || invoiceHeader.brand || '';
    const jobDoneByDisplay = invoiceHeader.jobDoneBy || '';
    const remarkDisplay = invoiceHeader.remark || invoiceHeader.note || '';

    return (
      <div className="a4-cash-invoice">
        {/* Top Header */}
        <div className="a4-inv-header-top">
          <div className="a4-inv-copy-status">Copy 2</div>
        </div>

        <div className="a4-inv-title-block">
          <div className="a4-inv-company-name">SOFAST (PVT) LTD</div>
          <div className="a4-inv-sub1">Spare Parts Dealer for David Pieris Motor Company</div>
          <div className="a4-inv-sub2">7E, MADDEGODA ROAD, MATHUGAMA</div>
          <div className="a4-inv-sub3">Tel:034-2210680, 074-0295088</div>
          <div className="a4-inv-title">CASH INVOICE</div>
        </div>

        {/* Metadata Grid */}
        <div className="a4-inv-meta-grid">
          <div className="a4-inv-meta-left">
            <div className="a4-inv-meta-line">
              <span className="a4-meta-lbl">Customer Name:</span>
              <span className="a4-meta-val" style={{ textTransform: 'uppercase' }}>{customerDisplay}</span>
            </div>
            <div className="a4-inv-meta-line" style={{ display: 'flex', gap: '16px' }}>
              <div>
                <span className="a4-meta-lbl">Vehicle No:</span>
                <span className="a4-meta-val" style={{ marginLeft: '12px' }}>{vehicleDisplay}</span>
              </div>
              <div style={{ marginLeft: '30px' }}>
                <span className="a4-meta-lbl">Job Done by:</span>
                <span className="a4-meta-val" style={{ marginLeft: '8px' }}>{jobDoneByDisplay}</span>
              </div>
            </div>
          </div>

          <div className="a4-inv-meta-right">
            <div className="a4-inv-meta-line" style={{ textAlign: 'right' }}>
              <span className="a4-meta-lbl">Invoice Number:</span>
              <span className="a4-meta-val" style={{ minWidth: '90px', display: 'inline-block', textAlign: 'right', fontWeight: 'bold' }}>
                {invoiceHeader.invoiceNumber || '-'}
              </span>
            </div>
            <div className="a4-inv-meta-line" style={{ textAlign: 'right' }}>
              <span className="a4-meta-lbl">Date:</span>
              <span className="a4-meta-val" style={{ minWidth: '90px', display: 'inline-block', textAlign: 'right' }}>
                {formattedDate}
              </span>
            </div>
          </div>
        </div>

        {/* Itemized Table */}
        <table className="a4-inv-table">
          <thead>
            <tr>
              <th className="a4-th-loca">Loca.</th>
              <th className="a4-th-desc">Description</th>
              <th className="a4-th-qty">Qty</th>
              <th className="a4-th-rate">Rate</th>
              <th className="a4-th-disc">Discount</th>
              <th className="a4-th-amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            {sortedPrintLineItems.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '16px 0', fontStyle: 'italic' }}>
                  No line items
                </td>
              </tr>
            ) : (
              sortedPrintLineItems.map((item, idx) => {
                const itemQty = item.quantity !== undefined && item.quantity !== null && item.quantity !== ''
                  ? Number(item.quantity)
                  : (item.qty !== undefined && item.qty !== null && item.qty !== '' ? Number(item.qty) : 0);
                const itemRate = parseFloat(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0)) || 0;
                const itemTotal = parseFloat(item.value !== undefined && item.value !== '' ? item.value : (item.finalPrice !== undefined ? item.finalPrice : itemRate * itemQty)) || 0;
                const grossLine = itemRate * itemQty;
                const lineDisc = Math.max(0, grossLine - itemTotal);

                const loc = String(item.rackBin || item.bin || item.location || '').trim();
                const hasLoc = loc && loc !== '-' && loc.toLowerCase() !== 'main store';
                const code = String(item.code || item.itemCode || '').trim();
                const desc = String(item.description || item.name || '').trim();
                const isRet = item.isFullyReturned || (item.returnedQuantity > 0 && itemQty === 0);

                const locaDisplay = hasLoc ? `${loc} ${code}` : code;
                const descDisplay = isRet ? `${desc} [RETURNED]` : desc;

                return (
                  <tr key={idx} className="a4-tr-item" style={isRet ? { color: '#666' } : {}}>
                    <td className="a4-td-loca">{locaDisplay}</td>
                    <td className="a4-td-desc">{descDisplay}</td>
                    <td className="a4-td-qty">{itemQty.toFixed(2)}</td>
                    <td className="a4-td-rate">
                      {itemRate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="a4-td-disc">
                      {lineDisc > 0 && !isRet
                        ? lineDisc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : '0.00'}
                    </td>
                    <td className="a4-td-amount">
                      {itemTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Totals & Notes */}
        <div className="a4-inv-totals-block">
          <div className="a4-inv-totals-left">
            <div className="a4-discount-line">
              <span className="a4-total-lbl">Total Discount:</span>
              <span className="a4-total-val">
                {Number(calculatedDiscount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            {(invoiceHeader.hasReturns || Number(invoiceHeader.totalReturnedAmount || 0) > 0) && (
              <div className="a4-discount-line" style={{ marginTop: '4px', color: '#b91c1c' }}>
                <span className="a4-total-lbl">Total Returned:</span>
                <span className="a4-total-val">
                  Rs. {Number(invoiceHeader.totalReturnedAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            )}
            <div className="a4-remark-line" style={{ marginTop: '8px' }}>
              <span className="a4-total-lbl">Remark:</span>
              <span className="a4-total-val" style={{ marginLeft: '6px' }}>{remarkDisplay}</span>
            </div>
          </div>

          <div className="a4-inv-totals-right">
            <div className="a4-grand-total-line">
              <span className="a4-grand-lbl">Grand Total:</span>
              <span className="a4-grand-val">
                {Number(amountToPay || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Block */}
        <div className="a4-inv-footer-block">
          <div className="a4-inv-footer-sign">
            <div className="a4-sign-user">PC004</div>
            <div className="a4-sign-label">Prepared By</div>
          </div>

          <div className="a4-inv-footer-printon">
            Print on : {printOnFormatted}
          </div>
        </div>

        {/* Bottom Terms */}
        <div className="a4-inv-bottom-terms">
          Electric items will not be changed. Returns are accepted within 2 days if items are unused and in the same condition.Your item need to have the original bill.
        </div>
      </div>
    );
  };

  // Render dedicated 80mm Thermal Receipt for SALES RETURN / RETURN BILL
  // Prominently displays Original Invoice Number and all required return metrics
  const renderReturnThermalReceiptContent = () => {
    if (!lastProcessedReturn) {
      return (
        <div className="thermal-receipt" style={{ textAlign: 'center', padding: '16px 0', color: '#666' }}>
          No return transaction data available.
        </div>
      );
    }

    const {
      originalInvoiceNumber,
      originalInvoiceDate,
      returnNumber,
      returnDate,
      returnTime,
      customerCode,
      customerName,
      customerTelephone,
      customerAddress,
      returnedItems = [],
      totalReturnAmount = 0,
      balanceAdjusted = 0,
      refundPaid = 0,
      paymentMethod = 'Cash',
      user = 'PC004',
      returnReason = 'Customer Return',
    } = lastProcessedReturn;

    return (
      <div className="thermal-receipt thermal-return-receipt">
        {/* 1. Header (Standard SOFAST Company Header) */}
        <div className="thermal-receipt-header">
          <div className="thermal-receipt-title">SOFA ST (PVT) LTD</div>
          <div className="thermal-receipt-subtitle">Dealer for David Peris Motor Company</div>
          <div className="thermal-receipt-address">7E, MADDE GODA ROAD, MATHUGAMA</div>
          <div className="thermal-receipt-address">034-2210680, 074-0295088</div>
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* 2. Clear Document Heading */}
        <div className="thermal-return-banner" style={{ textAlign: 'center', padding: '4px 0' }}>
          <div className="thermal-return-heading" style={{ fontSize: '17px', fontWeight: '900', letterSpacing: '0.8px' }}>
            RETURN RECEIPT
          </div>
          <div className="thermal-return-subheading" style={{ fontSize: '11px', fontWeight: 'bold', color: '#111' }}>
            (CREDIT NOTE / REFUND VOUCHER)
          </div>
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* 3. Original Invoice Reference & Metadata */}
        <div className="thermal-receipt-meta">
          <div className="thermal-receipt-meta-row" style={{ fontSize: '13px', fontWeight: 'bold' }}>
            <span>Original Invoice No:</span>
            <span className="thermal-orig-inv-highlight" style={{ fontSize: '14px', fontWeight: '900' }}>
              {originalInvoiceNumber || '-'}
            </span>
          </div>
          <div className="thermal-receipt-meta-row">
            <span>Original Inv Date:</span>
            <span>
              {originalInvoiceDate
                ? new Date(originalInvoiceDate).toLocaleDateString('en-CA')
                : '-'}
            </span>
          </div>
          <div className="thermal-receipt-meta-row">
            <span>Return Date:</span>
            <span>{returnDate || new Date().toLocaleDateString('en-CA')}</span>
          </div>
          <div className="thermal-receipt-meta-row">
            <span>Return Time:</span>
            <span>{returnTime || new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
          </div>
          <div className="thermal-receipt-meta-row">
            <span>Return Trans ID:</span>
            <span style={{ fontWeight: 'bold' }}>{returnNumber || '-'}</span>
          </div>
          <div className="thermal-receipt-meta-row">
            <span>User / Cashier:</span>
            <span>{user || 'PC004'}</span>
          </div>
          {customerName && (
            <div className="thermal-receipt-meta-row">
              <span>Customer Name:</span>
              <span style={{ fontWeight: 'bold', textAlign: 'right' }}>
                {customerCode ? `${customerCode} - ` : ''}
                {customerName}
              </span>
            </div>
          )}
          {customerTelephone && (
            <div className="thermal-receipt-meta-row">
              <span>Customer Tel:</span>
              <span>{customerTelephone}</span>
            </div>
          )}
          {customerAddress && (
            <div className="thermal-receipt-meta-row">
              <span>Customer Details:</span>
              <span style={{ textAlign: 'right', maxWidth: '65%', wordBreak: 'break-word' }}>
                {customerAddress}
              </span>
            </div>
          )}
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* 4. Returned Items Table */}
        <div style={{ fontWeight: 'bold', fontSize: '11px', paddingBottom: '2px', textTransform: 'uppercase' }}>
          RETURNED ITEMS:
        </div>
        <table className="thermal-receipt-table thermal-return-table" style={{ width: '100%', fontSize: '11px' }}>
          <thead>
            <tr style={{ borderBottom: '1px dashed #000' }}>
              <th style={{ textAlign: 'left', width: '44%', padding: '2px 0' }}>Item</th>
              <th style={{ textAlign: 'center', width: '26%', padding: '2px 0' }}>Quantities</th>
              <th style={{ textAlign: 'right', width: '30%', padding: '2px 0' }}>Price &amp; Return</th>
            </tr>
          </thead>
          <tbody>
            {returnedItems.length === 0 ? (
              <tr>
                <td colSpan="3" style={{ textAlign: 'center', color: '#666', fontStyle: 'italic', padding: '4px 0' }}>
                  No items returned
                </td>
              </tr>
            ) : (
              returnedItems.map((item, idx) => {
                const sold = Number(item.originalSoldQuantity || 0);
                const prev = Number(item.previouslyReturnedQuantity || 0);
                const ret = Number(item.currentReturnQuantity || 0);
                const price = Number(item.sellingPrice || 0);
                const discPct = Number(item.discountPercentage || 0);
                const discAmt = Number(item.discountAmount || 0);
                const effPrice = Number(item.effectiveUnitPrice || (price * (1 - discPct / 100)));
                const retAmt = Number(item.returnValue || (ret * effPrice));

                return (
                  <tr key={idx} style={{ borderBottom: idx < returnedItems.length - 1 ? '1px dotted #ccc' : 'none' }}>
                    <td style={{ textAlign: 'left', verticalAlign: 'top', padding: '3px 0', wordBreak: 'break-word' }}>
                      <div style={{ fontWeight: 'bold' }}>{item.itemCode}</div>
                      <div style={{ fontSize: '10px' }}>{item.description}</div>
                      {discPct > 0 ? (
                        <div style={{ fontSize: '9.5px', color: '#444' }}>Disc: {discPct}%</div>
                      ) : discAmt > 0 ? (
                        <div style={{ fontSize: '9.5px', color: '#444' }}>Disc: Rs. {discAmt.toFixed(2)}</div>
                      ) : null}
                    </td>
                    <td style={{ textAlign: 'center', verticalAlign: 'top', padding: '3px 0', fontSize: '10px' }}>
                      <div style={{ fontWeight: 'bold', fontSize: '11.5px', color: '#000' }}>Ret: {ret.toFixed(2)}</div>
                      <div style={{ color: '#555' }}>Sold: {sold.toFixed(2)}</div>
                      <div style={{ color: '#555' }}>Prev: {prev.toFixed(2)}</div>
                    </td>
                    <td style={{ textAlign: 'right', verticalAlign: 'top', padding: '3px 0' }}>
                      <div style={{ fontSize: '10px', color: '#555' }}>
                        Orig: {price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div style={{ fontWeight: 'bold', fontSize: '11.5px', color: '#000', marginTop: '2px' }}>
                        Rs. {retAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        <div className="thermal-receipt-dashed"></div>

        {/* 5. Totals & Refund Details */}
        <div className="thermal-receipt-totals">
          <div className="thermal-receipt-total-row thermal-receipt-total-main" style={{ fontSize: '14px', fontWeight: 'bold' }}>
            <span>TOTAL RETURN AMOUNT:</span>
            <span>
              Rs. {Number(totalReturnAmount || 0).toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </div>

          {Number(balanceAdjusted || 0) > 0 && (
            <div className="thermal-receipt-total-row">
              <span>Customer Due Offset:</span>
              <span>
                Rs. {Number(balanceAdjusted || 0).toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          )}

          <div className="thermal-receipt-total-row">
            <span>Payment / Refund Details:</span>
            <span style={{ fontWeight: 'bold' }}>
              Rs. {Number(
                refundPaid !== undefined
                  ? refundPaid
                  : (Number(totalReturnAmount || 0) - Number(balanceAdjusted || 0))
              ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="thermal-receipt-total-row">
            <span>Refund Method:</span>
            <span>{paymentMethod || 'Cash Refund'}</span>
          </div>
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* 6. Audit Notes */}
        <div className="thermal-receipt-meta" style={{ fontSize: '9.5px', color: '#444' }}>
          <div>Original Invoice Ref: #{originalInvoiceNumber}</div>
          <div>Return Transaction ID: {returnNumber || '-'}</div>
          <div>Reason: {returnReason || 'Customer Return'}</div>
        </div>

        <div className="thermal-receipt-dashed"></div>

        {/* 7. Footer Notice */}
        <div className="thermal-receipt-notice" style={{ fontWeight: 'bold', fontSize: '10.5px' }}>
          *** OFFICIAL RETURN RECEIPT — RETAIN FOR RECORDS ***
        </div>
      </div>
    );
  };

  return (
    <div className="invoice-container">
      {/* 1. Windows Blue Header */}
      <header className="invoice-titlebar">
        <div className="invoice-titlebar-brand">
          <svg className="invoice-titlebar-car-icon" viewBox="0 0 24 24">
            <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z" />
          </svg>
          <span className="invoice-titlebar-heading">SOFAST MOTORS - Management System</span>
        </div>
        <div className="invoice-titlebar-controls">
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

      {/* 2. Top Classic Menu Bar */}
      <ClassicNavbar activeMenu="sales-service" />

      {/* Main Canvas */}
      <main className="invoice-main-canvas">
        {/* Blue Banner Header */}
        <div className="invoice-blue-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>Sales Invoice</span>
          <button
            type="button"
            style={{
              background: '#ffffff',
              color: '#00227b',
              border: '1px solid #707070',
              fontSize: '11px',
              fontWeight: 'bold',
              padding: '2px 8px',
              cursor: 'pointer',
              borderRadius: '2px',
            }}
            onClick={() => navigate('/settlement-invoice')}
            title="Open Settlement Invoice"
          >
            Settlement Invoice ▶
          </button>
        </div>

        {/* Notification Box */}
        {notification && (
          <div className={`invoice-alert ${notification.type}`}>
            <span>{notification.message}</span>
            <button
              type="button"
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}
              onClick={() => setNotification(null)}
            >
              &#x2715;
            </button>
          </div>
        )}        <div className="sofast-window-container">
          {/* TOP SECTION: Left (Customer + Vehicle Info + Action Buttons) and Right (Tall Catalog Table) */}
          <div className="sofast-top-middle-grid">
            {/* Left Side: Header Panel + Item Entry Frame */}
            <div className="sofast-left-side">
              {/* Header Panel (Customer Col + Vehicle Col + 4 Buttons + Settlement Invoice button) */}
              <div className="sofast-header-panel">
                {/* 1. Customer Column (Left) */}
                <div className="sofast-customer-col">
                  <div className="sofast-navy-label sofast-field-header-label">Customer</div>
                  <div className="sofast-combo-box">
                    <input
                      type="text"
                      className="sofast-input sofast-customer-input"
                      value={invoiceHeader.customerCode}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInvoiceHeader({ ...invoiceHeader, customerCode: val });
                      }}
                      placeholder="Customer Code"
                    />
                    <button
                      type="button"
                      className="sofast-combo-btn"
                      onClick={() =>
                        setLookupModal({
                          isOpen: true,
                          type: 'customer',
                          title: 'Select Customer from Database',
                          search: '',
                        })
                      }
                    >
                      &#x25BC;
                    </button>
                  </div>

                  {/* Scrollable Customer Listbox */}
                  <div className="sofast-customer-listbox">
                    {customersList.map((c) => {
                      const cCode = c.code || c.customerCode || '';
                      const isSelected = invoiceHeader.customerCode === cCode;
                      return (
                        <div
                          key={c._id || cCode}
                          className={`sofast-listbox-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelectCustomerFromListbox(c)}
                        >
                          {cCode} - {c.name}
                        </div>
                      );
                    })}
                  </div>

                  {/* Invoice No under listbox with green Return button */}
                  <div className="sofast-inv-no-row">
                    <span className="sofast-navy-label" style={{ minWidth: '65px' }}>Invoice No .</span>
                    <div className="sofast-combo-box" style={{ flex: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <input
                        ref={invoiceNumberInputRef}
                        type="text"
                        className={`sofast-input ${isReturnMode ? 'invoice-return-mode-input' : invoiceSearchState.status === 'not_found' ? 'invoice-not-found-input' : ''}`}
                        value={invoiceHeader.invoiceNumber || ''}
                        onChange={handleInvoiceNumberChange}
                        onKeyDown={handleInvoiceNumberKeyDown}
                        placeholder="Invoice No"
                        title="Enter an existing invoice number and click Return or press Enter to activate Invoice Return Mode"
                      />
                      <button
                        type="button"
                        className="sofast-return-green-btn"
                        title="Search original invoice in MongoDB and activate Invoice Return Mode"
                        onClick={() => handleActivateReturnMode()}
                        disabled={isSubmittingReturn}
                      >
                        Return
                      </button>
                      <button
                        type="button"
                        className="sofast-combo-btn"
                        title="Browse existing invoices"
                        onClick={() =>
                          setLookupModal({
                            isOpen: true,
                            type: 'invoice',
                            title: 'Select Existing Invoice',
                            search: '',
                          })
                        }
                      >
                        &#x25BC;
                      </button>
                    </div>
                  </div>

                  {/* Customer Due field */}
                  <div className="sofast-inv-no-row" style={{ marginTop: '2px' }}>
                    <span className="sofast-navy-label" style={{ minWidth: '65px' }}>Due . . . . .</span>
                    <input
                      type="text"
                      className="sofast-input"
                      style={{
                        flex: 1,
                        backgroundColor: '#f4f4f4',
                        fontWeight: 'bold',
                        color: Number(customerDue) > 0 ? '#b91c1c' : '#000080',
                        textAlign: 'right',
                        paddingRight: '6px',
                      }}
                      readOnly
                      value={invoiceHeader.customerCode ? Number(customerDue || 0).toFixed(2) : '0.00'}
                      title="Customer Outstanding Due Balance"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                {/* 2. Vehicle & Job Info (Middle) */}
                <div className="sofast-vehicle-col">
                  {/* Row 1: Brand & Pucha. On: */}
                  <div className="sofast-row">
                    <span className="sofast-navy-label" style={{ width: '45px' }}>Brand</span>
                    <input
                      type="text"
                      className="sofast-input"
                      style={{ width: '105px', marginRight: '6px' }}
                      value={invoiceHeader.brand || ''}
                      onChange={(e) => setInvoiceHeader({ ...invoiceHeader, brand: e.target.value })}
                    />
                    <span className="sofast-navy-label" style={{ width: '65px' }}>Pucha. On:</span>
                    <div className="sofast-combo-box" style={{ width: '125px' }}>
                      <input
                        type="text"
                        className="sofast-input"
                        value={invoiceHeader.puchaOn || ''}
                        onChange={(e) => setInvoiceHeader({ ...invoiceHeader, puchaOn: e.target.value })}
                      />
                      <button type="button" className="sofast-combo-btn">&#x25BC;</button>
                    </div>
                  </div>

                  {/* Row 2: Model & Payment Method . . . */}
                  <div className="sofast-row">
                    <span className="sofast-navy-label" style={{ width: '45px' }}>Model</span>
                    <input
                        type="text"
                      className="sofast-input"
                      style={{ width: '105px', marginRight: '6px' }}
                      value={invoiceHeader.model || ''}
                      onChange={(e) => setInvoiceHeader({ ...invoiceHeader, model: e.target.value })}
                    />
                    <span className="sofast-navy-label" style={{ width: '110px' }}>Payment Method . . .</span>
                    <div className="sofast-combo-box" style={{ width: '80px' }}>
                      <select
                        className="sofast-select"
                        value={invoiceHeader.paymentMethod || invoiceHeader.type || 'Cash'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setInvoiceHeader({ ...invoiceHeader, paymentMethod: val, type: val });
                          setPayment({ ...payment, paymentMethod: val });
                        }}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Credit">Credit</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Card">Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                      </select>
                    </div>
                  </div>

                  {/* Row 3: Address (multi-row box) */}
                  <div className="sofast-row" style={{ height: '36px', alignItems: 'flex-start' }}>
                    <span className="sofast-navy-label" style={{ width: '45px', marginTop: '2px' }}>Address</span>
                    <textarea
                      className="sofast-input sofast-address-textarea"
                      style={{ flex: 1, height: '34px', resize: 'none' }}
                      value={invoiceHeader.customerAddress || ''}
                      onChange={(e) => setInvoiceHeader({ ...invoiceHeader, customerAddress: e.target.value })}
                    />
                  </div>

                  {/* Row 4: Job Done by .. */}
                  <div className="sofast-row">
                    <span className="sofast-navy-label" style={{ width: '80px' }}>Job Done by ..</span>
                    <div className="sofast-combo-box" style={{ width: '145px' }}>
                      <input
                        type="text"
                        className="sofast-input"
                        value={invoiceHeader.jobDoneBy || ''}
                        onChange={(e) => setInvoiceHeader({ ...invoiceHeader, jobDoneBy: e.target.value })}
                      />
                      <button type="button" className="sofast-combo-btn">&#x25BC;</button>
                    </div>
                  </div>

                  {/* Row 5: Date . . . . . . . */}
                  <div className="sofast-row">
                    <span className="sofast-navy-label" style={{ width: '80px' }}>Date . . . . . . .</span>
                    <div className="sofast-combo-box" style={{ width: '145px' }}>
                      <input
                        type="text"
                        className="sofast-input"
                        value={invoiceHeader.date || ''}
                        onChange={(e) => setInvoiceHeader({ ...invoiceHeader, date: e.target.value })}
                      />
                      <button type="button" className="sofast-combo-btn">&#x25BC;</button>
                    </div>
                  </div>

                  {/* Row 6: Type . . . . . . . */}
                  <div className="sofast-row">
                    <span className="sofast-navy-label" style={{ width: '80px' }}>Type . . . . . . .</span>
                    <div className="sofast-combo-box" style={{ width: '145px' }}>
                      <select
                        className="sofast-select"
                        value={invoiceHeader.type || invoiceHeader.paymentMethod || 'Cash'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setInvoiceHeader({ ...invoiceHeader, type: val, paymentMethod: val });
                          setPayment({ ...payment, paymentMethod: val });
                        }}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Credit">Credit</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Card">Card</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                      </select>
                    </div>
                  </div>

                  {/* Bottom: Create New Invoice / Settlement Invoice button */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                    <button
                      type="button"
                      className="sofast-classic-btn"
                      style={{ padding: '2px 14px', height: '22px' }}
                      onClick={handleCreateInvoiceButtonClick}
                    >
                      Create New Invoice / Settlement Invoice
                    </button>
                  </div>
                </div>

                {/* 3. Action Buttons (Right of Middle Column) */}
                <div className="sofast-actions-col">
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    onClick={() => handleNew()}
                    title="Prepare form for New Invoice"
                  >
                    New
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    onClick={handleSaveAndPrint}
                    disabled={loading}
                    title="Save invoice to database, update stock, and print bill (Enter / Click)"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn print"
                    onClick={() => handlePrint()}
                    disabled={lineItems.length === 0}
                    title="Print or Reprint Invoice Bill (F3)"
                  >
                    Print (F3)
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn delete"
                    onClick={handleDeleteInvoice}
                    title="Delete or Cancel Invoice"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    onClick={handleCalculateDiscount}
                  >
                    Cal. Discount
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    onClick={handleRemoveDiscount}
                  >
                    Rem. Discount
                  </button>
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    onClick={handleManualInvoiceClick}
                    title="Open Manual Invoice form for non-stock items"
                  >
                    Manual Invoice
                  </button>
                </div>
              </div>

              {/* Item Entry Box */}
              <div className="sofast-item-entry-frame">
                {/* Header row: Type of Job */}
                <div className="sofast-entry-header-row">
                  <div className="sofast-job-type-box">
                    <span className="sofast-navy-label" style={{ marginRight: '6px' }}>Type of Job . . . .</span>
                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="jobType"
                        value="Material"
                        checked={invoiceHeader.jobType === 'Material'}
                        onChange={(e) => handleJobTypeChange(e.target.value)}
                      />
                      Material
                    </label>
                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="jobType"
                        value="Labour"
                        checked={invoiceHeader.jobType === 'Labour'}
                        onChange={(e) => handleJobTypeChange(e.target.value)}
                      />
                      Labour
                    </label>
                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="jobType"
                        value="Group"
                        checked={invoiceHeader.jobType === 'Group'}
                        onChange={(e) => handleJobTypeChange(e.target.value)}
                      />
                      Group
                    </label>
                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="jobType"
                        value="J.G."
                        checked={invoiceHeader.jobType === 'J.G.'}
                        onChange={(e) => handleJobTypeChange(e.target.value)}
                      />
                      J.G.
                    </label>

                    <span className="sofast-radio-divider">|</span>

                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="itemLookupMode"
                        value="Item Code"
                        checked={invoiceHeader.itemLookupMode === 'Item Code'}
                        onChange={(e) => setInvoiceHeader({ ...invoiceHeader, itemLookupMode: e.target.value })}
                      />
                      Item Code
                    </label>
                    <label className="sofast-radio-label">
                      <input
                        type="radio"
                        name="itemLookupMode"
                        value="Bar Code"
                        checked={invoiceHeader.itemLookupMode === 'Bar Code'}
                        onChange={(e) => setInvoiceHeader({ ...invoiceHeader, itemLookupMode: e.target.value })}
                      />
                      Bar Code
                    </label>
                  </div>
                </div>

                {/* Form Row 1: Code & GRN */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px' }}>Code</span>
                  <div
                    className="sofast-code-search-container"
                    style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '215px', marginRight: '8px' }}
                  >
                    <input
                      ref={itemCodeInputRef}
                      type="text"
                      name="code"
                      className="sofast-input"
                      style={{
                        flex: 1,
                        paddingRight: '22px',
                        backgroundColor: '#ffffff',
                        color: '#111827',
                        border: '1px solid #7f9db9',
                        height: '25px',
                      }}
                      value={itemEntry.code}
                      onChange={handleItemEntryChange}
                      onKeyDown={handleCodeKeyDown}
                      placeholder="Item Code / Barcode (F2)"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="sofast-item-search-btn"
                      onClick={() => {
                        if (invoiceHeader.jobType === 'Labour') {
                          showNotification('Labour delivery charge does not require Item Master search', 'info');
                          return;
                        }
                        setLookupModal({
                          isOpen: true,
                          type: 'item',
                          title: 'Select Item from Item Master',
                          search: itemEntry.code || '',
                        });
                        setLookupPage(1);
                      }}
                      title={invoiceHeader.jobType === 'Labour' ? 'Labour delivery charge (no Item Master needed)' : 'Search all items in Item Master (F2)'}
                    >
                      &#128269;
                    </button>
                  </div>
                  <span className="sofast-navy-label" style={{ width: '45px' }}>GRN . .</span>
                  <input
                    type="text"
                    className="sofast-input"
                    style={{ width: '180px' }}
                    readOnly
                    value={itemEntry.lastGrnFormatted || itemEntry.lastGrn || ''}
                  />
                </div>

                {/* Form Row 2: Coupon No & INV */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px' }}>Coupon No . . . .</span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', width: '210px', marginRight: '8px' }}>
                    <input
                      type="text"
                      className="sofast-input coupon-green-input"
                      style={{
                        flex: 1,
                        cursor: alternativeProducts.length > 0 ? 'pointer' : 'default',
                        fontWeight: alternativeProducts.length > 0 ? 'bold' : 'normal',
                      }}
                      title={alternativeProducts.length > 0 ? 'Click to view and choose Alternative Products' : ''}
                      onClick={() => {
                        if (alternativeProducts.length > 0) setAltModalOpen(true);
                      }}
                      value={
                        invoiceHeader.jobType === 'Labour'
                          ? '-'
                          : (itemEntry.code
                              ? (alternativeProducts.length > 0
                                  ? `${alternativeProducts.length} Alternative(s) Available`
                                  : 'No Product Available')
                              : '')
                      }
                      readOnly
                    />
                    {alternativeProducts.length > 0 && (
                      <button
                        type="button"
                        className="sofast-btn"
                        style={{
                          marginLeft: '4px',
                          padding: '2px 6px',
                          fontSize: '11px',
                          height: '22px',
                          background: '#0055ea',
                          color: '#fff',
                          fontWeight: 'bold',
                        }}
                        title="View and choose Alternative Products"
                        onClick={() => setAltModalOpen(true)}
                      >
                        Alt
                      </button>
                    )}
                  </div>
                  <span className="sofast-navy-label" style={{ width: '45px' }}>INV . . .</span>
                  <input
                    type="text"
                    className="sofast-input"
                    style={{ width: '185px' }}
                    readOnly
                    value={itemEntry.lastInv || ''}
                  />
                </div>

                {/* Form Row 3: Description & Color */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px', flexShrink: 0 }}>Description . . . .</span>
                  <input
                    type="text"
                    name="description"
                    className="sofast-input"
                    style={{
                      flex: 1,
                      minWidth: '260px',
                      marginRight: '10px',
                      height: '25px',
                    }}
                    value={itemEntry.description}
                    onChange={handleItemEntryChange}
                    placeholder={invoiceHeader.jobType === 'Labour' ? 'e.g. Delivery Charge' : ''}
                    title={itemEntry.description || ''}
                  />
                  <span className="sofast-navy-label" style={{ width: '45px', flexShrink: 0 }}>Color . .</span>
                  <div
                    className="sofast-color-field-container"
                    ref={invoiceColorPaletteRef}
                    style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '130px', flexShrink: 0 }}
                  >
                    {/* Color Text Box (Shows only color fill, no name text) */}
                    <input
                      type="text"
                      name="color"
                      readOnly
                      className="sofast-input"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: '25px',
                        backgroundColor: resolveColorHex(itemEntry.color) || '#ffffff',
                        border: '1px solid #7f9db9',
                        borderRadius: '1px',
                        cursor: 'pointer',
                        color: 'transparent',
                        caretColor: 'transparent',
                        boxShadow: itemEntry.color ? 'inset 0 0 2px rgba(0,0,0,0.25)' : 'none',
                        transition: 'background-color 0.15s ease',
                      }}
                      value=""
                      onClick={() => setShowInvoiceColorPalette((prev) => !prev)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setShowInvoiceColorPalette((prev) => !prev);
                        }
                      }}
                      title={itemEntry.color ? `Color: ${itemEntry.color} (Click to change)` : 'Click to select Color'}
                      autoComplete="off"
                    />

                    {/* Color Palette Trigger Button */}
                    <button
                      type="button"
                      className="sofast-color-picker-btn"
                      onClick={() => setShowInvoiceColorPalette((prev) => !prev)}
                      title="Choose Color Palette"
                      style={{
                        marginLeft: '4px',
                        width: '26px',
                        height: '25px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        cursor: 'pointer',
                        fontSize: '12px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #7f9db9',
                        borderRadius: '1px',
                        flexShrink: 0,
                      }}
                    >
                      🎨
                    </button>

                    {/* Hidden native color picker */}
                    <input
                      type="color"
                      ref={invoiceNativeColorRef}
                      style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 0, height: 0 }}
                      value={
                        /^#([0-9A-F]{3}){1,2}$/i.test(resolveColorHex(itemEntry.color))
                          ? resolveColorHex(itemEntry.color)
                          : '#000000'
                      }
                      onChange={(e) => {
                        setItemEntry((prev) => ({ ...prev, color: e.target.value }));
                        setShowInvoiceColorPalette(false);
                      }}
                    />

                    {/* Popover Color Palette */}
                    {showInvoiceColorPalette && (
                      <div className="invoice-color-palette-popover">
                        <div className="palette-header">
                          <span className="palette-title">Color Palette</span>
                          <button
                            type="button"
                            className="palette-close-btn"
                            onClick={() => setShowInvoiceColorPalette(false)}
                            title="Close"
                          >
                            &times;
                          </button>
                        </div>
                        <div className="palette-grid">
                          {PRESET_COLORS.map((c) => (
                            <button
                              key={c.name}
                              type="button"
                              className="palette-color-btn"
                              style={{ backgroundColor: c.hex }}
                              onClick={() => {
                                setItemEntry((prev) => ({ ...prev, color: c.name }));
                                setShowInvoiceColorPalette(false);
                              }}
                              title={`${c.name} (${c.hex})`}
                            />
                          ))}
                        </div>
                        <div className="palette-footer">
                          <button
                            type="button"
                            className="btn-classic palette-custom-btn"
                            onClick={() => invoiceNativeColorRef.current?.click()}
                            title="Choose custom color from system palette"
                          >
                            Custom...
                          </button>
                          <button
                            type="button"
                            className="btn-classic palette-clear-btn"
                            onClick={() => {
                              setItemEntry((prev) => ({ ...prev, color: '' }));
                              setShowInvoiceColorPalette(false);
                            }}
                            title="Clear Color"
                          >
                            Clear
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Form Row 4: Quantity, Rate, Add a Note */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px' }}>Quantity . . . . . .</span>
                  <input
                    ref={quantityInputRef}
                    type="number"
                    name="quantity"
                    className="sofast-input"
                    style={{ width: '115px', marginRight: '10px' }}
                    value={itemEntry.quantity}
                    onChange={handleItemEntryChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        rateInputRef.current?.focus();
                        rateInputRef.current?.select();
                      }
                    }}
                  />
                  <span className="sofast-navy-label" style={{ width: '75px' }}>Rate . . . . . . . .</span>
                  <input
                    ref={rateInputRef}
                    type="text"
                    name="rate"
                    className="sofast-input"
                    style={{ width: '120px', marginRight: 'auto' }}
                    value={itemEntry.rate}
                    onChange={handleItemEntryChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        priceInputRef.current?.focus();
                        priceInputRef.current?.select();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    style={{ width: '95px' }}
                    onClick={handleOpenNoteModal}
                    title={invoiceHeader.note ? `Note attached: ${invoiceHeader.note}` : 'Add or edit customer note for this invoice'}
                  >
                    Add a Note{invoiceHeader.note ? ' •' : ''}
                  </button>
                </div>

                {/* Form Row 5: Selling Price, Discount, Cost */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px' }}>Selling Price . . .</span>
                  <input
                    ref={priceInputRef}
                    type="number"
                    name="price"
                    className="sofast-input"
                    style={{ width: '115px', marginRight: '10px' }}
                    value={itemEntry.price}
                    onChange={handleItemEntryChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        entryDiscountInputRef.current?.focus();
                        entryDiscountInputRef.current?.select();
                      }
                    }}
                  />
                  <span className="sofast-navy-label" style={{ width: '75px' }}>Discount . . .</span>
                  <input
                    ref={entryDiscountInputRef}
                    type="text"
                    name="discountPercentage"
                    className="sofast-input discount-lavender-input"
                    style={{ width: '120px', marginRight: '10px' }}
                    value={itemEntry.discountPercentage}
                    onChange={handleItemEntryChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddOrUpdateItem();
                        setTimeout(() => {
                          itemCodeInputRef.current?.focus();
                          itemCodeInputRef.current?.select();
                        }, 50);
                      }
                    }}
                  />
                  <span className="sofast-navy-label" style={{ width: '45px' }}>Cost . . .</span>
                  <input
                    type="text"
                    className="sofast-input"
                    style={{ width: '95px' }}
                    readOnly
                    value={itemEntry.itemCost !== undefined && itemEntry.itemCost !== null ? itemEntry.itemCost : ''}
                  />
                </div>

                {/* Form Row 6: Value, Location, Available Stock, Add Item */}
                <div className="sofast-form-row">
                  <span className="sofast-navy-label" style={{ width: '95px' }}>Value . . . . . . . .</span>
                  <input
                    type="text"
                    className="sofast-input"
                    style={{ width: '115px', marginRight: '10px' }}
                    readOnly
                    value={itemEntry.value || itemEntry.finalPrice || ''}
                  />
                  <span className="sofast-navy-label" style={{ width: '75px' }}>Location . . . .</span>
                  <div className="sofast-combo-box" style={{ width: '120px', marginRight: '10px' }}>
                    <select
                      className="sofast-select"
                      value={invoiceHeader.jobType === 'Labour' ? '-' : (itemEntry.location || 'Main Store')}
                      onChange={(e) => handleItemLocationChange(e.target.value)}
                      disabled={invoiceHeader.jobType === 'Labour'}
                    >
                      {invoiceHeader.jobType === 'Labour' && <option value="-">-</option>}
                      {locationsList.map((loc) => (
                        <option key={loc} value={loc}>{loc}</option>
                      ))}
                    </select>
                  </div>
                  <span className="sofast-navy-label" style={{ width: '45px' }}>Stock . .</span>
                  <input
                    type="text"
                    className="sofast-input"
                    style={{ width: '80px', backgroundColor: '#f0f0f0', fontWeight: 'bold', textAlign: 'center', marginRight: '8px' }}
                    readOnly
                    value={invoiceHeader.jobType === 'Labour' ? '-' : (itemEntry.availableQty !== '' && itemEntry.availableQty !== undefined && itemEntry.availableQty !== null ? itemEntry.availableQty : '')}
                    title={invoiceHeader.jobType === 'Labour' ? 'Delivery charges do not require inventory stock' : 'Available Stock in Inventory for Selected Item and Location'}
                  />
                  <button
                    type="button"
                    className="sofast-classic-btn"
                    style={{
                      height: '20px',
                      padding: '0 8px',
                      fontWeight: 'bold',
                      color: '#000080',
                      cursor: 'pointer',
                    }}
                    onClick={handleAddOrUpdateItem}
                    title="Add selected item to invoice table (or press Enter)"
                  >
                    Add Item
                  </button>
                </div>
              </div>
            </div>

            {/* Right Side: Quick Catalog Lookup Table + Customer Display Item Photo Window */}
            <div className="sofast-right-tables-col">
              {/* 1. Quick Catalog Items Lookup Table */}
              <div className="sofast-table-panel sofast-catalog-table-panel">
                <div className="sofast-table-scroll-container">
                  <table className="sofast-classic-table" style={{ minWidth: '500px' }}>
                    <thead>
                      <tr>
                        <th style={{ width: '100px', minWidth: '95px' }}>Code</th>
                        <th style={{ minWidth: '150px' }}>
                          Description
                          {itemEntry.code && (
                            <span style={{ fontSize: '11px', color: '#000080', marginLeft: '6px', fontWeight: 'bold' }}>
                              ({filteredCatalogItems.length} found)
                            </span>
                          )}
                        </th>
                        <th style={{ width: '65px', minWidth: '60px', textAlign: 'center' }}>Quantity</th>
                        <th style={{ width: '85px', minWidth: '80px', textAlign: 'right' }}>Selling Price</th>
                        <th style={{ width: '90px', minWidth: '85px' }}>Location</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCatalogItems.length === 0 ? (
                        <tr>
                          <td colSpan="5" style={{ padding: '8px', color: '#888', fontStyle: 'italic', textAlign: 'center' }}>
                            No items matching "{itemEntry.code}"
                          </td>
                        </tr>
                      ) : (
                        <>
                          {filteredCatalogItems.slice(0, 150).map((item) => {
                            const isSelected =
                              (activePreviewItem && activePreviewItem.code?.toLowerCase() === item.code?.toLowerCase()) ||
                              (itemEntry.code && item.code?.toLowerCase() === itemEntry.code.toLowerCase());

                            const stockQty = item.quantity !== undefined
                              ? Number(item.quantity)
                              : (item.stockInHand !== undefined ? Number(item.stockInHand) : 0);

                            const sellingPrice = Number(
                              item.sellingPrice !== undefined && Number(item.sellingPrice) >= 0
                                ? item.sellingPrice
                                : (item.finalSellingPrice !== undefined && Number(item.finalSellingPrice) >= 0
                                    ? item.finalSellingPrice
                                    : (item.price || 0))
                            ).toFixed(2);

                            const loc = item.location || (Array.isArray(item.locations) && item.locations[0]?.name) || 'Main Store';

                            return (
                              <tr
                                key={item._id || item.code}
                                className={isSelected ? 'selected-row' : ''}
                                onClick={() => handleSelectItemFromLookup(item)}
                                title={`Click to select ${item.code} (${item.description}) — Available: ${stockQty} in ${loc}`}
                              >
                                <td className="sofast-cell-code">{item.code}</td>
                                <td className="sofast-cell-desc" title={item.description}>{item.description}</td>
                                <td
                                  style={{
                                    textAlign: 'center',
                                    fontWeight: 'bold',
                                    color: isSelected ? '#ffffff' : (stockQty <= 0 ? '#b00020' : '#000000'),
                                  }}
                                  title={`Available Stock: ${stockQty}`}
                                >
                                  {stockQty}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  {sellingPrice}
                                </td>
                                <td className="sofast-cell-loc" title={loc}>
                                  {loc}
                                </td>
                              </tr>
                            );
                          })}
                          {filteredCatalogItems.length > 150 && (
                            <tr>
                              <td colSpan="5" style={{ padding: '4px', color: '#000080', background: '#ece9d8', textAlign: 'center', fontSize: '11px', fontStyle: 'italic', borderTop: '1px solid #7f9db9' }}>
                                Showing top 150 of {filteredCatalogItems.length} items. Type to search or press F2 for all.
                              </td>
                            </tr>
                          )}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. Customer Display - Selected Item Photo & Specs Window */}
              <div className="sofast-customer-display-window">
                <div className="sofast-display-titlebar">
                  <div className="sofast-display-title">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Customer Display — Item Photo & Details</span>
                  </div>
                  {activePreviewItem?.image && (
                    <button
                      type="button"
                      className="sofast-display-enlarge-btn"
                      onClick={() => setIsImageModalOpen(true)}
                      title="Enlarge item image for customer"
                    >
                      🔍 Enlarge
                    </button>
                  )}
                </div>

                <div className="sofast-display-body">
                  {activePreviewItem ? (
                    <div className="sofast-display-item-content">
                      <div
                        className={`sofast-display-img-box ${activePreviewItem.image ? 'clickable' : ''}`}
                        onClick={() => {
                          if (activePreviewItem.image) setIsImageModalOpen(true);
                        }}
                        title={activePreviewItem.image ? 'Click to view full-size photo' : 'No photo uploaded for this item'}
                      >
                        {activePreviewItem.image ? (
                          <img
                            src={activePreviewItem.image}
                            alt={activePreviewItem.description}
                            className="sofast-display-img"
                          />
                        ) : (
                          <div className="sofast-display-no-img">
                            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#7f9db9" strokeWidth="1.5">
                              <rect x="3" y="3" width="18" height="18" rx="2" />
                              <circle cx="8.5" cy="8.5" r="1.5" />
                              <path d="M21 15l-5-5L5 21" />
                            </svg>
                            <span>No Photo</span>
                            <small>Item Master</small>
                          </div>
                        )}
                        {activePreviewItem.image && (
                          <span className="sofast-display-zoom-hint">🔍 Zoom</span>
                        )}
                      </div>

                      <div className="sofast-display-info-col">
                        <div className="sofast-display-code-row">
                          <span className="sofast-display-code-badge">{activePreviewItem.code}</span>
                          {activePreviewItem.brand && (
                            <span className="sofast-display-brand-badge">{activePreviewItem.brand}</span>
                          )}
                        </div>
                        <div className="sofast-display-desc" title={activePreviewItem.description}>
                          {activePreviewItem.description}
                        </div>
                        <div className="sofast-display-price-stock-row">
                          <div className="sofast-display-price-tag">
                            <span className="sofast-display-price-lbl">Price:</span>
                            <span className="sofast-display-price-val">
                              Rs. {Number(
                                activePreviewItem.sellingPrice !== undefined && Number(activePreviewItem.sellingPrice) >= 0
                                  ? activePreviewItem.sellingPrice
                                  : (activePreviewItem.finalSellingPrice || activePreviewItem.price || 0)
                              ).toFixed(2)}
                            </span>
                          </div>
                          <div className="sofast-display-stock-tag">
                            <span className="sofast-display-stock-lbl">Stock:</span>
                            <span className={`sofast-display-stock-val ${Number(activePreviewItem.quantity || activePreviewItem.stockInHand || 0) <= 0 ? 'out' : ''}`}>
                              {activePreviewItem.quantity !== undefined
                                ? activePreviewItem.quantity
                                : (activePreviewItem.stockInHand !== undefined ? activePreviewItem.stockInHand : '0')}
                            </span>
                          </div>
                        </div>
                        {activePreviewItem.category && (
                          <div className="sofast-display-cat">
                            Category: <b>{activePreviewItem.category}</b>
                          </div>
                        )}
                        {activePreviewItem.color && (
                          <div style={{ marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                            <span style={{ color: '#555', fontWeight: 'bold' }}>Color:</span>
                            <span
                              style={{
                                width: '28px',
                                height: '16px',
                                borderRadius: '2px',
                                backgroundColor: resolveColorHex(activePreviewItem.color) || '#ffffff',
                                border: '1px solid #7f9db9',
                                display: 'inline-block',
                                boxShadow: 'inset 0 0 2px rgba(0,0,0,0.2)',
                                verticalAlign: 'middle',
                              }}
                              title={activePreviewItem.color}
                            />
                          </div>
                        )}
                        {alternativeProducts.length > 0 && (
                          <div
                            style={{
                              marginTop: '6px',
                              padding: '3px 6px',
                              background: '#e0f2fe',
                              border: '1px solid #7dd3fc',
                              borderRadius: '3px',
                              fontSize: '11px',
                              color: '#0369a1',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              cursor: 'pointer',
                            }}
                            onClick={() => setAltModalOpen(true)}
                            title="Click to view and choose Alternative Products"
                          >
                            <span>🔄 <b>{alternativeProducts.length}</b> Alternative Product(s) Available</span>
                            <span style={{ textDecoration: 'underline', fontWeight: 'bold' }}>View / Swap</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="sofast-display-empty-state">
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7f9db9" strokeWidth="1.5">
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="M21 15l-5-5L5 21" />
                      </svg>
                      <span className="empty-title">Customer Item Photo Display</span>
                      <span className="empty-subtitle">
                        Select an item from the catalog or invoice to view photo and details for the customer
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM FULL-WIDTH MAIN INVOICE GRID OR RETURN MODE GRID */}
          {isReturnMode ? (
            <div className="sofast-bottom-grid-container sofast-return-mode-grid">
              {/* Return Mode Banner Bar */}
              <div className="sofast-return-mode-banner">
                <div className="sofast-return-banner-left">
                  <span className="sofast-return-tag">↩ INVOICE RETURN MODE</span>
                  <span className="sofast-return-inv-title">
                    Invoice: <strong>#{invoiceHeader.invoiceNumber || invoiceHeader.no}</strong>
                    {invoiceHeader.customerName && ` — ${invoiceHeader.customerName}`}
                  </span>
                  {lastReturnNumber && (
                    <span className="sofast-last-return-badge">
                      Last Return: <strong>{lastReturnNumber}</strong>
                    </span>
                  )}
                </div>
                <div className="sofast-return-banner-right" style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="sofast-action-pill-btn"
                    onClick={handleReturnAllItems}
                    style={{ background: '#0284c7', color: '#fff', border: '1px solid #0369a1', padding: '3px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold' }}
                    title="Return maximum available quantities for all items"
                  >
                    ↩ Return All Items
                  </button>
                  <button
                    type="button"
                    className="sofast-action-pill-btn"
                    onClick={handleClearReturnQuantities}
                    style={{ background: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', padding: '3px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                    title="Clear entered return quantities"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="sofast-exit-return-btn"
                    onClick={handleExitReturnMode}
                    title="Exit Return Mode and switch back to normal sales invoice (Esc)"
                  >
                    ✕ Exit Return Mode
                  </button>
                </div>
              </div>

              <table className="sofast-grid-table sofast-return-grid-table">
                <thead>
                  <tr>
                    <th style={{ width: '110px' }}>SKU (Item Code)</th>
                    <th style={{ minWidth: '240px' }}>Item Name (Description)</th>
                    <th style={{ width: '90px', textAlign: 'right' }}>Unit Price</th>
                    <th style={{ width: '90px', textAlign: 'right' }}>Purchased Qty</th>
                    <th style={{ width: '90px', textAlign: 'right' }}>Previously Returned</th>
                    <th style={{ width: '95px', textAlign: 'right' }}>Remaining Returnable</th>
                    <th style={{ width: '90px', textAlign: 'center' }}>Return Quantity</th>
                    <th style={{ width: '70px', textAlign: 'center' }}>Discount</th>
                    <th style={{ width: '100px', textAlign: 'right' }}>Refund Value</th>
                  </tr>
                </thead>
                <tbody>
                  {returnItems.length === 0 ? (
                    Array.from({ length: 6 }).map((_, emptyIdx) => (
                      <tr key={`empty-${emptyIdx}`} className="empty-grid-row">
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                      </tr>
                    ))
                  ) : (
                    returnItems.map((item, index) => {
                      const isSelected = selectedReturnItemIndex === index;
                      const hasQty = Number(item.returnQuantity) > 0;
                      const isFullyReturned = item.availableReturnQuantity === 0;

                      return (
                        <tr
                          key={item.itemCode || index}
                          className={`${isSelected ? 'selected-row' : ''} ${hasQty ? 'return-item-active-row' : ''} ${isFullyReturned ? 'return-item-fully-returned' : ''}`}
                          onClick={() => {
                            setSelectedReturnItemIndex(index);
                            returnQtyInputsRef.current[index]?.focus();
                          }}
                        >
                          <td className="sofast-cell-code" style={{ fontWeight: 'bold' }}>{item.itemCode}</td>
                          <td>{item.description}</td>
                          <td style={{ textAlign: 'right' }}>{item.originalSoldQuantity}</td>
                          <td style={{ textAlign: 'right', color: item.previouslyReturnedQuantity > 0 ? '#b91c1c' : '#555' }}>
                            {item.previouslyReturnedQuantity}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: item.availableReturnQuantity > 0 ? '#15803d' : '#888' }}>
                            {item.availableReturnQuantity}
                          </td>
                          <td style={{ textAlign: 'center', padding: '2px 4px' }}>
                            <input
                              ref={(el) => (returnQtyInputsRef.current[index] = el)}
                              type="number"
                              min="0"
                              max={item.availableReturnQuantity}
                              step="any"
                              className="sofast-return-table-qty-input"
                              value={item.returnQuantity}
                              disabled={!item.canReturn || isSubmittingReturn}
                              placeholder={item.canReturn ? '0' : '—'}
                              onChange={(e) => handleReturnItemQtyChange(index, e.target.value)}
                              onKeyDown={(e) => handleReturnQtyKeyDown(e, index)}
                              onFocus={() => setSelectedReturnItemIndex(index)}
                            />
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {Number(item.sellingPrice || 0).toFixed(2)}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {item.discountPercentage ? `${item.discountPercentage}%` : (item.discountAmount > 0 ? `${item.discountAmount.toFixed(2)}` : '0%')}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: item.returnValue > 0 ? '#000080' : '#444' }}>
                            {Number(item.returnValue || 0).toFixed(2)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="sofast-bottom-grid-container">
              <table className="sofast-grid-table">
                <thead>
                  <tr>
                    <th style={{ width: '115px' }}>Code</th>
                    <th>Description</th>
                    <th style={{ width: '130px' }}>Location</th>
                    <th style={{ width: '100px', textAlign: 'right' }}>Selling Price</th>
                    <th style={{ width: '75px', textAlign: 'center' }}>Quantity</th>
                    <th style={{ width: '75px', textAlign: 'center' }}>Discount</th>
                    <th style={{ width: '105px', textAlign: 'right' }}>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {lineItems.length === 0 ? (
                    Array.from({ length: 7 }).map((_, emptyIdx) => (
                      <tr key={`empty-${emptyIdx}`} className="empty-grid-row">
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                        <td>&nbsp;</td>
                      </tr>
                    ))
                  ) : (
                    lineItems.map((item, index) => {
                      const itemRate = Number(item.rate !== undefined && item.rate !== '' ? item.rate : (item.sellingPrice || item.price || 0));
                      const itemPrice = Number(item.sellingPrice || item.price || itemRate);
                      const itemQty = Number(item.quantity !== undefined ? item.quantity : 0);
                      const itemVal = Number(item.finalPrice !== undefined ? item.finalPrice : (item.value || 0));
                      const itemLoc = item.isService || item.jobType === 'Labour'
                        ? '-'
                        : (item.location || 'Main Store');
                      const isRet = item.isFullyReturned || (item.returnedQuantity > 0 && itemQty === 0);
                      const isPartRet = item.isPartiallyReturned || (item.returnedQuantity > 0 && itemQty > 0);

                      return (
                        <tr
                          key={index}
                          className={`${selectedLineIndex === index ? 'selected-row' : ''} ${isRet ? 'returned-item-row' : ''}`}
                          style={isRet ? { opacity: 0.65, backgroundColor: '#f9fafb' } : {}}
                          onClick={() => handleRowClick(index)}
                          title={isRet ? 'Item has been fully returned' : 'Click to edit, Double click to remove'}
                          onDoubleClick={(e) => !isRet && handleRemoveLineItem(index, e)}
                        >
                          <td className="sofast-cell-code" style={{ fontWeight: 'bold' }}>{item.code}</td>
                          <td style={{ wordBreak: 'break-word', color: isRet ? '#6b7280' : 'inherit' }}>
                            {item.description}
                            {isRet && (
                              <span style={{ marginLeft: '6px', fontSize: '10px', background: '#fee2e2', color: '#b91c1c', padding: '1px 5px', borderRadius: '3px', fontWeight: 'bold' }}>
                                RETURNED
                              </span>
                            )}
                            {isPartRet && (
                              <span style={{ marginLeft: '6px', fontSize: '10px', background: '#fef3c7', color: '#92400e', padding: '1px 5px', borderRadius: '3px', fontWeight: 'bold' }}>
                                PARTIAL RET ({item.returnedQuantity} ret)
                              </span>
                            )}
                          </td>
                          <td style={{ color: itemLoc === '-' ? '#888' : '#000080', fontWeight: itemLoc !== '-' ? '600' : 'normal' }}>
                            {itemLoc}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            {itemPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 'bold', color: isRet ? '#6b7280' : 'inherit' }}>
                            {itemQty}
                            {item.returnedQuantity > 0 && (
                              <span style={{ display: 'block', fontSize: '10px', color: '#b91c1c', fontWeight: 'normal' }}>
                                (-{item.returnedQuantity})
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {(() => {
                              const gross = itemRate * itemQty;
                              const disc = Math.max(0, parseFloat((gross - itemVal).toFixed(2)));
                              if (disc > 0 && !isRet) {
                                return (
                                  <span>
                                    {item.discountPercentage ? `${item.discountPercentage}% ` : ''}
                                    <span style={{ fontSize: '11px', color: '#b91c1c', fontWeight: 'bold' }}>
                                      (-{disc.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
                                    </span>
                                  </span>
                                );
                              }
                              return item.discountPercentage ? `${item.discountPercentage}%` : (item.discountAmount > 0 ? Number(item.discountAmount).toFixed(2) : '0%');
                            })()}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 'bold', color: selectedLineIndex === index ? '#ffffff' : (isRet ? '#9ca3af' : '#000080') }}>
                            {itemVal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                  {/* Visual grid filler rows */}
                  {lineItems.length > 0 && Array.from({ length: Math.max(0, 6 - lineItems.length) }).map((_, emptyIdx) => (
                    <tr key={`empty-fill-${emptyIdx}`} className="empty-grid-row">
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                      <td>&nbsp;</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* BOTTOM ACTIONS BAR & SUMMARY TOTALS */}
          {isReturnMode ? (
            <div className="sofast-bottom-action-bar sofast-return-action-bar">
              <div className="sofast-bottom-buttons-group">
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-new"
                  onClick={() => handleNew(false)}
                  title="Start a new normal invoice (F2)"
                >
                  New (F2)
                </button>
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-return-confirm"
                  onClick={handleConfirmAndProcessReturn}
                  disabled={isSubmittingReturn || returnItems.every((it) => !Number(it.returnQuantity))}
                  title="Confirm and process return for selected items (Enter)"
                >
                  {isSubmittingReturn ? 'Processing...' : 'Confirm Return (Enter)'}
                </button>
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-exit-return"
                  onClick={handleExitReturnMode}
                  title="Exit Return Mode without processing"
                >
                  Exit Return Mode
                </button>
                {lastProcessedReturn && (
                  <>
                    <button
                      type="button"
                      className="sofast-bottom-btn sofast-btn-reprint-return"
                      onClick={() => handlePrintReturnBill()}
                      title="Reprint the Return Bill for this invoice without modifying records"
                    >
                      🖨 Reprint Return Bill
                    </button>
                    <button
                      type="button"
                      className="sofast-bottom-btn sofast-btn-print-customer"
                      onClick={handlePrintUpdatedCustomerBill}
                      title="Print updated customer bill showing remaining items"
                    >
                      🖨️ Print Customer Bill
                    </button>
                  </>
                )}
              </div>

              {/* Quick return summary totals on the right */}
              <div className="sofast-bottom-summary">
                <span className="sofast-bottom-summary-item">
                  <span className="summary-label">Items Selected:</span>
                  <span className="summary-value">
                    {returnItems.filter((it) => Number(it.returnQuantity) > 0).length} of {returnItems.length}
                  </span>
                </span>
                <span className="sofast-bottom-summary-item">
                  <span className="summary-label">Return Qty:</span>
                  <span className="summary-value">
                    {returnItems.reduce((acc, it) => acc + (Number(it.returnQuantity) || 0), 0)}
                  </span>
                </span>
                <span className="sofast-bottom-summary-item grand-total-item">
                  <span className="summary-label">Return Total:</span>
                  <span className="summary-value grand-total-value">
                    Rs. {returnItems.reduce((acc, it) => acc + (Number(it.returnValue) || 0), 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </span>
              </div>
            </div>
          ) : (
            <div className="sofast-bottom-action-bar">
              <div className="sofast-bottom-buttons-group">
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-new"
                  onClick={() => handleNew(false)}
                  title="Start a new invoice (clears unsaved items with confirmation)"
                >
                  New
                </button>
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-save"
                  onClick={handleSaveAndPrint}
                  disabled={loading}
                  title="Save invoice to database, update stock, and print bill (Enter / Click)"
                >
                  Save
                </button>
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-print"
                  onClick={() => handlePrint()}
                  disabled={loading || lineItems.length === 0}
                  title="Print or Reprint Bill (F3)"
                >
                  🖨️ Print (F3)
                </button>
                <button
                  type="button"
                  className="sofast-bottom-btn sofast-btn-delete"
                  onClick={handleDeleteInvoice}
                  disabled={loading}
                  title="Delete or cancel invoice and restore stock"
                >
                  Delete
                </button>
              </div>

              {/* Quick summary totals on the right of the bottom bar */}
              <div className="sofast-bottom-summary">
                <span
                  className="sofast-bottom-summary-item"
                  title={
                    lineItems.some((li) => li.jobType === 'Labour' || li.isService)
                      ? `${lineItems.filter((li) => li.jobType !== 'Labour' && !li.isService).length} Stock, ${lineItems.filter((li) => li.jobType === 'Labour' || li.isService).length} Service`
                      : `${lineItems.length} Items`
                  }
                >
                  <span className="summary-label">Items:</span>
                  <span className="summary-value">
                    {lineItems.length}
                    {lineItems.some((li) => li.jobType === 'Labour' || li.isService) && (
                      <span style={{ fontSize: '11px', fontWeight: 'normal', color: '#555', marginLeft: '4px' }}>
                        ({lineItems.filter((li) => li.jobType !== 'Labour' && !li.isService).length} stock, {lineItems.filter((li) => li.jobType === 'Labour' || li.isService).length} service)
                      </span>
                    )}
                  </span>
                </span>
                <span className="sofast-bottom-summary-item">
                  <span className="summary-label">Sub Total:</span>
                  <span className="summary-value">{invoiceSubTotal.toFixed(2)}</span>
                </span>
                {specialDiscVal > 0 && (
                  <span className="sofast-bottom-summary-item">
                    <span className="summary-label">Discount:</span>
                    <span className="summary-value">{specialDiscVal.toFixed(2)}</span>
                  </span>
                )}
                <span className="sofast-bottom-summary-item grand-total-item">
                  <span className="summary-label">Net Total:</span>
                  <span className="summary-value grand-total-value">
                    {totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Lookup Modal (Customer / Item) */}
      {lookupModal.isOpen && (
        <div className="invoice-modal-overlay">
          <div className="invoice-modal-window">
            <div className="invoice-modal-titlebar">
              <span>{lookupModal.title}</span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '24px', height: '20px' }}
                onClick={() => setLookupModal({ isOpen: false, type: null, title: '', search: '' })}
              >
                &#x2715;
              </button>
            </div>
            <div className="invoice-modal-body">
              <input
                type="text"
                className="invoice-input"
                style={{ width: '100%', padding: '4px 8px' }}
                placeholder={
                  lookupModal.type === 'item'
                    ? "Type to search by code, description, category, barcode..."
                    : lookupModal.type === 'invoice'
                    ? "Type to search by invoice number, customer name, date..."
                    : "Type to filter..."
                }
                autoFocus
                value={lookupModal.search}
                onChange={(e) => {
                  setLookupModal({ ...lookupModal, search: e.target.value });
                  setLookupPage(1);
                }}
              />

              <div style={{ fontSize: '11px', color: '#000080', fontWeight: 'bold', margin: '4px 2px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>
                  {lookupModal.type === 'item'
                    ? `Showing ${pagedItems.length} of ${filteredItems.length} matching items (Total: ${itemsList.length} items in Item Master)`
                    : lookupModal.type === 'invoice'
                    ? `Showing ${filteredInvoices.length} invoices (Total: ${invoicesList.length} invoices)`
                    : `Showing ${filteredCustomers.length} customers (Total: ${customersList.length} customers)`}
                </span>
                {lookupModal.type === 'item' && totalLookupPages > 1 && (
                  <span style={{ fontSize: '11px', color: '#555' }}>
                    Page {lookupPage} of {totalLookupPages}
                  </span>
                )}
              </div>

              <div style={{ maxHeight: '350px', overflowY: 'auto' }}>
                {lookupModal.type === 'customer' ? (
                  <table className="invoice-lookup-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                        <th style={{ width: '90px' }}>Code</th>
                        <th>Customer Name</th>
                        <th style={{ width: '160px' }}>Address</th>
                        <th style={{ width: '100px' }}>Phone</th>
                        <th style={{ width: '60px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan="6" style={{ textAlign: 'center', padding: '12px', color: '#666' }}>
                            No customers found matching "{lookupModal.search}"
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((c, idx) => (
                          <tr key={c._id || c.code} onClick={() => handleSelectCustomerFromLookup(c)}>
                            <td style={{ textAlign: 'center', color: '#666' }}>{idx + 1}</td>
                            <td style={{ fontWeight: 'bold', color: '#000080' }}>{c.code || c.customerCode}</td>
                            <td style={{ fontWeight: '600' }}>{c.name}</td>
                            <td>{c.address || '-'}</td>
                            <td>{c.telephone || c.telephone1 || '-'}</td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="invoice-btn-classic"
                                style={{ height: '20px', minWidth: '45px', padding: '0 4px', fontSize: '11px' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectCustomerFromLookup(c);
                                }}
                              >
                                Select
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : lookupModal.type === 'invoice' ? (
                  <table className="invoice-lookup-table">
                    <thead>
                      <tr>
                        <th style={{ width: '35px', textAlign: 'center' }}>#</th>
                        <th style={{ width: '110px' }}>Invoice No</th>
                        <th style={{ width: '90px' }}>Date</th>
                        <th>Customer</th>
                        <th style={{ width: '90px', textAlign: 'center' }}>Method</th>
                        <th style={{ width: '85px', textAlign: 'right' }}>Total</th>
                        <th style={{ width: '80px', textAlign: 'right' }}>Due</th>
                        <th style={{ width: '55px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredInvoices.length === 0 ? (
                        <tr>
                          <td colSpan="8" style={{ textAlign: 'center', padding: '16px', color: '#666' }}>
                            No invoices found matching "{lookupModal.search}"
                          </td>
                        </tr>
                      ) : (
                        filteredInvoices.map((inv, idx) => (
                          <tr key={inv._id || inv.invoiceNumber} onClick={() => handleSelectInvoiceFromLookup(inv)}>
                            <td style={{ textAlign: 'center', color: '#666' }}>{idx + 1}</td>
                            <td style={{ fontWeight: 'bold', color: '#000080' }}>{inv.invoiceNumber || inv.no}</td>
                            <td>{inv.date ? new Date(inv.date).toISOString().split('T')[0] : '-'}</td>
                            <td style={{ fontWeight: '600' }}>{inv.customerName || 'Walk In Customer'}</td>
                            <td style={{ textAlign: 'center' }}>
                              <span style={{
                                padding: '1px 6px',
                                borderRadius: '3px',
                                fontSize: '10px',
                                fontWeight: 'bold',
                                background: inv.paymentMethod === 'Credit' ? '#fef3c7' : '#e0f2fe',
                                color: inv.paymentMethod === 'Credit' ? '#92400e' : '#0369a1'
                              }}>
                                {inv.paymentMethod || inv.paidBy || 'Cash'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right', fontWeight: 'bold' }}>
                              {Number(inv.totalAmount || inv.total || 0).toFixed(2)}
                            </td>
                            <td style={{ textAlign: 'right', color: Number(inv.dueAmount || 0) > 0 ? '#b91c1c' : '#15803d', fontWeight: 'bold' }}>
                              {Number(inv.dueAmount || 0).toFixed(2)}
                            </td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="invoice-btn-classic"
                                style={{ height: '20px', minWidth: '45px', padding: '0 4px', fontSize: '11px' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectInvoiceFromLookup(inv);
                                }}
                              >
                                Select
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="invoice-lookup-table">
                    <thead>
                      <tr>
                        <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                        <th style={{ width: '100px' }}>Code</th>
                        <th>Description</th>
                        <th style={{ width: '95px' }}>Category</th>
                        <th style={{ width: '85px', textAlign: 'right' }}>Price</th>
                        <th style={{ width: '85px', textAlign: 'right' }}>Cost</th>
                        <th style={{ width: '65px', textAlign: 'center' }}>Stock</th>
                        <th style={{ width: '60px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredItems.length === 0 ? (
                        <tr>
                          <td colSpan="8" style={{ textAlign: 'center', padding: '16px', color: '#666' }}>
                            No items found matching "{lookupModal.search}"
                          </td>
                        </tr>
                      ) : (
                        pagedItems.map((i, idx) => (
                          <tr key={i._id || i.code} onClick={() => handleSelectItemFromLookup(i)}>
                            <td style={{ textAlign: 'center', color: '#666' }}>
                              {(lookupPage - 1) * ITEMS_PER_PAGE + idx + 1}
                            </td>
                            <td style={{ fontWeight: 'bold', color: '#000080' }}>{i.code}</td>
                            <td>{i.description}</td>
                            <td>{i.category || '-'}</td>
                            <td style={{ textAlign: 'right' }}>
                              {Number(i.finalSellingPrice || i.sellingPrice || 0).toFixed(2)}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {Number(i.lastGrnPrice || i.averageCost || 0).toFixed(2)}
                            </td>
                            <td style={{ textAlign: 'center', fontWeight: 'bold' }}>{i.quantity || 0}</td>
                            <td style={{ textAlign: 'center' }}>
                              <button
                                type="button"
                                className="invoice-btn-classic"
                                style={{ height: '20px', minWidth: '45px', padding: '0 4px', fontSize: '11px' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectItemFromLookup(i);
                                }}
                              >
                                Select
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
            <div className="invoice-modal-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                {lookupModal.type === 'item' && totalLookupPages > 1 && (
                  <>
                    <button
                      type="button"
                      className="invoice-btn-classic"
                      disabled={lookupPage <= 1}
                      onClick={() => setLookupPage((p) => Math.max(1, p - 1))}
                      style={{ padding: '2px 8px', fontSize: '11px' }}
                    >
                      ◀ Previous
                    </button>
                    <span style={{ fontSize: '11px', color: '#333' }}>
                      Page <strong>{lookupPage}</strong> of <strong>{totalLookupPages}</strong>
                    </span>
                    <button
                      type="button"
                      className="invoice-btn-classic"
                      disabled={lookupPage >= totalLookupPages}
                      onClick={() => setLookupPage((p) => Math.min(totalLookupPages, p + 1))}
                      style={{ padding: '2px 8px', fontSize: '11px' }}
                    >
                      Next ▶
                    </button>
                  </>
                )}
              </div>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={() => setLookupModal({ isOpen: false, type: null, title: '', search: '' })}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Note Modal */}
      {noteModalOpen && (
        <div className="invoice-modal-overlay" onClick={handleCloseNoteModal}>
          <div
            className="invoice-modal-window"
            style={{ width: '640px', maxWidth: '96vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="invoice-modal-titlebar">
              <span>Invoice Note</span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '24px', height: '20px' }}
                onClick={handleCloseNoteModal}
                title="Close dialog"
              >
                &#x2715;
              </button>
            </div>

            <div className="invoice-modal-body" style={{ padding: '16px', gap: '12px' }}>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #7f9db9',
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  fontSize: '13px',
                }}
              >
                {/* Customer Name */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 600, color: '#000080' }}>Customer Name:</span>
                  <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#000000' }}>
                    {invoiceHeader.customerName || 'Walk In Customer'}
                    {invoiceHeader.customerCode ? ` (${invoiceHeader.customerCode})` : ''}
                  </span>
                </div>

                {/* Invoice Number */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 600, color: '#000080' }}>Invoice Number:</span>
                  <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#005bb7' }}>
                    {invoiceHeader.invoiceNumber || 'Draft (New Invoice)'}
                  </span>
                </div>

                {/* Note / Customer Details */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
                  <label htmlFor="invoice-note-textarea" style={{ fontWeight: 600, color: '#000080', fontSize: '13px' }}>
                    Note / Customer Details:
                  </label>
                  <textarea
                    id="invoice-note-textarea"
                    ref={noteTextareaRef}
                    rows={10}
                    className="invoice-input"
                    style={{
                      width: '100%',
                      minHeight: '220px',
                      padding: '8px 10px',
                      fontSize: '13px',
                      lineHeight: 1.5,
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      boxSizing: 'border-box',
                    }}
                    placeholder="Enter delivery instructions, special requests, or customer details..."
                    value={noteInputText}
                    onChange={(e) => setNoteInputText(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>

              <div style={{ fontSize: '11px', color: '#555555', fontStyle: 'italic', lineHeight: 1.3 }}>
                * This note is associated with this specific invoice and does not affect inventory stock, prices, or Customer Master records.
              </div>
            </div>

            <div className="invoice-modal-footer">
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleClearNoteModal}
                style={{ minWidth: '70px', height: '26px' }}
                title="Clear note text"
              >
                Clear
              </button>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleCloseNoteModal}
                style={{ minWidth: '70px', height: '26px' }}
                title="Cancel without saving"
              >
                Cancel
              </button>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleSaveNoteModal}
                disabled={savingNote}
                style={{ fontWeight: 'bold', minWidth: '95px', height: '26px' }}
                title="Save note to invoice"
              >
                {savingNote ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Calculate Discount Modal (Common Discount for All Eligible Items) */}
      {discountModalOpen && (
        <div className="invoice-modal-overlay" onClick={handleCloseDiscountModal}>
          <div
            className="invoice-modal-window"
            style={{ width: '420px', maxWidth: '95vw' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="invoice-modal-titlebar">
              <span>Calculate Discount</span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '24px', height: '20px' }}
                onClick={handleCloseDiscountModal}
                title="Close dialog"
              >
                &#x2715;
              </button>
            </div>
            <div className="invoice-modal-body" style={{ padding: '14px', gap: '10px' }}>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #7f9db9',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  fontSize: '12px',
                }}
              >
                {/* Current Invoice Subtotal */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 600, color: '#000080' }}>Current Invoice Subtotal:</span>
                  <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#000000' }}>
                    Rs. {discountCalculationSummary.eligibleGrossSubTotal.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {/* Discount Percentage Input */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="discount-pct-input" style={{ fontWeight: 600, color: '#000080' }}>
                    Discount Percentage (%):
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <input
                      id="discount-pct-input"
                      ref={discountInputRef}
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={discountInputPercentage}
                      onChange={(e) => handleDiscountPercentageInputChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleApplyDiscountModal();
                        if (e.key === 'Escape') handleCloseDiscountModal();
                      }}
                      className="invoice-input"
                      style={{
                        width: '90px',
                        textAlign: 'right',
                        padding: '3px 6px',
                        fontWeight: 'bold',
                        borderColor: discountInputError ? '#d32f2f' : '#7f9db9',
                      }}
                      placeholder="0.00"
                      autoFocus
                    />
                    <span style={{ fontWeight: 'bold' }}>%</span>
                  </div>
                </div>

                {/* Validation Error Message */}
                {discountInputError && (
                  <div style={{ color: '#d32f2f', fontSize: '11px', textAlign: 'right', marginTop: '-4px' }}>
                    {discountInputError}
                  </div>
                )}

                {/* Calculated Discount Amount */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px dashed #cccccc',
                    paddingTop: '8px',
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#8b0000' }}>Calculated Discount Amount:</span>
                  <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#8b0000' }}>
                    - Rs. {discountCalculationSummary.calculatedDiscountAmount.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {/* New Net Total */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '2px solid #005bb7',
                    paddingTop: '8px',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '13px', color: '#000080' }}>New Net Total:</span>
                  <span style={{ fontWeight: 800, fontSize: '14px', color: '#005bb7' }}>
                    Rs. {discountCalculationSummary.newNetTotal.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
              </div>

              {/* Informative notice */}
              <div style={{ fontSize: '11px', color: '#555555', fontStyle: 'italic', lineHeight: 1.3 }}>
                * Applies to {discountCalculationSummary.eligibleCount} eligible item{discountCalculationSummary.eligibleCount === 1 ? '' : 's'}, replacing previous individual discounts.
                {discountCalculationSummary.nonEligibleCount > 0 && ` (${discountCalculationSummary.nonEligibleCount} Labour/delivery charge line excluded)`}
              </div>
            </div>

            <div className="invoice-modal-footer">
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleClearDiscountModal}
                title="Clear discount percentage"
              >
                Clear
              </button>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleCloseDiscountModal}
                title="Cancel and close dialog"
              >
                Cancel
              </button>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={handleApplyDiscountModal}
                style={{ fontWeight: 'bold' }}
                title="Apply discount percentage to all eligible invoice items"
              >
                Apply Discount
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Receipt / Cash Invoice / Return Bill Preview Modal */}
      {previewModalOpen && (
        <div className="invoice-modal-overlay">
          <div
            className="invoice-modal-window"
            style={{
              width: isReturnPrintMode || printFormat === '80mm' ? '410px' : '860px',
              maxWidth: '98vw',
              transition: 'width 0.2s ease',
            }}
          >
            <div className="invoice-modal-titlebar">
              <span>
                {isReturnPrintMode
                  ? `Return Bill Preview — Original Invoice #${lastProcessedReturn?.originalInvoiceNumber || '-'}`
                  : `${printFormat === 'a4' ? 'A4 Cash Invoice Preview' : '80mm Thermal Receipt Preview'} - Invoice #${invoiceHeader.invoiceNumber || '-'}`}
              </span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '24px', height: '20px' }}
                onClick={() => {
                  setPreviewModalOpen(false);
                  setIsReturnPrintMode(false);
                }}
              >
                &#x2715;
              </button>
            </div>

            {/* Print Format Selector (80mm vs A4) */}
            {!isReturnPrintMode && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 12px',
                  background: '#ece9d8',
                  borderBottom: '1px solid #7f9db9',
                }}
              >
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#002D62' }}>Print Format:</span>
                <button
                  type="button"
                  className="invoice-btn-classic"
                  style={{
                    padding: '3px 12px',
                    fontWeight: printFormat === '80mm' ? 'bold' : 'normal',
                    backgroundColor: printFormat === '80mm' ? '#002D62' : '#ece9d8',
                    color: printFormat === '80mm' ? '#ffffff' : '#000000',
                  }}
                  onClick={() => {
                    setPrintFormat('80mm');
                    localStorage.setItem('sofast_print_format', '80mm');
                  }}
                  title="Switch to 80mm compact thermal receipt format"
                >
                  🖨️ 80mm Thermal Receipt
                </button>
                <button
                  type="button"
                  className="invoice-btn-classic"
                  style={{
                    padding: '3px 12px',
                    fontWeight: printFormat === 'a4' ? 'bold' : 'normal',
                    backgroundColor: printFormat === 'a4' ? '#002D62' : '#ece9d8',
                    color: printFormat === 'a4' ? '#ffffff' : '#000000',
                  }}
                  onClick={() => {
                    setPrintFormat('a4');
                    localStorage.setItem('sofast_print_format', 'a4');
                  }}
                  title="Switch to full A4 Cash Invoice layout"
                >
                  📄 A4 Cash Invoice
                </button>
              </div>
            )}

            <div
              className="invoice-modal-body"
              style={{
                background: '#808080',
                display: 'flex',
                justifyContent: 'center',
                padding: '12px',
                maxHeight: '75vh',
                overflowY: 'auto',
              }}
            >
              {isReturnPrintMode && lastProcessedReturn
                ? renderReturnThermalReceiptContent()
                : printFormat === 'a4'
                  ? renderA4CashInvoiceContent()
                  : renderThermalReceiptContent()}
            </div>

            <div className="invoice-modal-footer">
              <button
                type="button"
                className="invoice-btn-classic"
                style={{ fontWeight: 'bold' }}
                onClick={isReturnPrintMode ? () => handlePrintReturnBill() : () => handlePrint(printFormat)}
              >
                {isReturnPrintMode
                  ? 'Print Return Bill'
                  : `Print ${printFormat === 'a4' ? 'A4 Cash Invoice' : '80mm Receipt'}`}
              </button>
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={() => {
                  setPreviewModalOpen(false);
                  setIsReturnPrintMode(false);
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-size Product Image Modal for Customer Preview */}
      {isImageModalOpen && activePreviewItem?.image && (
        <div className="invoice-modal-overlay" onClick={() => setIsImageModalOpen(false)}>
          <div
            className="invoice-modal-window sofast-img-preview-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '560px', maxWidth: '95vw' }}
          >
            <div className="invoice-modal-titlebar">
              <span>📷 Product Photo - {activePreviewItem.code} ({activePreviewItem.description})</span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '26px', height: '22px' }}
                onClick={() => setIsImageModalOpen(false)}
              >
                &#x2715;
              </button>
            </div>
            <div className="sofast-modal-img-body">
              <img
                src={activePreviewItem.image}
                alt={activePreviewItem.description}
                className="sofast-modal-full-img"
              />
              <div className="sofast-modal-img-footer-details">
                <div className="sofast-modal-code-desc">
                  <span className="sofast-modal-code">{activePreviewItem.code}</span>
                  <span className="sofast-modal-desc">{activePreviewItem.description}</span>
                </div>
                <div className="sofast-modal-price-stock">
                  <span className="sofast-modal-price">
                    Price: Rs. {Number(activePreviewItem.sellingPrice || activePreviewItem.finalSellingPrice || activePreviewItem.price || 0).toFixed(2)}
                  </span>
                  <span className="sofast-modal-stock">
                    Available Stock: {activePreviewItem.quantity !== undefined ? activePreviewItem.quantity : (activePreviewItem.stockInHand || '0')}
                  </span>
                </div>
              </div>
            </div>
            <div className="invoice-modal-footer">
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={() => setIsImageModalOpen(false)}
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alternative Products Modal */}
      {altModalOpen && (
        <div className="invoice-modal-overlay" onClick={() => setAltModalOpen(false)}>
          <div
            className="invoice-modal-window"
            onClick={(e) => e.stopPropagation()}
            style={{ width: '740px', maxWidth: '96vw' }}
          >
            <div className="invoice-modal-titlebar">
              <span>🔄 Alternative Products for Item #{itemEntry.code || '-'}</span>
              <button
                type="button"
                className="control-btn close"
                style={{ width: '24px', height: '20px' }}
                onClick={() => setAltModalOpen(false)}
              >
                &#x2715;
              </button>
            </div>
            <div className="invoice-modal-body" style={{ padding: '12px', background: '#ece9d8' }}>
              {/* Header Box: Current Item details */}
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #7f9db9',
                  padding: '8px 12px',
                  marginBottom: '10px',
                  fontSize: '12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong>Current Item:</strong>{' '}
                  <span style={{ color: '#000080', fontWeight: 'bold' }}>{itemEntry.code}</span>
                  {itemEntry.description && ` — ${itemEntry.description}`}
                  <div style={{ fontSize: '11px', color: '#555', marginTop: '2px' }}>
                    Location: <strong>{itemEntry.location || 'Main Store'}</strong> | Available Stock:{' '}
                    <span style={{ color: Number(itemEntry.availableQty || 0) > 0 ? '#008000' : '#cc0000', fontWeight: 'bold' }}>
                      {itemEntry.availableQty !== undefined && itemEntry.availableQty !== '' ? itemEntry.availableQty : 0}
                    </span>
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    className="invoice-btn-classic"
                    style={{ fontSize: '11px', padding: '3px 8px' }}
                    onClick={() => {
                      setAltModalOpen(false);
                      navigate('/alternative-product');
                    }}
                    title="Manage alternative product relationships in Master Files"
                  >
                    Manage Alternatives
                  </button>
                </div>
              </div>

              {/* Search Filter input */}
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px', gap: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 'bold', color: '#000080' }}>Search:</span>
                <input
                  type="text"
                  className="sofast-input"
                  style={{ flex: 1, padding: '3px 6px' }}
                  placeholder="Filter alternatives by code, description, or location..."
                  value={altSearchQuery}
                  onChange={(e) => setAltSearchQuery(e.target.value)}
                  autoFocus
                />
                {altSearchQuery && (
                  <button
                    type="button"
                    className="sofast-btn"
                    style={{ padding: '2px 8px', fontSize: '11px' }}
                    onClick={() => setAltSearchQuery('')}
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Table of Alternatives */}
              <div
                style={{
                  maxHeight: '280px',
                  overflowY: 'auto',
                  border: '1px solid #7f9db9',
                  background: '#ffffff',
                }}
              >
                <table className="sofast-classic-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr style={{ background: '#005bb7', color: '#ffffff', position: 'sticky', top: 0, zIndex: 1 }}>
                      <th style={{ padding: '5px 8px', textAlign: 'left', border: '1px solid #004488' }}>Item Code</th>
                      <th style={{ padding: '5px 8px', textAlign: 'left', border: '1px solid #004488' }}>Item Description</th>
                      <th style={{ padding: '5px 8px', textAlign: 'right', border: '1px solid #004488', width: '125px' }}>Available Quantity</th>
                      <th style={{ padding: '5px 8px', textAlign: 'right', border: '1px solid #004488', width: '110px' }}>Selling Price</th>
                      <th style={{ padding: '5px 8px', textAlign: 'left', border: '1px solid #004488', width: '110px' }}>Location</th>
                      <th style={{ padding: '5px 8px', textAlign: 'center', border: '1px solid #004488', width: '100px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAltProducts.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: '#666', fontStyle: 'italic', fontSize: '13px' }}>
                          No alternative items available.
                        </td>
                      </tr>
                    ) : (
                      filteredAltProducts.map((alt, idx) => {
                        const stockNum = Number(alt.stock !== undefined ? alt.stock : (alt.quantity || 0));
                        const hasStock = stockNum > 0;
                        const isHighlighted = altHighlightedIndex === idx;
                        return (
                          <tr
                            key={alt.code}
                            style={{
                              borderBottom: '1px solid #dcdcdc',
                              background: isHighlighted ? '#e0efff' : (hasStock ? '#f9fff9' : '#fff9f9'),
                              cursor: 'pointer',
                            }}
                            onClick={() => setAltHighlightedIndex(idx)}
                            onDoubleClick={() => handleSelectAlternativeProduct(alt)}
                          >
                            <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#000080' }}>{alt.code}</td>
                            <td style={{ padding: '5px 8px' }}>{alt.description}</td>
                            <td
                              style={{
                                padding: '5px 8px',
                                textAlign: 'right',
                                fontWeight: 'bold',
                                color: hasStock ? '#008000' : '#cc0000',
                              }}
                            >
                              {stockNum}
                            </td>
                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: 'bold' }}>
                              {Number(alt.price || alt.sellingPrice || 0).toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </td>
                            <td style={{ padding: '5px 8px', color: '#555' }}>{alt.location || 'Main Store'}</td>
                            <td style={{ padding: '3px 8px', textAlign: 'center' }}>
                              <button
                                type="button"
                                className="invoice-btn-classic"
                                style={{
                                  padding: '2px 8px',
                                  fontSize: '11px',
                                  fontWeight: 'bold',
                                  backgroundColor: hasStock ? '#0055ea' : '#777777',
                                  color: '#ffffff',
                                }}
                                onClick={() => handleSelectAlternativeProduct(alt)}
                                title={hasStock ? 'Select this alternative item' : 'Select this item (0 stock)'}
                              >
                                {altModalTargetIndex >= 0 ? 'Replace Line' : 'Select'}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="invoice-modal-footer">
              <button
                type="button"
                className="invoice-btn-classic"
                onClick={() => setAltModalOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DEDICATED MANUAL INVOICE MODAL DIALOG */}
      {manualInvoiceModalOpen && (
        <ErrorBoundary
          title="Manual Invoice Form Error"
          onReset={() => setManualInvoiceModalOpen(false)}
        >
          <ManualInvoice
            isModal={true}
            onClose={() => setManualInvoiceModalOpen(false)}
            onInvoiceSaved={(savedDoc) => {
              showNotification(
                `Manual Invoice '${savedDoc?.invoiceNumber || ''}' saved successfully!`,
                'success'
              );
            }}
          />
        </ErrorBoundary>
      )}

      {/* DEDICATED PRINT AREA FOR 80MM THERMAL RECEIPT */}
      <div id="thermal-receipt-print-area">
        {isReturnPrintMode && lastProcessedReturn
          ? renderReturnThermalReceiptContent()
          : renderThermalReceiptContent()}
      </div>

      {/* DEDICATED PRINT AREA FOR A4 CASH INVOICE */}
      <div id="a4-invoice-print-area">
        {renderA4CashInvoiceContent()}
      </div>
    </div>
  );
}

export default Invoice;
