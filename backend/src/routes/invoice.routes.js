import { processInvoiceReturn, getInvoiceForReturn, getInvoiceReturnReceipt } from '../controllers/invoiceReturnController.js';
import { Router } from 'express';
import {
  getInvoices,
  getInvoiceById,
  getNextInvoiceNumber,
  getNextManualInvoiceNumber,
  getRemainingBalances,
  createInvoice,
  updateInvoice,
  updateInvoiceNote,
  cancelInvoice,
  deleteInvoice,
} from '../controllers/invoiceController.js';

const router = Router();

router.get('/next-number', getNextInvoiceNumber);
router.get('/next-manual-number', getNextManualInvoiceNumber);
router.get('/next-manual', getNextManualInvoiceNumber);
router.get('/manual-next-number', getNextManualInvoiceNumber);
router.get('/manual/next-number', getNextManualInvoiceNumber);
router.get('/manual/next', getNextManualInvoiceNumber);
router.get('/manual', getInvoices);
router.get('/remaining-balances', getRemainingBalances);
router.get('/return-details/:invoiceNumber', getInvoiceForReturn);
router.get('/return-receipt/:returnNumber', getInvoiceReturnReceipt);
router.post('/:invoiceNumber/return', processInvoiceReturn);
router.post('/return', processInvoiceReturn);
router.get('/', getInvoices);
router.get('/:id', getInvoiceById);
router.post('/', createInvoice);
router.put('/:id', updateInvoice);
router.patch('/:id/note', updateInvoiceNote);
router.put('/:id/note', updateInvoiceNote);
router.post('/:id/cancel', cancelInvoice);
router.delete('/:id', deleteInvoice);

export default router;
