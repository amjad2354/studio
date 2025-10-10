

'use client';
import type { Order, Product, SubDistributor } from '@/types';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import { format } from 'date-fns';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import React, { useState, useEffect } from 'react';

interface OrderBillViewProps {
  order: Order;
  products?: Product[];
}

// Updated numberToWords function
const numberToWords = (num: number): string => {
    if (num === 0) return "Zero";

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
    const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const thousands = ['', 'Thousand', 'Million', 'Billion'];

    const numToWords = (n: number): string => {
        if (n < 10) return ones[n];
        if (n < 20) return teens[n - 10];
        if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
        if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + numToWords(n % 100) : '');
        return '';
    };

    const numStr = Math.floor(num).toString();
    const chunks = [];
    for (let i = numStr.length; i > 0; i -= 3) {
        chunks.push(numStr.substring(Math.max(0, i - 3), i));
    }

    if (chunks.length === 0) return '';
    if (chunks.length > thousands.length) return 'Number is too large to convert.';

    let words = chunks.map((chunk, i) => {
        if (chunk === '000') return '';
        return numToWords(parseInt(chunk)) + (i > 0 ? ' ' + thousands[i] : '');
    }).filter(Boolean).reverse().join(' ');

    return `Rupees ${words} Only`;
};


export default function OrderBillView({ order, products = [] }: OrderBillViewProps) {
  const [sdDetails, setSdDetails] = useState<SubDistributor | null>(null);

  useEffect(() => {
    const fetchSdDetails = async () => {
      if (order.sdId) {
        const sdDoc = await getDoc(doc(db, 'sds', order.sdId));
        if (sdDoc.exists()) {
          setSdDetails({ id: sdDoc.id, ...sdDoc.data() } as SubDistributor);
        }
      }
    };
    fetchSdDetails();
  }, [order.sdId]);

  if (!order) return null;
  
  const totals = order.items.reduce((acc, item) => {
    acc.cartons += item.cartonQuantity || 0;
    acc.totalBoxes += item.totalBoxes || 0;
    acc.distPrice += item.distPriceExclGst || 0;
    acc.totalGst += item.totalGst || 0;
    acc.grossValue += item.grossValue || 0;
    acc.advanceTax += item.advanceTax || 0;
    acc.netAmount += item.netAmount || 0;
    acc.tradeOfferFixed += Number(item.tradeOfferFixed || 0);
    return acc;
  }, {
    cartons: 0,
    totalBoxes: 0,
    distPrice: 0,
    totalGst: 0,
    grossValue: 0,
    advanceTax: 0,
    netAmount: 0,
    tradeOfferFixed: 0,
  });

  const balanceAmount = order.totalAmount - order.amountPaid;

  return (
    <div id={`bill-${order.id}`} className="p-4 bg-white text-black font-sans text-[10px] printable-area">
      <style type="text/css" media="print">
        {`
          @page { size: A4 landscape; margin: 0; }
          body { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .printable-area { margin: 20px; }
          .no-print { display: none; }
          table { border-collapse: collapse; width: 100%; }
          th, td { border: 1px solid #000; padding: 4px; }
          th { background-color: #f2f2f2 !important; }
        `}
      </style>
      
      <header className="mb-2">
         <p className="text-left text-xs">Printed Date & Time : {format(new Date(), 'dd-MM-yyyy HH:mm')}</p>
        <h1 className="text-lg font-bold text-left">KM Company Pvt Ltd Islamabad</h1>
      </header>
      
      <div className="grid grid-cols-2 gap-x-8 text-xs">
        <div>
            <p><strong>Sole Address:</strong> Plot # 1, Sher Shah Sori Road, Jhangi Syeden, Islamabad</p>
            <p><strong>Sole Cell #:</strong> 0315-5991902, 0333-5005112</p>
            <p><strong>N.T.N No:</strong> 84794333</p>
            <p><strong>Sales Tax #:</strong> 3277876301265</p>
        </div>
        <div className="text-left flex flex-col">
            <div className="flex-grow">
                <p><strong>M/S:</strong> {sdDetails?.id || order.sdId}-{order.sdName}</p>
                <p><strong>SD Address:</strong> {sdDetails?.location || 'N/A'}</p>
                <p><strong>Town:</strong> {sdDetails?.areaName || 'N/A'}</p>
                <p><strong>STRN Status:</strong> {sdDetails?.strnStatus || 'N/A'}</p>
                <p><strong>SD Cell #:</strong> {sdDetails?.contactPhone || 'N/A'}</p>
                <p><strong>CNIC:</strong> {sdDetails?.cnic || 'N/A'}</p>
            </div>
             <div className="mt-2 space-y-1">
                <p><strong>Invoice #:</strong> {order.orderId}</p>
                <p><strong>Order Date/Day:</strong> {format(new Date(order.date), 'dd MMMM yyyy / eeee')}</p>
                <p><strong>Delivery Date:</strong> {format(new Date(order.date), 'dd MMMM yyyy / eeee')}</p>
            </div>
        </div>
      </div>

      <div className="mt-2 border-y border-black py-1 grid grid-cols-4 gap-x-4 text-xs">
          <p><strong>N.T.N NO:</strong> {sdDetails?.ntnNumber || 'N/A'}</p>
          <p><strong>Sales Tax #:</strong> {sdDetails?.salesTaxNumber || 'N/A'}</p>
          <p><strong>Customer Status:</strong> {sdDetails?.customerStatus || 'N/A'}</p>
          <p><strong>CNIC:</strong> {sdDetails?.cnic || 'N/A'}</p>
      </div>
      
      <div className="mt-2">
        <Table className="border border-black">
          <TableHeader>
            <TableRow className="bg-gray-200 text-black">
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">S.No</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">SKU Code</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Batch Code</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle w-24">SKU Description</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Pack Size</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Qty Boxes</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Total Cartons</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">F.O.C Qty</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Dist. Price Excl Gst</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">GST 18%</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Further 4%</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Total GST</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Gross Value</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Advance Tax</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Trade Offer (Per Box)</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Trader Offer (Fixed)</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Net Amount</TableHead>
              <TableHead className="p-1 border border-black h-auto text-center font-bold text-black text-[9px] align-middle">Retail Price</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {order.items.map((item, index) => (
              <TableRow key={`${item.productId}-${index}`} className="border-b-black">
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{index + 1}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{products.find(p=>p.id === item.productId)?.sku || ''}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.batchCode || '-'}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.productName}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.packSize || 0}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.totalBoxes || 0}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.cartonQuantity || 0}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px] align-middle">{item.focQuantity || 0}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.distPriceExclGst || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.gst18 || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.furtherTax4 || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.totalGst || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.grossValue || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.advanceTax || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{item.tradeOfferType !== 'none' && typeof item.tradeOfferValue === 'number' ? `${item.tradeOfferValue.toFixed(2)}${item.tradeOfferType === 'percentage' ? '%' : ''}` : '0.00'}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(Number(item.tradeOfferFixed) || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle font-bold">{(item.netAmount || 0).toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px] align-middle">{(item.retailPrice || 0).toFixed(2)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="font-bold bg-gray-100">
                <TableCell colSpan={5} className="p-1 border border-black text-center text-[9px]">Total Items</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px]">{totals.totalBoxes}</TableCell>
                <TableCell className="p-1 border border-black text-center text-[9px]">{totals.cartons}</TableCell>
                <TableCell className="p-1 border border-black text-[9px]"></TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.distPrice.toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-[9px]"></TableCell>
                <TableCell className="p-1 border border-black text-[9px]"></TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.totalGst.toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.grossValue.toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.advanceTax.toFixed(2)}</TableCell>
                 <TableCell className="p-1 border border-black text-[9px]"></TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.tradeOfferFixed.toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-right text-[9px]">{totals.netAmount.toFixed(2)}</TableCell>
                <TableCell className="p-1 border border-black text-[9px]"></TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      
      <footer className="mt-4 text-xs">
        <div className="w-1/2">
            <p className="font-bold">Discount Details</p>
            <div className="border border-black p-1">
                <div className="flex justify-between">
                    <span>Trade Offer:</span>
                    <span>{(order.discountAmount || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                    <span>Special To/Disc:</span>
                    <span>0.00</span>
                </div>
            </div>
        </div>
        <div className="mt-2 space-y-1">
            <p><strong>Rupees in Words:</strong> {numberToWords(totals.netAmount)}</p>
            <p><strong>Amount Paid:</strong> Rs. {order.amountPaid.toFixed(2)}</p>
            <p><strong>Balance Amount:</strong> Rs. {balanceAmount.toFixed(2)}</p>
            <p className="mt-1"><strong>Bilty No Against Invoice:</strong> ________________</p>
        </div>
        <div className="mt-8">
            <p><strong>Signature:</strong> ________________</p>
        </div>
      </footer>
    </div>
  );
}
