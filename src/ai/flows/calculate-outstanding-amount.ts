'use server';

/**
 * @fileOverview Flow to calculate and update the outstanding amounts for each shop based on credit deliveries.
 *
 * - calculateOutstandingAmount - A function that calculates and updates the outstanding amount for a shop.
 * - CalculateOutstandingAmountInput - The input type for the calculateOutstandingAmount function.
 * - CalculateOutstandingAmountOutput - The return type for the calculateOutstandingAmount function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CalculateOutstandingAmountInputSchema = z.object({
  shopId: z.string().describe('The ID of the shop.'),
  orderBookerId: z.string().describe('The ID of the order booker.'),
  amount: z.number().describe('The amount of the delivery.'),
  paymentType: z.enum(['full', 'credit']).describe('The payment type (full or credit).'),
  previousOutstandingAmount: z
    .number()
    .describe('The previous outstanding amount for the shop.'),
});
export type CalculateOutstandingAmountInput = z.infer<
  typeof CalculateOutstandingAmountInputSchema
>;

const CalculateOutstandingAmountOutputSchema = z.object({
  newOutstandingAmount: z
    .number()
    .describe('The new outstanding amount for the shop after the delivery.'),
});
export type CalculateOutstandingAmountOutput = z.infer<
  typeof CalculateOutstandingAmountOutputSchema
>;

export async function calculateOutstandingAmount(
  input: CalculateOutstandingAmountInput
): Promise<CalculateOutstandingAmountOutput> {
  return calculateOutstandingAmountFlow(input);
}

const calculateOutstandingAmountPrompt = ai.definePrompt({
  name: 'calculateOutstandingAmountPrompt',
  input: {schema: CalculateOutstandingAmountInputSchema},
  output: {schema: CalculateOutstandingAmountOutputSchema},
  prompt: `You are an accounting assistant who can determine how the outstanding balance for a shop is affected by a new delivery from an order booker.

  Shop ID: {{{shopId}}}
  Order Booker ID: {{{orderBookerId}}}
  Delivery Amount: {{{amount}}}
  Payment Type: {{{paymentType}}}
  Previous Outstanding Amount: {{{previousOutstandingAmount}}}

  Given the information above, determine the new outstanding amount for the shop.
  If the payment type is 'full', the new outstanding amount is the same as the previous outstanding amount.
  If the payment type is 'credit', the new outstanding amount is the sum of the previous outstanding amount and the delivery amount.

  Return the new outstanding amount in the newOutstandingAmount field.
  `,
});

const calculateOutstandingAmountFlow = ai.defineFlow(
  {
    name: 'calculateOutstandingAmountFlow',
    inputSchema: CalculateOutstandingAmountInputSchema,
    outputSchema: CalculateOutstandingAmountOutputSchema,
  },
  async input => {
    const {output} = await calculateOutstandingAmountPrompt(input);
    return output!;
  }
);
