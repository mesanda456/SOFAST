import mongoose from 'mongoose';

/**
 * Return Line Item Sub-schema
 * Captures item-level details of returned goods from a sales invoice
 */
const returnItemSchema = new mongoose.Schema(
  {
    itemCode: {
      type: String,
      required: [true, 'Item code / SKU is required'],
      trim: true,
      index: true,
    },
    sku: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    itemName: {
      type: String,
      trim: true,
      default: '',
    },
    unitPrice: {
      type: Number,
      required: true,
      default: 0,
    },
    purchasedQuantity: {
      type: Number,
      required: true,
      min: [0, 'Purchased quantity cannot be negative'],
    },
    previouslyReturnedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Previously returned quantity cannot be negative'],
    },
    returnQuantity: {
      type: Number,
      required: [true, 'Return quantity is required'],
      min: [0.001, 'Return quantity must be greater than zero'],
    },
    discountPercentage: {
      type: Number,
      default: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
    },
    effectiveUnitPrice: {
      type: Number,
      default: 0,
    },
    refundAmount: {
      type: Number,
      required: true,
      default: 0,
    },
    lineTotal: {
      type: Number,
      default: 0,
    },
    itemCondition: {
      type: String,
      enum: ['GOOD', 'DAMAGED', 'DEFECTIVE'],
      default: 'GOOD',
    },
    location: {
      type: String,
      trim: true,
      default: 'Main Store',
    },
  },
  { _id: true }
);

/**
 * Invoice Return Schema
 * Stores complete audit trail of customer sales returns / return receipts / credit notes.
 * Mapped to collection 'invoice_returns'.
 */
const invoiceReturnSchema = new mongoose.Schema(
  {
    returnNumber: {
      type: String,
      required: [true, 'Return reference number is required'],
      unique: true,
      trim: true,
      index: true,
    },
    returnId: {
      type: String,
      trim: true,
      index: true,
    },
    no: {
      type: Number,
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    originalInvoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      index: true,
    },
    originalInvoiceNumber: {
      type: String,
      required: [true, 'Original invoice number is required'],
      trim: true,
      index: true,
    },
    originalInvoiceDate: {
      type: Date,
    },
    customerCode: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    customerName: {
      type: String,
      trim: true,
      default: 'Walk-in Customer',
    },
    customerTelephone: {
      type: String,
      trim: true,
      default: '',
    },
    customerAddress: {
      type: String,
      trim: true,
      default: '',
    },
    items: {
      type: [returnItemSchema],
      required: [true, 'Returned line items are required'],
      validate: {
        validator: function (v) {
          return Array.isArray(v) && v.length > 0;
        },
        message: 'A return must include at least one item.',
      },
    },
    totalReturnedItemsCount: {
      type: Number,
      default: 0,
    },
    totalReturnedQuantity: {
      type: Number,
      default: 0,
    },
    totalRefundAmount: {
      type: Number,
      required: [true, 'Total refund amount is required'],
      default: 0,
      min: [0, 'Total refund amount cannot be negative'],
    },
    balanceAdjusted: {
      type: Number,
      default: 0,
    },
    refundPaid: {
      type: Number,
      default: 0,
    },
    paymentMethod: {
      type: String,
      trim: true,
      default: 'Cash',
    },
    processedBy: {
      type: String,
      trim: true,
      default: 'PC004',
      index: true,
    },
    returnReason: {
      type: String,
      trim: true,
      default: 'Customer Return',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['COMPLETED', 'CANCELLED'],
      default: 'COMPLETED',
      index: true,
    },
  },
  {
    timestamps: true,
    collection: 'invoice_returns',
  }
);

// Auto-populate returnId with returnNumber if omitted
invoiceReturnSchema.pre('save', function (next) {
  if (!this.returnId) {
    this.returnId = this.returnNumber;
  }
  if (!this.totalReturnedItemsCount) {
    this.totalReturnedItemsCount = this.items?.length || 0;
  }
  if (!this.totalReturnedQuantity) {
    this.totalReturnedQuantity = (this.items || []).reduce(
      (sum, item) => sum + (Number(item.returnQuantity) || 0),
      0
    );
  }
  next();
});

const InvoiceReturn =
  mongoose.models.InvoiceReturn ||
  mongoose.model('InvoiceReturn', invoiceReturnSchema);

export default InvoiceReturn;

