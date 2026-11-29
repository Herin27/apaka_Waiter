import mongoose from 'mongoose';

const platformPaymentSchema = new mongoose.Schema(
  {
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PlatformInvoice',
      required: true,
      index: true,
    },
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    method: {
      type: String,
      enum: ['RAZORPAY', 'UPI', 'BANK', 'CASH', 'CHEQUE'],
      required: true,
    },
    reference: { type: String, default: '' },
    proofUrl: { type: String, default: '' },
    receivedBy: { type: String, default: 'SYSTEM' },
    receivedAt: { type: Date, default: Date.now },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

export const PlatformPayment = mongoose.model('PlatformPayment', platformPaymentSchema);
