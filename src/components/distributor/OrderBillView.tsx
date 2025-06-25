
"use client";
import React from 'react';
import type { Order } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { Building } from 'lucide-react'; // Using Building for StockFlow logo

interface OrderBillViewProps {
  order: Order;
}

function getDiscountLabel(order: Order): string {
    if (!order.discount || order.discount <= 0) {
        return 'Discount:';
    }
    switch (order.discountType) {
        case 'percentage':
            return `Discount (${order.discountValue}%):`;
        case 'per_piece':
            return `Discount (Rs. ${order.discountValue}/piece):`;
        case 'per_box':
            return `Discount (Rs. ${order.discountValue}/box):`;
        case 'fixed':
        default:
            return 'Discount:';
    }
}

export default function OrderBillView({ order }: OrderBillViewProps) {
  return (
    <div className="print-bill-container p-6 bg-white text-black" id={`bill-${order.id}`}>
      <header className="flex justify-between items-center mb-6">
        <div className="flex items-center">
          <Building className="h-10 w-10 text-blue-600 mr-3" />
          <div>
            <h1 className="text-3xl font-bold text-blue-700 font-headline">StockFlow</h1>
            <p className="text-sm text-gray-600">Your Trusted Distribution Partner</p>
          </div>
        </div>
        <div className="text-right">
          <h2 className="text-2xl font-semibold">Order Bill / Invoice</h2>
          <p className="text-sm">Invoice ID: {order.orderId || order.id}</p>
          <p className="text-sm">Date: {new Date(order.date).toLocaleDateString()}</p>
        </div>
      </header>

      <Separator className="my-6" />

      <div className="grid grid-cols-2 gap-6 mb-6">
        <div>
          <h3 className="font-semibold text-gray-700 mb-1">Billed To:</h3>
          <p className="font-medium">{order.shopName || `Shop ID: ${order.shopId}`}</p>
          {/* Add shop address if available */}
          {/* <p>123 Main Street, Anytown, USA</p> */}
        </div>
        <div className="text-right">
          <h3 className="font-semibold text-gray-700 mb-1">Order Booker:</h3>
          <p className="font-medium">{order.orderBookerName || `ID: ${order.orderBookerId}`}</p>
        </div>
      </div>

      <Table className="mb-6">
        <TableHeader>
          <TableRow className="bg-gray-100">
            <TableHead className="w-[50px]">#</TableHead>
            <TableHead>Product Name</TableHead>
            <TableHead>Unit</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Unit Price</TableHead>
            <TableHead className="text-right">Total Price</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {order.items.map((item, index) => (
            <TableRow key={item.productId}>
              <TableCell>{index + 1}</TableCell>
              <TableCell className="font-medium">{item.productName}</TableCell>
              <TableCell className="capitalize">{item.pricingUnit}</TableCell>
              <TableCell className="text-right">{item.quantity}</TableCell>
              <TableCell className="text-right">Rs. {item.unitPrice.toFixed(2)}</TableCell>
              <TableCell className="text-right">Rs. {item.totalPrice.toFixed(2)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex justify-end mb-6">
        <div className="w-full max-w-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-gray-600">Subtotal:</span>
            <span className="font-medium">Rs. {order.subtotal.toFixed(2)}</span>
          </div>
          {order.discount && order.discount > 0 && (
            <div className="flex justify-between">
              <span className="text-gray-600">{getDiscountLabel(order)}</span>
              <span className="font-medium text-green-600">- Rs. {(order.discount).toFixed(2)}</span>
            </div>
          )}
          <Separator className="my-2" />
          <div className="flex justify-between text-lg font-bold">
            <span>Total Amount Due:</span>
            <span>Rs. {order.totalAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>
      
      <Separator className="my-6" />

      <div>
        <h3 className="font-semibold text-gray-700 mb-1">Payment Details:</h3>
        <p>Payment Type: <span className="font-medium capitalize">{order.paymentType}</span></p>
        {order.paymentType === 'credit' && (
          <>
            <p>Amount Paid: <span className="font-medium">Rs. {(order.amountPaid || 0).toFixed(2)}</span></p>
            <p>Outstanding for this order: <span className="font-medium text-red-600">Rs. {order.outstandingAmountForThisOrder.toFixed(2)}</span></p>
          </>
        )}
         {order.paymentType === 'full' && (
            <p>Amount Paid: <span className="font-medium">Rs. {order.totalAmount.toFixed(2)}</span></p>
        )}
      </div>

      <footer className="mt-12 pt-6 border-t text-center text-sm text-gray-500">
        <p>Thank you for your business!</p>
        <p>StockFlow Solutions | (123) 456-7890 | contact@stockflow.example.com</p>
      </footer>

      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print-bill-container, .print-bill-container * {
            visibility: visible;
          }
          .print-bill-container {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          /* Hide buttons or other non-printable elements */
          .no-print {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
