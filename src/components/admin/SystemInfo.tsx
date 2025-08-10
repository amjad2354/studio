
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { HelpCircle } from 'lucide-react';

const InfoSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-6">
    <h2 className="text-xl font-semibold text-primary mb-3 pb-2 border-b-2 border-primary/20">{title}</h2>
    <div className="prose prose-sm max-w-none text-muted-foreground">{children}</div>
  </div>
);

const BulletPoint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <li className="mb-2 list-disc ml-5">{children}</li>
);

export default function SystemInfo() {
  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline flex items-center">
          <HelpCircle className="mr-2 h-6 w-6 text-primary" /> System & Company Information
        </CardTitle>
        <CardDescription>
          This document outlines the core business logic and functional requirements of the digital ledger system.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <InfoSection title="Part 1: System and Company Information">
          <p>
            This is a comprehensive digital ledger system designed for a sole distribution company.
            This company acts as an intermediary, selling products from various manufacturing companies to numerous independent distributor companies.
            The products include a variety of goods like biscuits, cakes, and beverages.
          </p>
        </InfoSection>

        <InfoSection title="Part 2: Core Ledger Functionality">
          <p>
            The system must be capable of generating a separate, dedicated ledger for each distributor company. When a distributor places an order, the system needs to perform the following steps automatically:
          </p>
          <ul>
            <BulletPoint>
              <strong>Product and Promotion Check:</strong> Before finalizing the order, the system must check a real-time database for any active promotions, discounts, or special offers on the ordered products. These promotions are provided by the original product-making companies. The system should apply the most beneficial discount available for that product at the time of the order.
            </BulletPoint>
            <BulletPoint>
              <strong>Order Entry and Pricing:</strong> The system must record the full details of the order, including product name, quantity, original price, and the final price after any discounts or promotions are applied. The total amount must be calculated automatically.
            </BulletPoint>
            <BulletPoint>
              <strong>Payment and Adjustment Tracking:</strong> The ledger must accurately track all payments received from the distributor. It must also record and itemize any adjustments made to the total balance, such as: partial payments, credit notes, rebates, and any other financial adjustments.
            </BulletPoint>
            <BulletPoint>
              <strong>Order Fulfillment:</strong> Once all checks are complete and the order is financially reconciled (either fully paid or on an agreed credit term), the system must mark the order as fulfilled.
            </BulletPoint>
          </ul>
        </InfoSection>

        <InfoSection title="Part 3: Ledger Output and Structure">
          <p>
            The final ledger for each distributor should be structured clearly and contain, at minimum, the following columns:
          </p>
          <ul className="list-disc ml-5 space-y-2">
              <li><strong>Date:</strong> The date of the transaction.</li>
              <li><strong>Transaction Type:</strong> (e.g., Order, Payment, Adjustment).</li>
              <li><strong>Order/Invoice Number:</strong> A unique identifier for each transaction.</li>
              <li><strong>Product Details:</strong> A clear description of the products ordered.</li>
              <li><strong>Quantity:</strong> The number of units ordered.</li>
              <li><strong>Unit Price:</strong> The original price per unit.</li>
              <li><strong>Discount/Promotion Applied:</strong> A breakdown of any discounts or promotions, with a clear note on their source (i.e., which product-making company provided it).</li>
              <li><strong>Total Amount (Pre-Tax):</strong> The subtotal of the order.</li>
              <li><strong>Payment Received:</strong> The amount paid by the distributor for that transaction.</li>
              <li><strong>Balance:</strong> The running total balance owed by or to the distributor.</li>
          </ul>
        </InfoSection>
      </CardContent>
    </Card>
  );
}
