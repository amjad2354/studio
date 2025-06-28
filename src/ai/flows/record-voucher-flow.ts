
'use server';
/**
 * @fileOverview Records an expense voucher.
 *
 * - recordVoucher - Handles creating a voucher document.
 * - RecordVoucherInput - The input type for the recordVoucher function.
 * - RecordVoucherOutput - The return type for the recordVoucher function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'zod';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import type { Voucher } from '@/types';

const RecordVoucherInputSchema = z.object({
    amount: z.number().positive("Amount must be positive."),
    type: z.enum(['Company Payment', 'Other Expense']),
    details: z.string().min(1, "Details are required."),
    recordedById: z.string(),
    recordedByName: z.string(),
});
export type RecordVoucherInput = z.infer<typeof RecordVoucherInputSchema>;

const RecordVoucherOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  voucherId: z.string(),
});
export type RecordVoucherOutput = z.infer<typeof RecordVoucherOutputSchema>;


export async function recordVoucher(input: RecordVoucherInput): Promise<RecordVoucherOutput> {
  return recordVoucherFlow(input);
}

const recordVoucherFlow = ai.defineFlow(
  {
    name: 'recordVoucherFlow',
    inputSchema: RecordVoucherInputSchema,
    outputSchema: RecordVoucherOutputSchema,
  },
  async (input) => {
    const voucherDocRef = adminDb.collection("vouchers").doc();
    const voucherId = voucherDocRef.id;

    const voucherData: Voucher = {
      id: voucherId,
      date: Timestamp.now().toDate().toISOString(),
      amount: input.amount,
      type: input.type,
      details: input.details,
      recordedById: input.recordedById,
      recordedByName: input.recordedByName,
    };

    await voucherDocRef.set(voucherData);

    return {
      success: true,
      message: `Voucher recorded successfully.`,
      voucherId,
    };
  }
);
