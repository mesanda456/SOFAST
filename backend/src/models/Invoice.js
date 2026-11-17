import mongoose from 'mongoose';

/**
 * Invoice Line Item Schema
 */
const invoiceLineItemSchema = new mongoose.Schema({
  code: {
    type: String,
    trim: true,
    default: '',
  },
  itemCode: {
    type: String,
    trim: true,
    default: '',
  },
  description: {
    type: String,
    trim: true,
    default: '',
  },
  color: {
    type: String,
    trim: true,
    default: '',
  },
  unit: {
    type: String,
    trim: true,
    default: 'PCS',
  },
  jobType: {
    type: String,
    trim: true,
    default: 'Material',
  },
  type: {
    type: String,
    trim: true,
    default: 'Material',
  },
  isService: {
    type: Boolean,
    default: false,
  },
  location: {
    type: String,
    trim: true,
    default: 'Main Store',
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [0.01, 'Quantity must be greater than 0'],
    default: 1,
  },
  qty: {
    type: Number,
    default: 1,
  },
  masterPack: {
    type: String,
    default: '1',
  },
  rateType: {
    type: String,
    default: 'Retail',
  },
  rate: {
    type: Number,
    default: 0,
  },
  price: {
    type: Number,
    default: 0,
  },
  unitPrice: {
    type: Number,
    default: 0,
  },
  itemCost: {
    type: Number,
    default: 0,
  },
  mpCost: {
    type: Number,
    default: 0,
  },
  discountPercentage: {
    type: Number,
    default: 0,
  },
  discountAmount: {
    type: Number,
    default: 0,
  },
  value: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  balance: {
    type: Number,
    default: 0,
  },
  availableQty: {
    type: Number,
    default: 0,
  },
  finalPrice: {
    type: Number,
    default: 0,
  },
  lastGrn: {
    type: String,
    trim: true,
    default: '',
  },
  lastGrnDate: {
    type: String,
    trim: true,
    default: '',
  },
  returnedQuantity: {
    type: Number,
    default: 0,
    min: 0,
  },
});

/**
 * Invoice Schema
 * Maps to existing 'invoices' collection in MongoDB Atlas 'sofast_pos' database.
 */
const invoiceSchema = new mongoose.Schema(
  {
    no: {
      type: Number,
      index: true,
    },
    invoiceNumber: {
      type: String,
      trim: true,
      unique: true,
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
    },
    customerCode: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    cuscode: {
      type: String,
      trim: true,
      default: '',
    },
    customerName: {
      type: String,
      trim: true,
      default: '',
    },
    cusname: {
      type: String,
      trim: true,
      default: '',
    },
    customerAddress: {
      type: String,
      trim: true,
      default: '',
    },
    customerTelephone: {
      type: String,
      trim: true,
      default: '',
    },
    telephone: {
      type: String,
      trim: true,
      default: '',
    },
    jobType: {
      type: String,
      trim: true,
      default: 'Material',
    },
    jd: {
      type: String,
      trim: true,
      default: 'Invoice',
    },
    isHold: {
      type: Boolean,
      default: false,
    },
    isManualInvoice: {
      type: Boolean,
      default: false,
      index: true,
    },
    invoiceType: {
      type: String,
      trim: true,
      default: 'Standard',
      index: true,
    },
    status: {
      type: String,
      trim: true,
      default: 'completed',
    },
    remark: {
      type: String,
      trim: true,
      default: '',
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
    lineItems: {
      type: [invoiceLineItemSchema],
      default: [],
    },
    subTotal: {
      type: Number,
      default: 0,
    },
    totalDiscount: {
      type: Number,
      default: 0,
    },
    specialDiscount: {
      type: Number,
      default: 0,
    },
    amountToPay: {
      type: Number,
      default: 0,
    },
    netTotal: {
      type: Number,
      default: 0,
    },
    value: {
      type: Number,
      default: 0,
    },
    paymentMethod: {
      type: String,
      trim: true,
      default: 'Cash',
    },
    paidBy: {
      type: String,
      trim: true,
      default: 'Cash',
    },
    customerPaidAmount: {
      type: Number,
      default: 0,
    },
    amountReceived: {
      type: Number,
      default: 0,
    },
    cashReceived: {
      type: Number,
      default: 0,
    },
    chequeNo: {
      type: String,
      trim: true,
      default: '',
    },
    bank: {
      type: String,
      trim: true,
      default: '',
    },
    dateRealized: {
      type: String,
      trim: true,
      default: '',
    },
    balance: {
      type: Number,
      default: 0,
    },
    dueAmount: {
      type: Number,
      default: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
    },
    paymentStatus: {
      type: String,
      trim: true,
      default: 'unpaid',
    },
    isSettled: {
      type: Boolean,
      default: false,
    },
    isStockUpdated: {
      type: Boolean,
      default: false,
    },
    isCompleted: {
      type: Boolean,
      default: true,
    },
    hasReturns: {
      type: Boolean,
      default: false,
      index: true,
    },
    totalReturnedAmount: {
      type: Number,
      default: 0,
    },
    returnReferenceNumbers: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'invoices',
    strict: false,
  }
);

const Invoice = mongoose.models.Invoice || mongoose.model('Invoice', invoiceSchema);

export default Invoice;
