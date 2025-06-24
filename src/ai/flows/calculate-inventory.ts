'use server';

/**
 * @fileOverview Calculates and updates store inventory based on distributor deliveries.
 *
 * - calculateInventory - A function that calculates the remaining stock and outstanding amounts.
 * - CalculateInventoryInput - The input type for the calculateInventory function.
 * - CalculateInventoryOutput - The return type for the calculateInventory function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CalculateInventoryInputSchema = z.object({
  storeId: z.string().describe('The ID of the store.'),
  deliveries: z.array(
    z.object({
      productId: z.string().describe('The ID of the product.'),
      shopId: z.string().describe('The ID of the shop.'),
      quantity: z.number().describe('The quantity of the product delivered.'),
      paymentType: z.enum(['full', 'credit']).describe('Whether the shop paid in full or on credit.'),
      amountPaid: z.number().optional().describe('The amount paid by the shop, if any.'),
    })
  ).describe('A list of deliveries made by the order booker.'),
  currentInventory: z.record(z.number()).describe('The current inventory levels for each product in the store (product ID -> quantity).'),
  outstandingAmounts: z.record(z.number()).optional().describe('The current outstanding amounts for each shop (shop ID -> amount).'),
});

export type CalculateInventoryInput = z.infer<typeof CalculateInventoryInputSchema>;

const CalculateInventoryOutputSchema = z.object({
  updatedInventory: z.record(z.number()).describe('The updated inventory levels for each product in the store.'),
  updatedOutstandingAmounts: z.record(z.number()).describe('The updated outstanding amounts for each shop.'),
});

export type CalculateInventoryOutput = z.infer<typeof CalculateInventoryOutputSchema>;

export async function calculateInventory(input: CalculateInventoryInput): Promise<CalculateInventoryOutput> {
  return calculateInventoryFlow(input);
}

const calculateInventoryFlow = ai.defineFlow(
  {
    name: 'calculateInventoryFlow',
    inputSchema: CalculateInventoryInputSchema,
    outputSchema: CalculateInventoryOutputSchema,
  },
  async input => {
    const {deliveries, currentInventory, outstandingAmounts = {}} = input;

    const updatedInventory: Record<string, number> = {...currentInventory};
    const updatedOutstandingAmounts: Record<string, number> = {...outstandingAmounts};

    for (const delivery of deliveries) {
      const {productId, shopId, quantity, paymentType, amountPaid = 0} = delivery;

      // Update inventory
      if (updatedInventory[productId] === undefined) {
        console.warn(`Product ${productId} not found in current inventory.  Assuming initial quantity of 0.`);
        updatedInventory[productId] = 0;
      }
      updatedInventory[productId] -= quantity;

      // Update outstanding amounts
      if (paymentType === 'credit') {
        const productPrice = 10; // TODO: Replace with actual product price retrieval
        const expectedPayment = quantity * productPrice;
        const amountDue = expectedPayment - amountPaid;

        if (updatedOutstandingAmounts[shopId] === undefined) {
          updatedOutstandingAmounts[shopId] = 0;
        }
        updatedOutstandingAmounts[shopId] += amountDue;
      }
    }

    return {
      updatedInventory,
      updatedOutstandingAmounts,
    };
  }
);
