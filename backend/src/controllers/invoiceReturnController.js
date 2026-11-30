import mongoose from 'mongoose';
import Invoice from '../models/Invoice.js';
import Item from '../models/Item.js';
import Customer from '../models/Customer.js';
import InvoiceReturn from '../models/InvoiceReturn.js';
import CustomerDamageReturn from '../models/CustomerDamageReturn.js';
import DamageStockMovement from '../models/DamageStockMovement.js';
import { findItemMasterRecord } from './grnController.js';

/**
 * Helper to compute the next sequential Return Reference Number (e.g. RET-0001)
 */
export const computeNextReturnNumber = async (db) => {
  const docNum = await db.collection('docnumbers').findOne({ docType: 'RET' });

  // Check existing InvoiceReturn records
  const latestReturn = await InvoiceReturn.findOne({ no: { $exists: true, $ne: null } })
    .sort({ no: -1, createdAt: -1 })
    .lean();

  // Also check existing CDR records to avoid number collisions
  const latestCdr = await CustomerDamageReturn.findOne({ no: { $exists: true, $ne: null } })
    .sort({ no: -1, createdAt: -1 })
    .lean();

  const docCurrent = docNum && Number(docNum.currentNumber) ? Number(docNum.currentNumber) : 0;
  const returnCurrent = latestReturn && Number(latestReturn.no) ? Number(latestReturn.no) : 0;
  const cdrCurrent = latestCdr && Number(latestCdr.no) ? Number(latestCdr.no) : 0;

  let nextNo = Math.max(docCurrent, returnCurrent, cdrCurrent) + 1;
  let candidateReturnNumber = `RET-${String(nextNo).padStart(4, '0')}`;

  while (
    (await InvoiceReturn.findOne({ returnNumber: candidateReturnNumber })) ||
    (await CustomerDamageReturn.findOne({ returnNumber: candidateReturnNumber }))
  ) {
    nextNo++;
    candidateReturnNumber = `RET-${String(nextNo).padStart(4, '0')}`;
  }

  // Atomically update docnumbers
  await db.collection('docnumbers').updateOne(
    { docType: 'RET' },
    { $set: { currentNumber: nextNo, prefix: 'RET', padding: 4 } },
    { upsert: true }
  );

  return {
    no: nextNo,
    returnNumber: candidateReturnNumber,
  };
};

/**
 * 1. GET /api/invoices/return-details/:invoiceNumber
 * Retrieves original invoice header and lines enriched with:
 * - purchasedQuantity
 * - previouslyReturnedQuantity (aggregated across InvoiceReturn & CustomerDamageReturn)
 * - availableReturnQuantity (purchased - previouslyReturned)
 * - canReturn (boolean)
 * - current stock in hand from Item master
 * - checks if invoice does not exist or has already been fully returned
 */
export const getInvoiceForReturn = async (req, res, next) => {
  try {
    const { invoiceNumber } = req.params;
    if (!invoiceNumber || !invoiceNumber.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Invoice number is required',
      });
    }

    const cleanInv = invoiceNumber.trim();
    const query = {
      $or: [
        { invoiceNumber: cleanInv },
        { invoiceNumber: new RegExp(`^${cleanInv}$`, 'i') },
      ],
    };

    if (!isNaN(cleanInv)) {
      const numVal = Number(cleanInv);
      query.$or.push({ no: numVal });
      query.$or.push({ invoiceNumber: String(numVal).padStart(4, '0') });
      query.$or.push({ invoiceNumber: `INV-${String(numVal).padStart(4, '0')}` });
    }

    const invoice = await Invoice.findOne(query).lean();
    if (!invoice) {
      return res.status(200).json({
        success: false,
        found: false,
        data: null,
        message: `Invoice '${cleanInv}' does not exist.`,
      });
    }

    if (invoice.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        found: true,
        isCancelled: true,
        message: `Cannot initiate return for cancelled Invoice #${invoice.invoiceNumber || cleanInv}.`,
      });
    }

    if (
      invoice.isManualInvoice ||
      invoice.invoiceType === 'Manual' ||
      String(invoice.invoiceNumber || '').toUpperCase().startsWith('MAN-')
    ) {
      return res.status(400).json({
        success: false,
        isManualInvoice: true,
        message: `Invoice '${invoice.invoiceNumber || cleanInv}' is a Manual Invoice. Manual invoices do not affect inventory and cannot be returned into stock.`,
      });
    }

    const canonicalInvNum = invoice.invoiceNumber || String(invoice.no);

    // 1. Fetch all previous returns for this invoice from both InvoiceReturn & CustomerDamageReturn
    const [existingInvoiceReturns, existingCdrReturns] = await Promise.all([
      InvoiceReturn.find({
        originalInvoiceNumber: canonicalInvNum,
        status: { $ne: 'CANCELLED' },
      }).lean(),
      CustomerDamageReturn.find({
        invoiceNumber: canonicalInvNum,
        status: { $ne: 'CANCELLED' },
      }).lean(),
    ]);

    // Aggregate previously returned quantities per item SKU/code
    const previousReturnsByItem = {};

    // From dedicated InvoiceReturn records
    existingInvoiceReturns.forEach((ret) => {
      (ret.items || []).forEach((item) => {
        const code = String(item.itemCode || item.sku || '').trim().toUpperCase();
        if (code) {
          previousReturnsByItem[code] = (previousReturnsByItem[code] || 0) + Number(item.returnQuantity || 0);
        }
      });
    });

    // From CustomerDamageReturn (only if not already tracked by InvoiceReturn to avoid double counting)
    existingCdrReturns.forEach((cdr) => {
      const cdrRetNum = cdr.returnNumber;
      const alreadyInInvoiceReturns = existingInvoiceReturns.some(
        (ir) => ir.returnNumber === cdrRetNum || (cdrRetNum && cdrRetNum.startsWith(ir.returnNumber)) || ir.notes?.includes(cdrRetNum)
      );
      if (!alreadyInInvoiceReturns) {
        const code = String(cdr.returnedItem?.itemCode || '').trim().toUpperCase();
        if (code) {
          previousReturnsByItem[code] = (previousReturnsByItem[code] || 0) + Number(cdr.returnedItem?.returnedQuantity || 0);
        }
      }
    });

    // Also consider line item returnedQuantity from the invoice itself
    (invoice.lineItems || []).forEach((li) => {
      const code = String(li.code || li.itemCode || '').trim().toUpperCase();
      const liReturned = Number(li.returnedQuantity || 0);
      if (code && liReturned > (previousReturnsByItem[code] || 0)) {
        previousReturnsByItem[code] = liReturned;
      }
    });

    // 2. Fetch live stock and details from Item master
    const lineItemCodes = (invoice.lineItems || []).map((li) => String(li.code || li.itemCode || '').trim()).filter(Boolean);
    const itemStockRecords = await Item.find(
      { code: { $in: lineItemCodes } },
      'code description quantity stockInHand sellingPrice suppCode location'
    ).lean();

    const itemStockMap = {};
    itemStockRecords.forEach((itm) => {
      itemStockMap[String(itm.code).trim().toUpperCase()] = itm;
    });

    // 3. Customer Information resolution
    let customer = {
      code: invoice.customerCode || invoice.cuscode || '',
      name: invoice.customerName || invoice.cusname || 'Walk-in Customer',
      telephone: invoice.customerTelephone || invoice.telephone || '',
      address: invoice.customerAddress || '',
    };

    if ((!customer.telephone || !customer.address) && customer.code) {
      const cusRecord = await Customer.findOne({
        $or: [{ code: customer.code }, { customerCode: customer.code }],
      }).lean();
      if (cusRecord) {
        if (!customer.telephone) customer.telephone = cusRecord.telephone || cusRecord.telephone1 || cusRecord.telephone2 || '';
        if (!customer.address) customer.address = cusRecord.address || '';
      }
    }

    // 4. Enrich Line Items with return limits
    let hasAnyReturnableItem = false;

    const enrichedLineItems = (invoice.lineItems || []).map((li, idx) => {
      const itemCode = String(li.code || li.itemCode || '').trim();
      const codeUpper = itemCode.toUpperCase();
      const purchasedQty = Math.max(0, Number(li.quantity || li.qty || 1));
      const prevReturnedQty = Math.round((previousReturnsByItem[codeUpper] || 0) * 100) / 100;
      const availableReturnQty = Math.max(0, Math.round((purchasedQty - prevReturnedQty) * 100) / 100);
      const stockInfo = itemStockMap[codeUpper] || null;

      if (availableReturnQty > 0) {
        hasAnyReturnableItem = true;
      }

      const finalPrice = Number(li.finalPrice !== undefined ? li.finalPrice : (li.value || li.total || 0));
      const lineUnitPrice = Number(li.price !== undefined ? li.price : (li.unitPrice || li.rate || 0));
      const effectiveUnitPrice = purchasedQty > 0
        ? Math.round((finalPrice / purchasedQty) * 100) / 100
        : lineUnitPrice;

      return {
        lineIndex: idx,
        itemCode,
        sku: itemCode,
        description: li.description || (stockInfo ? stockInfo.description : ''),
        itemName: li.description || (stockInfo ? stockInfo.description : ''),
        purchasedQuantity: purchasedQty,
        previouslyReturnedQuantity: prevReturnedQty,
        availableReturnQuantity: availableReturnQty,
        canReturn: availableReturnQty > 0,
        unitPrice: lineUnitPrice,
        sellingPrice: lineUnitPrice,
        discountPercentage: Number(li.discountPercentage || 0),
        discountAmount: Number(li.discountAmount || 0),
        effectiveUnitPrice,
        currentStock: stockInfo ? (Number(stockInfo.quantity !== undefined ? stockInfo.quantity : stockInfo.stockInHand) || 0) : 0,
        location: li.location || (stockInfo ? stockInfo.location : 'Main Store'),
      };
    });

    const allFullyReturned = enrichedLineItems.length > 0 && !hasAnyReturnableItem;

    return res.status(200).json({
      success: true,
      found: true,
      allFullyReturned,
      canReturnAny: hasAnyReturnableItem,
      data: {
        invoice: {
          _id: invoice._id,
          no: invoice.no,
          invoiceNumber: canonicalInvNum,
          date: invoice.date,
          customer,
          customerCode: customer.code,
          customerName: customer.name,
          customerTelephone: customer.telephone,
          customerAddress: customer.address,
          jobType: invoice.jobType || 'Material',
          status: invoice.status || 'completed',
          subTotal: invoice.subTotal || 0,
          totalDiscount: invoice.totalDiscount || 0,
          specialDiscount: invoice.specialDiscount || 0,
          amountToPay: invoice.amountToPay || invoice.netTotal || 0,
          netTotal: invoice.netTotal || invoice.amountToPay || invoice.subTotal || 0,
          paymentMethod: invoice.paymentMethod || invoice.paidBy || 'Cash',
          paidAmount: invoice.customerPaidAmount !== undefined ? invoice.customerPaidAmount : (invoice.paidAmount || 0),
          balance: invoice.balance || 0,
          dueAmount: invoice.dueAmount || 0,
          hasReturns: invoice.hasReturns || false,
          totalReturnedAmount: invoice.totalReturnedAmount || 0,
          lineItems: enrichedLineItems,
        },
        lineItems: enrichedLineItems,
        previousReturns: existingInvoiceReturns.concat(existingCdrReturns),
      },
      message: allFullyReturned
        ? `All items on Invoice #${canonicalInvNum} have already been fully returned.`
        : `Invoice #${canonicalInvNum} loaded successfully.`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. POST /api/invoices/:invoiceNumber/return  OR  POST /api/invoices/return
 * Processes an atomic Return Transaction:
 * - Validates return quantities against allowable limits
 * - Updates original Invoice line items with returnedQuantity and marks hasReturns
 * - Increments Item inventory stock atomically
 * - Generates unique Return Reference Number (RET-XXXX)
 * - Inserts structured InvoiceReturn record into MongoDB
 * - Updates Customer due balance / refunds
 * - Dual-saves CustomerDamageReturn for system-wide backwards compatibility
 * - Returns receipt data ready for printing
 */
export const processInvoiceReturn = async (req, res, next) => {
  const session = await mongoose.startSession();
  let useSession = false;
  try {
    session.startTransaction();
    useSession = true;
  } catch (sessionErr) {
    useSession = false; // Graceful fallback if replica set transactions are disabled
  }

  const appliedStockIncrements = [];

  try {
    const invoiceNumberParam = req.params.invoiceNumber || req.body.invoiceNumber;
    if (!invoiceNumberParam || !invoiceNumberParam.trim()) {
      if (useSession) await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'Invoice number is required' });
    }

    const cleanInv = invoiceNumberParam.trim();
    const query = {
      $or: [
        { invoiceNumber: cleanInv },
        { invoiceNumber: new RegExp(`^${cleanInv}$`, 'i') },
      ],
    };
    if (!isNaN(cleanInv)) {
      const numVal = Number(cleanInv);
      query.$or.push({ no: numVal });
      query.$or.push({ invoiceNumber: String(numVal).padStart(4, '0') });
      query.$or.push({ invoiceNumber: `INV-${String(numVal).padStart(4, '0')}` });
    }

    // Find original invoice
    const invoice = await Invoice.findOne(query);
    if (!invoice) {
      if (useSession) await session.abortTransaction();
      return res.status(404).json({ success: false, message: `Invoice '${cleanInv}' not found.` });
    }

    if (invoice.status === 'cancelled') {
      if (useSession) await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: `Cannot process return for cancelled Invoice #${invoice.invoiceNumber || cleanInv}.`,
      });
    }

    if (
      invoice.isManualInvoice ||
      invoice.invoiceType === 'Manual' ||
      String(invoice.invoiceNumber || '').toUpperCase().startsWith('MAN-')
    ) {
      if (useSession) await session.abortTransaction();
      return res.status(400).json({
        success: false,
        message: `Cannot process return for Manual Invoice #${invoice.invoiceNumber || cleanInv}. Manual invoices do not affect inventory.`,
      });
    }

    const rawItems = req.body.returnedItems || req.body.lines || req.body.items || [];
    const {
      returnReason = 'Customer Return',
      returnNotes = '',
      adjustCustomerBalance = true,
      condition = 'GOOD',
      processedBy = req.user?.username || 'PC004',
    } = req.body;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      if (useSession) await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'At least one returned item is required.' });
    }

    // Filter items with positive return quantity
    const itemsToProcess = rawItems
      .map((i) => ({
        ...i,
        itemCode: String(i.itemCode || i.code || i.sku || '').trim(),
        returnedQuantity: Number(i.returnedQuantity !== undefined ? i.returnedQuantity : (i.returnQuantity || 0)),
        itemCondition: String(i.itemCondition || i.condition || condition || 'GOOD').toUpperCase(),
      }))
      .filter((i) => i.itemCode && Number(i.returnedQuantity) > 0);

    if (itemsToProcess.length === 0) {
      if (useSession) await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'Please specify a return quantity greater than zero.' });
    }

    const canonicalInvNum = invoice.invoiceNumber || String(invoice.no);

    // Fetch existing returns to calculate current available quantities accurately
    const [existingInvoiceReturns, existingCdrReturns] = await Promise.all([
      InvoiceReturn.find({ originalInvoiceNumber: canonicalInvNum, status: { $ne: 'CANCELLED' } }).lean(),
      CustomerDamageReturn.find({ invoiceNumber: canonicalInvNum, status: { $ne: 'CANCELLED' } }).lean(),
    ]);

    const previousReturnsByItem = {};
    existingInvoiceReturns.forEach((ret) => {
      (ret.items || []).forEach((item) => {
        const code = String(item.itemCode || item.sku || '').trim().toUpperCase();
        if (code) {
          previousReturnsByItem[code] = (previousReturnsByItem[code] || 0) + Number(item.returnQuantity || 0);
        }
      });
    });

    existingCdrReturns.forEach((cdr) => {
      const cdrRetNum = cdr.returnNumber;
      const alreadyInInvoiceReturns = existingInvoiceReturns.some(
        (ir) => ir.returnNumber === cdrRetNum || (cdrRetNum && cdrRetNum.startsWith(ir.returnNumber)) || ir.notes?.includes(cdrRetNum)
      );
      if (!alreadyInInvoiceReturns) {
        const code = String(cdr.returnedItem?.itemCode || '').trim().toUpperCase();
        if (code) {
          previousReturnsByItem[code] = (previousReturnsByItem[code] || 0) + Number(cdr.returnedItem?.returnedQuantity || 0);
        }
      }
    });

    // Also consider invoice.lineItems[].returnedQuantity
    (invoice.lineItems || []).forEach((li) => {
      const code = String(li.code || li.itemCode || '').trim().toUpperCase();
      const liReturned = Number(li.returnedQuantity || 0);
      if (code && liReturned > (previousReturnsByItem[code] || 0)) {
        previousReturnsByItem[code] = liReturned;
      }
    });

    // Validate each returned item against original invoice line items & previous returns
    const processedLines = [];
    let totalReturnAmount = 0;
    let totalReturnQuantity = 0;

    for (const retItem of itemsToProcess) {
      const cleanCode = retItem.itemCode;
      const codeUpper = cleanCode.toUpperCase();
      const retQty = Number(retItem.returnedQuantity);

      if (isNaN(retQty) || retQty <= 0) {
        if (useSession) await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: `Invalid return quantity (${retQty}) for item '${cleanCode}'`,
        });
      }

      // Match invoice line
      const matchedLine = (invoice.lineItems || []).find(
        (li) => String(li.code || li.itemCode || '').trim().toUpperCase() === codeUpper
      );

      if (!matchedLine) {
        if (useSession) await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: `Item '${cleanCode}' does not exist on Invoice #${canonicalInvNum}.`,
        });
      }

      const purchasedQty = Math.max(0, Number(matchedLine.quantity || matchedLine.qty || 1));
      const alreadyReturned = Number(previousReturnsByItem[codeUpper] || 0);
      const availableReturnQty = Math.max(0, Math.round((purchasedQty - alreadyReturned) * 100) / 100);

      if (retQty > availableReturnQty) {
        if (useSession) await session.abortTransaction();
        return res.status(400).json({
          success: false,
          message: `Return quantity (${retQty}) for item '${cleanCode}' exceeds allowable limit (${availableReturnQty}). Purchased: ${purchasedQty}, Already returned: ${alreadyReturned}.`,
        });
      }

      // Calculate refund using net effective price after discounts
      const originalLineFinalPrice = Number(
        matchedLine.finalPrice !== undefined ? matchedLine.finalPrice : (matchedLine.value || matchedLine.total || 0)
      );
      const effectiveUnitPrice = purchasedQty > 0
        ? Math.round((originalLineFinalPrice / purchasedQty) * 100) / 100
        : Number(matchedLine.price || matchedLine.unitPrice || 0);

      const lineRefundAmount = Math.round(retQty * effectiveUnitPrice * 100) / 100;
      totalReturnAmount += lineRefundAmount;
      totalReturnQuantity += retQty;

      const isGoodCondition = retItem.itemCondition !== 'DAMAGED' && retItem.itemCondition !== 'DEFECTIVE';

      processedLines.push({
        itemCode: cleanCode,
        sku: cleanCode,
        description: matchedLine.description || '',
        itemName: matchedLine.description || '',
        unitPrice: Number(matchedLine.price || matchedLine.unitPrice || 0),
        purchasedQuantity: purchasedQty,
        previouslyReturnedQuantity: alreadyReturned,
        returnQuantity: retQty,
        discountPercentage: Number(matchedLine.discountPercentage || 0),
        discountAmount: Number(matchedLine.discountAmount || 0),
        effectiveUnitPrice,
        refundAmount: lineRefundAmount,
        lineTotal: lineRefundAmount,
        itemCondition: isGoodCondition ? 'GOOD' : 'DAMAGED',
        location: matchedLine.location || 'Main Store',
      });
    }

    totalReturnAmount = Math.round(totalReturnAmount * 100) / 100;

    // Generate unique sequential Return Reference ID (RET-XXXX)
    const db = mongoose.connection.db;
    const { no: nextNo, returnNumber } = await computeNextReturnNumber(db);

    // 1. INVENTORY ADJUSTMENT: Increment stock in hand for good returned items
    for (const pLine of processedLines) {
      if (pLine.itemCondition === 'GOOD') {
        const itemRecord = await findItemMasterRecord(pLine.itemCode);
        if (itemRecord) {
          await Item.updateOne(
            { _id: itemRecord._id },
            { $inc: { quantity: pLine.returnQuantity, stockInHand: pLine.returnQuantity } }
          );
          appliedStockIncrements.push({ id: itemRecord._id, qty: pLine.returnQuantity });
        } else {
          await Item.updateOne(
            { code: new RegExp(`^${pLine.itemCode}$`, 'i') },
            { $inc: { quantity: pLine.returnQuantity, stockInHand: pLine.returnQuantity } }
          );
        }
      } else {
        // Damaged stock segregation
        await Item.updateOne(
          { code: new RegExp(`^${pLine.itemCode}$`, 'i') },
          { $inc: { damagedStock: pLine.returnQuantity } }
        );

        // Audit log in DamageStockMovement
        try {
          const dsm = new DamageStockMovement({
            movementNumber: `DSM-${String(nextNo).padStart(4, '0')}`,
            no: nextNo,
            date: new Date(),
            itemCode: pLine.itemCode,
            description: pLine.description,
            quantity: pLine.returnQuantity,
            movementType: 'IN_CUSTOMER_RETURN',
            origin: 'CUSTOMER RETURN',
            referenceNumber: returnNumber,
            invoiceNumber: canonicalInvNum,
            customerName: invoice.customerName || 'Walk-in Customer',
            unitCost: pLine.unitPrice,
            totalValue: pLine.refundAmount,
            damageReason: returnReason,
            notes: returnNotes || `Invoice Return #${canonicalInvNum}`,
            recordedBy: processedBy,
          });
          await dsm.save();
        } catch (dsmErr) {
          console.warn('DSM audit log error:', dsmErr.message);
        }
      }
    }

    // 2. UPDATE ORIGINAL INVOICE:
    // Update returnedQuantity on matched line items, update hasReturns and totalReturnedAmount
    for (const pLine of processedLines) {
      const targetLine = invoice.lineItems.find(
        (li) => String(li.code || li.itemCode || '').trim().toUpperCase() === pLine.itemCode.toUpperCase()
      );
      if (targetLine) {
        targetLine.returnedQuantity = (Number(targetLine.returnedQuantity) || 0) + pLine.returnQuantity;
      }
    }

    invoice.hasReturns = true;
    invoice.totalReturnedAmount = Math.round(((invoice.totalReturnedAmount || 0) + totalReturnAmount) * 100) / 100;
    if (!Array.isArray(invoice.returnReferenceNumbers)) {
      invoice.returnReferenceNumbers = [];
    }
    if (!invoice.returnReferenceNumbers.includes(returnNumber)) {
      invoice.returnReferenceNumbers.push(returnNumber);
    }

    // Customer financial adjustments if applicable
    let balanceAdjusted = 0;
    const cusCode = invoice.customerCode || invoice.cuscode;
    if (adjustCustomerBalance && cusCode) {
      const customerRecord = await Customer.findOne({
        $or: [{ code: cusCode }, { customerCode: cusCode }],
      });
      if (customerRecord) {
        const curDue = Number(customerRecord.dueAmount || 0);
        if (curDue > 0) {
          balanceAdjusted = Math.min(curDue, totalReturnAmount);
          const newDue = Math.max(0, Math.round((curDue - balanceAdjusted) * 100) / 100);
          await Customer.updateOne({ _id: customerRecord._id }, { $set: { dueAmount: newDue } });
        }
      }

      const invDue = Number(invoice.dueAmount || 0);
      if (invDue > 0) {
        const newInvDue = Math.max(0, Math.round((invDue - totalReturnAmount) * 100) / 100);
        invoice.dueAmount = newInvDue;
      }
    }

    await invoice.save();

    const refundPaid = Math.max(0, Math.round((totalReturnAmount - balanceAdjusted) * 100) / 100);

    // 3. CREATE DEDICATED INVOICE RETURN RECORD
    const invoiceReturnDoc = new InvoiceReturn({
      returnNumber,
      returnId: returnNumber,
      no: nextNo,
      date: new Date(),
      originalInvoiceId: invoice._id,
      originalInvoiceNumber: canonicalInvNum,
      originalInvoiceDate: invoice.date,
      customerCode: invoice.customerCode || invoice.cuscode || '',
      customerName: invoice.customerName || invoice.cusname || 'Walk-in Customer',
      customerTelephone: invoice.customerTelephone || invoice.telephone || '',
      customerAddress: invoice.customerAddress || '',
      items: processedLines,
      totalReturnedItemsCount: processedLines.length,
      totalReturnedQuantity: totalReturnQuantity,
      totalRefundAmount: totalReturnAmount,
      balanceAdjusted,
      refundPaid,
      paymentMethod: invoice.paymentMethod || invoice.paidBy || 'Cash',
      processedBy,
      returnReason,
      notes: returnNotes || `Invoice Return #${canonicalInvNum}`,
      status: 'COMPLETED',
    });

    await invoiceReturnDoc.save();

    // 4. DUAL-COMPATIBILITY: Also save CustomerDamageReturn records so any screen listening to CDR sees it
    try {
      for (const pLine of processedLines) {
        const cdrDoc = new CustomerDamageReturn({
          returnNumber: `${returnNumber}-${pLine.itemCode}`,
          claimNumber: `DC-${new Date().getFullYear()}-${String(nextNo).padStart(4, '0')}`,
          claimDate: new Date(),
          no: nextNo,
          date: new Date(),
          invoiceId: invoice._id,
          invoiceNumber: canonicalInvNum,
          invoiceDate: invoice.date,
          customerCode: invoice.customerCode || invoice.cuscode || '',
          customerName: invoice.customerName || invoice.cusname || 'Walk-in Customer',
          customerTelephone: invoice.customerTelephone || invoice.telephone || '',
          customerAddress: invoice.customerAddress || '',
          returnedItem: {
            itemCode: pLine.itemCode,
            description: pLine.description,
            purchasedQuantity: pLine.purchasedQuantity,
            unitPrice: pLine.unitPrice,
            returnedQuantity: pLine.returnQuantity,
            returnReason: returnReason,
            damageReason: returnReason,
            itemCondition: pLine.itemCondition,
            damageNotes: returnNotes,
          },
          workflowType: pLine.itemCondition === 'GOOD' ? 'EXCHANGE' : 'DAMAGE_RETURN',
          itemCondition: pLine.itemCondition,
          disposition: 'REFUND',
          damageStatus: pLine.itemCondition === 'GOOD' ? 'COMPLETED_RETURN' : 'RECEIVED',
          inspection: {
            inspected: true,
            inspectedBy: processedBy,
            inspectionDate: new Date(),
            conditionResult: pLine.itemCondition === 'GOOD' ? 'SELLABLE_STOCK' : 'DAMAGED_QUARANTINE',
            inspectionNotes: returnNotes,
          },
          refundAmount: pLine.refundAmount,
          notes: `Created from Invoice Return ${returnNumber}`,
          remarks: returnNotes,
          status: 'COMPLETED',
        });
        await cdrDoc.save();
      }
    } catch (cdrErr) {
      console.warn('CDR dual-save warning:', cdrErr.message);
    }

    if (useSession) {
      await session.commitTransaction();
    }

    return res.status(200).json({
      success: true,
      message: `Return processed successfully for Invoice #${canonicalInvNum}. Return ID: ${returnNumber}`,
      data: {
        returnNumber,
        returnId: returnNumber,
        originalInvoiceNumber: canonicalInvNum,
        originalInvoiceDate: invoice.date,
        returnDate: new Date().toLocaleDateString('en-CA'),
        returnTime: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        customerCode: invoice.customerCode || invoice.cuscode || '',
        customerName: invoice.customerName || invoice.cusname || 'Walk-in Customer',
        customerTelephone: invoice.customerTelephone || invoice.telephone || '',
        customerAddress: invoice.customerAddress || '',
        paymentMethod: invoice.paymentMethod || invoice.paidBy || 'Cash',
        totalReturnQuantity,
        totalReturnAmount,
        balanceAdjusted,
        refundPaid,
        processedBy,
        returnReason,
        returnedItems: processedLines,
      },
    });
  } catch (error) {
    if (useSession) {
      try {
        await session.abortTransaction();
      } catch (e) {}
    } else {
      // Manual compensation rollback for applied stock increments
      for (const rolled of appliedStockIncrements) {
        await Item.updateOne(
          { _id: rolled.id },
          { $inc: { quantity: -rolled.qty, stockInHand: -rolled.qty } }
        );
      }
    }
    next(error);
  } finally {
    session.endSession();
  }
};

/**
 * 3. GET /api/invoices/return/:returnNumber
 * Retrieves full Return Receipt document for printing/reprinting
 */
export const getInvoiceReturnReceipt = async (req, res, next) => {
  try {
    const { returnNumber } = req.params;
    if (!returnNumber) {
      return res.status(400).json({ success: false, message: 'Return number is required' });
    }

    const returnDoc = await InvoiceReturn.findOne({
      $or: [
        { returnNumber },
        { returnId: returnNumber },
        { returnNumber: new RegExp(`^${returnNumber}$`, 'i') },
      ],
    }).lean();

    if (!returnDoc) {
      return res.status(404).json({ success: false, message: `Return #${returnNumber} not found` });
    }

    return res.status(200).json({
      success: true,
      data: returnDoc,
    });
  } catch (error) {
    next(error);
  }
};

