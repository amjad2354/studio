
'use server';
/**
 * @fileOverview Records a manual payment from a shop, updating its outstanding balance.
 *
 * - recordPayment - Handles the transaction for recording a payment.
 * - RecordPaymentInput - The input type for the recordPayment function.
 * - RecordPaymentOutput - The return type for the recordPayment function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'zod';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import type { Payment, Shop } from '@/types';

const RecordPaymentInputSchema = z.object({
    shopId: z.string(),
    amount: z.number().positive("Payment amount must be positive."),
    paymentMethod: z.enum(['Online', 'Cash', 'Cheque']),
    notes: z.string().optional(),
    recordedById: z.string(),
    recordedByName: z.string(),
});
export type RecordPaymentInput = z.infer<typeof RecordPaymentInputSchema>;

const RecordPaymentOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  paymentId: z.string(),
});
export type RecordPaymentOutput = z.infer<typeof RecordPaymentOutputSchema>;


export async function recordPayment(input: RecordPaymentInput): Promise<RecordPaymentOutput> {
  return recordPaymentFlow(input);
}


const recordPaymentFlow = ai.defineFlow(
  {
    name: 'recordPaymentFlow',
    inputSchema: RecordPaymentInputSchema,
    outputSchema: RecordPaymentOutputSchema,
  },
  async (input) => {
    let paymentId = '';

    await adminDb.runTransaction(async (transaction) => {
      const { shopId, amount, paymentMethod, notes, recordedById, recordedByName } = input;

      const shopRef = adminDb.collection("shops").doc(shopId);
      const shopDoc = await transaction.get(shopRef);

      if (!shopDoc.exists) {
        throw new Error(`Shop with ID ${shopId} not found.`);
      }

      const shopData = shopDoc.data() as Shop;
      const newOutstandingAmount = (shopData.outstandingAmount || 0) - amount;

      // Update shop's outstanding balance
      transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

      // Create a log of this manual payment
      const paymentDocRef = adminDb.collection("manualPayments").doc();
      paymentId = paymentDocRef.id;

      const paymentData: Payment = {
        id: paymentDocRef.id,
        shopId,
        shopName: shopData.name,
        amount,
        paymentMethod,
        date: Timestamp.now().toDate().toISOString(),
        notes: notes || '',
        recordedById,
        recordedByName,
      };

      transaction.set(paymentDocRef, paymentData);
    });

    return {
      success: true,
      message: `Payment of Rs. ${input.amount} recorded for ${input.shopId}.`,
      paymentId,
    };
  }
);
