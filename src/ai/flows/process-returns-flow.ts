
'use server';
/**
 * @fileOverview Processes item returns from a salesman's route.
 *
 * - processReturns - Handles the transaction for returning items, updating stock and shop balances.
 * - ProcessReturnsInput - The input type for the processReturns function.
 * - ProcessReturnsOutput - The return type for the processReturns function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { collection, doc, runTransaction, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Order, Product, Shop, ReturnedItem } from '@/types';

const ReturnItemSchema = z.object({
    orderId: z.string(),
    shopId: z.string(),
    productId: z.string(),
    returnedQuantity: z.number().int().positive(),
    unitPrice: z.number().positive(),
    piecesPerBox: z.number().int().positive(),
    pricingUnit: z.enum(['piece', 'box']),
});

const ProcessReturnsInputSchema = z.object({
    adminId: z.string(),
    assignmentId: z.string(),
    returnedItems: z.array(ReturnItemSchema),
});
export type ProcessReturnsInput = z.infer<typeof ProcessReturnsInputSchema>;

const ProcessReturnsOutputSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  updatedOrderIds: z.array(z.string()),
});
export type ProcessReturnsOutput = z.infer<typeof ProcessReturnsOutputSchema>;


export async function processReturns(input: ProcessReturnsInput): Promise<ProcessReturnsOutput> {
  return processReturnsFlow(input);
}


const processReturnsFlow = ai.defineFlow(
  {
    name: 'processReturnsFlow',
    inputSchema: ProcessReturnsInputSchema,
    outputSchema: ProcessReturnsOutputSchema,
  },
  async (input) => {
    const updatedOrderIds = new Set<string>();

    await runTransaction(db, async (transaction) => {
        for (const returnedItem of input.returnedItems) {
            const { orderId, shopId, productId, returnedQuantity, unitPrice, piecesPerBox, pricingUnit } = returnedItem;
            
            // 1. Get references
            const productRef = doc(db, "products", productId);
            const shopRef = doc(db, "shops", shopId);
            const orderRef = doc(db, "orders", orderId);

            // 2. Get current documents within transaction
            const productDoc = await transaction.get(productRef);
            const shopDoc = await transaction.get(shopRef);
            const orderDoc = await transaction.get(orderRef);
            
            if (!productDoc.exists() || !shopDoc.exists() || !orderDoc.exists()) {
                throw new Error(`Invalid document ID provided for order ${orderId}.`);
            }
            const productData = productDoc.data() as Product;
            const shopData = shopDoc.data() as Shop;
            const orderData = orderDoc.data() as Order;

            // 3. Validate return quantity against what was ordered vs already returned
            const originalOrderItem = orderData.items.find(i => i.productId === productId);
            if (!originalOrderItem) {
                throw new Error(`Product ${productId} not found in order ${orderId}.`);
            }
            const previouslyReturnedQty = orderData.returnedItems?.find(ri => ri.productId === productId)?.returnedQuantity || 0;
            const maxReturnable = originalOrderItem.quantity - previouslyReturnedQty;

            if (returnedQuantity > maxReturnable) {
                throw new Error(`Cannot return ${returnedQuantity} of ${productId}. Only ${maxReturnable} are available to be returned.`);
            }

            // 4. Calculate stock and value updates
            const piecesToReturn = pricingUnit === 'box' ? returnedQuantity * piecesPerBox : returnedQuantity;
            const newStock = productData.currentStock + piecesToReturn;

            const returnValue = returnedQuantity * unitPrice;
            const newOutstandingAmount = (shopData.outstandingAmount || 0) - returnValue;

            // 5. Prepare the data for the returnedItems array in the Order document
            const newReturnEntry: ReturnedItem = {
                productId: productId,
                returnedQuantity: returnedQuantity,
                unitPrice: unitPrice,
            };
            
            const existingReturns = orderData.returnedItems || [];
            const existingReturnIndex = existingReturns.findIndex(ri => ri.productId === productId);
            let updatedReturns: ReturnedItem[];
            if(existingReturnIndex > -1) {
                updatedReturns = [...existingReturns];
                updatedReturns[existingReturnIndex].returnedQuantity += returnedQuantity;
            } else {
                updatedReturns = [...existingReturns, newReturnEntry];
            }


            // 6. Perform transaction updates
            transaction.update(productRef, { currentStock: newStock });
            transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });
            transaction.update(orderRef, { returnedItems: updatedReturns });
            
            updatedOrderIds.add(orderId);
        }
    });

    return {
      success: true,
      message: `${input.returnedItems.length} return items processed successfully.`,
      updatedOrderIds: Array.from(updatedOrderIds),
    };
  }
);
