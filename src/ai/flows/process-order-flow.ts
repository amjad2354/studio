
'use server';
/**
 * @fileOverview Processes a new order, updating inventory and shop balances in a transaction.
 *
 * - processOrder - A function that handles the entire order processing transaction.
 * - ProcessOrderInput - The input type for the processOrder function.
 * - ProcessOrderOutput - The return type for the processOrder function (the created order).
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { Timestamp } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import type { Order, Product, Shop } from '@/types';

const OrderItemSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  quantity: z.number(),
  pricingUnit: z.enum(['piece', 'box']),
  unitPrice: z.number(),
  totalPrice: z.number(),
});

const ProcessOrderInputSchema = z.object({
    orderBookerId: z.string(),
    orderBookerName: z.string(),
    shopId: z.string(),
    shopName: z.string(),
    storeId: z.string(),
    items: z.array(OrderItemSchema),
    paymentType: z.enum(['full', 'credit']),
    subtotal: z.number(),
    totalAmount: z.number(),
    amountPaid: z.number().optional(),
});
export type ProcessOrderInput = z.infer<typeof ProcessOrderInputSchema>;

const ProcessOrderOutputSchema = z.custom<Order>();
export type ProcessOrderOutput = z.infer<typeof ProcessOrderOutputSchema>;


export async function processOrder(input: ProcessOrderInput): Promise<ProcessOrderOutput> {
  return processOrderFlow(input);
}


const processOrderFlow = ai.defineFlow(
  {
    name: 'processOrderFlow',
    inputSchema: ProcessOrderInputSchema,
    outputSchema: ProcessOrderOutputSchema,
  },
  async (input) => {
    let finalOrder: Order | null = null;
    
    await adminDb.runTransaction(async (transaction) => {
        const { shopId, totalAmount, paymentType, amountPaid = 0, items } = input;

        // 1. Get current shop data to calculate new outstanding amount
        const shopRef = adminDb.collection("shops").doc(shopId);
        const shopDoc = await transaction.get(shopRef);
        if (!shopDoc.exists) {
            throw new Error(`Shop with ID ${shopId} not found.`);
        }
        const shopData = shopDoc.data() as Shop;
        const previousOutstandingAmount = shopData.outstandingAmount || 0;

        let newOutstandingAmount = previousOutstandingAmount;
        const outstandingForThisOrder = paymentType === 'credit' ? totalAmount - amountPaid : 0;
        if (paymentType === 'credit') {
            newOutstandingAmount += outstandingForThisOrder;
        }

        // 2. Validate stock and prepare product updates
        const productUpdates: { ref: FirebaseFirestore.DocumentReference, newStock: number }[] = [];
        for (const item of items) {
            const productRef = adminDb.collection("products").doc(item.productId);
            const productDoc = await transaction.get(productRef);
            if (!productDoc.exists) {
                throw new Error(`Product with ID ${item.productId} not found.`);
            }
            const productData = productDoc.data() as Product;
            const piecesPerBox = productData.piecesPerBox || 1;
            const piecesRequested = item.pricingUnit === 'box' ? item.quantity * piecesPerBox : item.quantity;
            
            if (productData.currentStock < piecesRequested) {
                throw new Error(`Not enough stock for ${productData.name}. Available: ${productData.currentStock} pieces, Requested: ${piecesRequested} pieces`);
            }
            const newStock = productData.currentStock - piecesRequested;
            productUpdates.push({ ref: productRef, newStock });
        }

        // 3. Apply all updates
        for (const { ref, newStock } of productUpdates) {
            transaction.update(ref, { currentStock: newStock });
        }
        transaction.update(shopRef, { outstandingAmount: newOutstandingAmount });

        // 4. Create the order document
        const orderDocRef = adminDb.collection("orders").doc();
        
        finalOrder = {
          id: orderDocRef.id,
          orderId: `ORD-${orderDocRef.id.substring(0, 6).toUpperCase()}${Date.now().toString().slice(-4)}`,
          orderBookerId: input.orderBookerId,
          orderBookerName: input.orderBookerName,
          shopId: input.shopId,
          shopName: input.shopName,
          storeId: input.storeId,
          date: Timestamp.now().toDate().toISOString(),
          items: input.items,
          paymentType: input.paymentType,
          subtotal: input.subtotal,
          totalAmount: input.totalAmount,
          amountPaid: paymentType === 'full' ? totalAmount : amountPaid,
          outstandingAmountForThisOrder,
        };

        transaction.set(orderDocRef, finalOrder);
    });

    if (!finalOrder) {
        throw new Error("Transaction failed and order could not be created.");
    }
    
    return finalOrder;
  }
);
