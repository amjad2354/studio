
"use client";
import React from 'react';
import type { Delivery } from '@/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { Building } from 'lucide-react'; // Using Building for StockFlow logo

interface BillViewProps {
  delivery: Delivery;
}

export default function BillView({ delivery }: BillViewProps) {
  return (
    <div className="print-bill-container p-6 bg-white text-black" id={`bill-${delivery.id}`}>
      <header className="flex justify-between items-center mb-6">
        <div className="flex items-center">
          <Building className="h-10 w-10 text-blue-600 mr-3" />
          <div>
            <h1 className="text-3xl font-bold text-blue-700 font-headline">StockFlow</h1>
            <p className="text-sm text-gray-600">Your Trusted Distribution Partner</p>
          </div>
        </div>
        <div className="text-right">
          <h2 className="text-2xl font-semibold">Delivery Bill / Invoice</h2>
          <p className="text-sm">Invoice ID: {delivery.deliveryId || delivery.id}</p>
          <p className="text-sm">Date: {new Date(delivery.date).toLocaleDateString()}</p>
        </div>
      </header>

      <Separator className="my-6" />

      <div className="grid grid-cols-2 gap-6 mb-6">
        <div>
          <h3 className="font-semibold text-gray-700 mb-1">Billed To:</h3>
          <p className="font-medium">{delivery.shopName || `Shop ID: ${delivery.shopId}`}</p>
          {/* Add shop address if available */}
          {/* <p>123 Main Street, Anytown, USA</p> */}
        </div>
        <div className="text-right">
          <h3 className="font-semibold text-gray-700 mb-1">Distributor:</h3>
          <p className="font-medium">Distributor ID: {delivery.distributorId}</p>
          {/* Add distributor name/details if available */}
        </div>
      </div>

      <Table className="mb-6">
        <TableHeader>
          <TableRow className="bg-gray-100">
            <TableHead className="w-[50px]">#</TableHead>
            <TableHead>Product Name</TableHead>
            <TableHead className="text-right">Quantity</TableHead>
            <TableHead className="text-right">Unit Price</TableHead>
            <TableHead className="text-right">Total Price</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {delivery.items.map((item, index) => (
            <TableRow key={item.productId}>
              <TableCell>{index + 1}</TableCell>
              <TableCell className="font-medium">{item.productName}</TableCell>
              <TableCell className="text-right">{item.quantity}</TableCell>
              <TableCell className="text-right">Rs. {item.unitPrice.toFixed(2)}</TableCell>
              <TableCell className="text-right">Rs. {item.totalPrice.toFixed(2)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex justify-end mb-6">
        <div className="w-full max-w-xs">
          <div className="flex justify-between py-1">
            <span className="text-gray-600">Subtotal:</span>
            <span className="font-medium">Rs. {delivery.totalAmount.toFixed(2)}</span>
          </div>
          {/* Add Tax/Discount if applicable */}
          <Separator className="my-2" />
          <div className="flex justify-between py-1 text-lg font-bold">
            <span>Total Amount Due:</span>
            <span>Rs. {delivery.totalAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>
      
      <Separator className="my-6" />

      <div>
        <h3 className="font-semibold text-gray-700 mb-1">Payment Details:</h3>
        <p>Payment Type: <span className="font-medium capitalize">{delivery.paymentType}</span></p>
        {delivery.paymentType === 'credit' && (
          <>
            <p>Amount Paid: <span className="font-medium">Rs. {(delivery.amountPaid || 0).toFixed(2)}</span></p>
            <p>Outstanding for this delivery: <span className="font-medium text-red-600">Rs. {delivery.outstandingAmountForThisDelivery.toFixed(2)}</span></p>
          </>
        )}
         {delivery.paymentType === 'full' && (
            <p>Amount Paid: <span className="font-medium">Rs. {delivery.totalAmount.toFixed(2)}</span></p>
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
