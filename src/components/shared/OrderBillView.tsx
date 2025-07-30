
'use client';
import type { Order } from '@/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';

interface OrderBillViewProps {
  order: Order;
}

export default function OrderBillView({ order }: OrderBillViewProps) {
  if (!order) return null;

  return (
    <div id={`bill-${order.id}`} className="p-4 sm:p-6 bg-white text-black font-sans text-sm printable-area">
      <style type="text/css" media="print">
        {`
          @page { size: auto; margin: 0mm; }
          body { background-color: #FFFFFF; }
          .printable-area { margin: 20px; }
          .no-print { display: none; }
        `}
      </style>
      <header className="text-center mb-4">
        <h1 className="text-2xl font-bold uppercase tracking-wider">KM-Company</h1>
        <p className="text-gray-600">Contact: 0341-3551934</p>
      </header>
      <Separator className="my-4 bg-gray-300" />
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <h3 className="font-semibold text-gray-800">Bill To:</h3>
          <p className="font-medium">{order.sdName}</p>
        </div>
        <div className="text-right">
          <p><strong className="text-gray-800">Invoice #:</strong> {order.orderId || `ORD-${order.id.substring(0, 6).toUpperCase()}`}/{new Date(order.date).getFullYear()}</p>
          <p><strong className="text-gray-800">Date:</strong> {new Date(order.date).toLocaleString()}</p>
          <p><strong className="text-gray-800">TSO:</strong> {order.tsoName}</p>
          <p><strong className="text-gray-800">Tax Status:</strong> <span className="capitalize">{order.taxStatus}</span></p>
        </div>
      </div>
      
      <div className="mt-4">
        <Table>
          <TableHeader>
            <TableRow className="bg-gray-100">
              <TableHead className="text-gray-800">Item</TableHead>
              <TableHead className="text-center text-gray-800">Qty (Box/Piece)</TableHead>
              <TableHead className="text-right text-gray-800">Subtotal</TableHead>
              <TableHead className="text-right text-gray-800">Discount</TableHead>
              <TableHead className="text-right text-gray-800">Tax</TableHead>
              <TableHead className="text-right text-gray-800">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((item, index) => (
              <TableRow key={`${item.productId}-${index}`} className="border-b-gray-200">
                <TableCell className="font-medium">{item.productName}</TableCell>
                <TableCell className="text-center">{item.boxQuantity || 0} / {item.pieceQuantity || 0}</TableCell>
                <TableCell className="text-right">Rs. {item.itemSubtotal.toFixed(2)}</TableCell>
                <TableCell className="text-right text-red-500">- Rs. {item.itemDiscount.toFixed(2)}</TableCell>
                <TableCell className="text-right text-blue-500">+ Rs. {(item.taxAmount || 0).toFixed(2)}</TableCell>
                <TableCell className="text-right font-semibold">Rs. {(item.totalPrice + (item.taxAmount || 0)).toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell colSpan={5} className="text-right font-semibold text-gray-700">Subtotal</TableCell>
              <TableCell className="text-right">Rs. {(order.subtotal || 0).toFixed(2)}</TableCell>
            </TableRow>
            {(order.discountAmount || 0) > 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-right font-semibold text-gray-700">Total Discount</TableCell>
                <TableCell className="text-right text-red-600">- Rs. {(order.discountAmount || 0).toFixed(2)}</TableCell>
              </TableRow>
            )}
             <TableRow>
              <TableCell colSpan={5} className="text-right font-semibold text-gray-700">Total Tax</TableCell>
              <TableCell className="text-right text-blue-600">+ Rs. {(order.totalTaxAmount || 0).toFixed(2)}</TableCell>
            </TableRow>
            <TableRow className="font-bold text-base bg-gray-100">
              <TableCell colSpan={5} className="text-right text-gray-800">Grand Total</TableCell>
              <TableCell className="text-right">Rs. {(order.totalAmount || 0).toFixed(2)}</TableCell>
            </TableRow>
             <TableRow>
              <TableCell colSpan={5} className="text-right font-semibold text-gray-700">Amount Paid ({order.paymentType.replace('_', ' ')})</TableCell>
              <TableCell className="text-right">Rs. {(order.amountPaid || 0).toFixed(2)}</TableCell>
            </TableRow>
             <TableRow>
              <TableCell colSpan={5} className="text-right font-bold text-gray-700">Balance Due</TableCell>
              <TableCell className="text-right text-red-600 font-bold">Rs. {(order.outstandingAmountForThisOrder || 0).toFixed(2)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <footer className="mt-8 pt-4 border-t border-gray-300 text-center text-xs text-gray-500">
        <p>Thank you for your business!</p>
        <p>Generated by KM-Company</p>
      </footer>
    </div>
  );
}
