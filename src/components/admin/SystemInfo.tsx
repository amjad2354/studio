
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { HelpCircle, Download } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const InfoSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-6">
    <h2 className="text-xl font-semibold text-primary mb-3 pb-2 border-b-2 border-primary/20">{title}</h2>
    <div className="prose prose-sm max-w-none text-muted-foreground space-y-3">{children}</div>
  </div>
);

const BulletPoint: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <li className="mb-2 list-disc ml-5">{children}</li>
);

export default function SystemInfo() {

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    let yPos = 20;

    const addSection = (title: string, content: string[]) => {
      if (yPos > 250) {
        doc.addPage();
        yPos = 20;
      }
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text(title, 14, yPos);
      yPos += 10;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      content.forEach(line => {
        const splitLines = doc.splitTextToSize(line, 180);
        splitLines.forEach((splitLine: string) => {
          if (yPos > 280) {
            doc.addPage();
            yPos = 20;
          }
          doc.text(splitLine, 14, yPos);
          yPos += 5;
        });
        yPos += 2; // Extra space between points
      });
      yPos += 5; // Extra space between sections
    };
    
    doc.setFontSize(22);
    doc.text("KM-Company Application Operating Manual", 105, 15, { align: 'center' });

    addSection("1. Introduction", [
        "This document provides a comprehensive guide to the functionalities of the KM Company Pvt Ltd digital ledger and distribution management system. The application is designed to streamline operations for a sole distribution company, managing inventory, sales, personnel, and finances from a centralized admin dashboard."
    ]);
    addSection("2. Admin Dashboard Overview", [
        "- The main dashboard provides a high-level summary of all key business metrics, including total products, personnel, sub-distributors (SDs), and sales figures for the current month.",
        "- It serves as the central navigation hub, offering quick access to all management modules.",
        "- Pending sign-up requests from new users (TSOs, Admins) are displayed prominently for immediate action."
    ]);
    addSection("3. Core Management Modules", [
      "3.1. User Management:",
      "   - TSO Management: View, edit, or remove Territory Sales Officers (TSOs). Key functions include assigning TSOs to specific stores.",
      "   - Delivery Men Management: Manage the profiles of delivery personnel, including their contact details and vehicle information.",
      "3.2. Territory & Customer Management:",
      "   - Area Management: Define geographical sales territories.",
      "   - Store Management: Manage warehouses or storage locations from which inventory is dispatched.",
      "   - Sub-Distributor (SD) Management: Add, edit, and view details of all SDs. Each SD is assigned to a specific area and has a running outstanding balance and wallet balance.",
      "3.3. Product & Inventory Management:",
      "   - Company Management: Manage partner manufacturing companies that supply the products.",
      "   - Product List: Add or edit product details, including SKU, pricing (invoice and retail), boxes per carton, and assign them to a supplier company and a primary store.",
      "   - Company Invoices: Receive new stock into inventory by creating an invoice that details products received from a supplier company. This automatically updates the stock levels for the selected products in the chosen store."
    ]);
    addSection("4. Sales & Operations Workflow", [
        "4.1. Daily Assignments: Before sales can occur, an admin must create a 'Daily Assignment' for a delivery man. This assignment links the delivery man to specific TSOs and Areas for a single day, defining their operational route.",
        "4.2. Order Creation (TSO Role): TSOs use the 'New Order' screen to place orders on behalf of SDs. The system automatically calculates prices, taxes, and trade offers.",
        "4.3. Order Management (Admin): Admins can view all orders across the system in the 'All Orders' log. They have the ability to view detailed bills, edit existing orders, or delete orders (which correctly reverts inventory and SD balances).",
        "4.4. Returns Management: Process product returns against a delivery man's daily assignment. The system allows specifying returned quantities for items from specific orders, automatically adjusting product stock and the relevant SD's outstanding balance."
    ]);
     addSection("5. Financial Management", [
        "5.1. Payment Management: This module provides a comprehensive financial overview. Key features include:",
        "   - Financials at a Glance: View total balances for all receiving accounts (Banks, Mobile Wallets), total outstanding debt, and daily/monthly expense summaries.",
        "   - SD Receivables: Manually record payments received from SDs against their outstanding balances.",
        "   - Expense Vouchers: Create and log various types of business expenses, such as payments to supplier companies, fuel costs, employee salaries, utility bills, and maintenance costs. Each voucher deducts the amount from a selected source account.",
        "5.2. SD Ledger: A dedicated section to generate a detailed, transaction-by-transaction ledger for any Sub-Distributor. It shows all orders, payments, and manual adjustments, providing a clear history of their account."
    ]);
     addSection("6. Reporting & Analytics", [
        "6.1. System Reports: A powerful module to generate various reports based on a selected store and date range:",
        "   - Inventory Report: View current stock levels for all products in the selected store.",
        "   - Orders Report: Summarizes order volumes and values, filterable by TSO and area.",
        "   - Payments Report: Tracks all payments received through orders.",
        "   - Billing Report: A detailed financial log of all orders, including subtotals, totals, amounts paid, and outstanding balances.",
        "   - Accounts Ledger: Provides a detailed transaction history (debits/credits) for any of the company's financial accounts.",
        "6.2. Performance Reports: Analyze the performance of TSOs based on the number of orders, total items booked, total load (in cartons), and total billing amount generated within a selected date range."
    ]);
    doc.save("KM-Company_Operating_Manual.pdf");
  };

  return (
    <Card className="shadow-lg">
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
            <CardTitle className="text-2xl font-headline flex items-center">
            <HelpCircle className="mr-2 h-6 w-6 text-primary" /> System Operating Manual
            </CardTitle>
            <CardDescription>
            This document outlines the core business logic and functional requirements of the system.
            </CardDescription>
        </div>
        <Button onClick={handleDownloadPdf}>
            <Download className="mr-2 h-4 w-4" /> Download PDF Manual
        </Button>
      </CardHeader>
      <CardContent>
        <InfoSection title="1. Introduction">
          <p>
            This document provides a comprehensive guide to the functionalities of the KM Company Pvt Ltd digital ledger and distribution management system. The application is designed to streamline operations for a sole distribution company, managing inventory, sales, personnel, and finances from a centralized admin dashboard.
          </p>
        </InfoSection>

        <InfoSection title="2. Admin Dashboard Overview">
          <ul>
            <BulletPoint>
              The main dashboard provides a high-level summary of all key business metrics, including total products, personnel, sub-distributors (SDs), and sales figures for the current month.
            </BulletPoint>
            <BulletPoint>
              It serves as the central navigation hub, offering quick access to all management modules.
            </BulletPoint>
            <BulletPoint>
              Pending sign-up requests from new users (TSOs, Admins) are displayed prominently for immediate action.
            </BulletPoint>
          </ul>
        </InfoSection>

        <InfoSection title="3. Core Management Modules">
            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">3.1. User Management</h3>
            <ul>
                <BulletPoint><strong>TSO Management:</strong> View, edit, or remove Territory Sales Officers (TSOs). Key functions include assigning TSOs to specific stores.</BulletPoint>
                <BulletPoint><strong>Delivery Men Management:</strong> Manage the profiles of delivery personnel, including their contact details and vehicle information.</BulletPoint>
            </ul>

            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">3.2. Territory & Customer Management</h3>
            <ul>
                <BulletPoint><strong>Area Management:</strong> Define geographical sales territories.</BulletPoint>
                <BulletPoint><strong>Store Management:</strong> Manage warehouses or storage locations from which inventory is dispatched.</BulletPoint>
                <BulletPoint><strong>Sub-Distributor (SD) Management:</strong> Add, edit, and view details of all SDs. Each SD is assigned to a specific area and has a running outstanding balance and wallet balance.</BulletPoint>
            </ul>
            
            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">3.3. Product & Inventory Management</h3>
            <ul>
                <BulletPoint><strong>Company Management:</strong> Manage partner manufacturing companies that supply the products.</BulletPoint>
                <BulletPoint><strong>Product List:</strong> Add or edit product details, including SKU, pricing (invoice and retail), boxes per carton, and assign them to a supplier company and a primary store.</BulletPoint>
                <BulletPoint><strong>Company Invoices:</strong> Receive new stock into inventory by creating an invoice that details products received from a supplier company. This automatically updates the stock levels for the selected products in the chosen store.</BulletPoint>
            </ul>
        </InfoSection>

        <InfoSection title="4. Sales & Operations Workflow">
           <ul>
                <BulletPoint><strong>Daily Assignments:</strong> Before sales can occur, an admin must create a 'Daily Assignment' for a delivery man. This assignment links the delivery man to specific TSOs and Areas for a single day, defining their operational route.</BulletPoint>
                <BulletPoint><strong>Order Creation (TSO Role):</strong> TSOs use the 'New Order' screen to place orders on behalf of SDs. The system automatically calculates prices, taxes, and trade offers.</BulletPoint>
                <BulletPoint><strong>Order Management (Admin):</strong> Admins can view all orders across the system in the 'All Orders' log. They have the ability to view detailed bills, edit existing orders, or delete orders (which correctly reverts inventory and SD balances).</BulletPoint>
                <BulletPoint><strong>Returns Management:</strong> Process product returns against a delivery man's daily assignment. The system allows specifying returned quantities for items from specific orders, automatically adjusting product stock and the relevant SD's outstanding balance.</BulletPoint>
           </ul>
        </InfoSection>
        
        <InfoSection title="5. Financial Management">
            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">5.1. Payment Management</h3>
            <ul>
                <BulletPoint><strong>Financials at a Glance:</strong> View total balances for all receiving accounts (Banks, Mobile Wallets), total outstanding debt, and daily/monthly expense summaries.</BulletPoint>
                <BulletPoint><strong>SD Receivables:</strong> Manually record payments received from SDs against their outstanding balances.</BulletPoint>
                <BulletPoint><strong>Expense Vouchers:</strong> Create and log various types of business expenses, such as payments to supplier companies, fuel costs, employee salaries, utility bills, and maintenance costs. Each voucher deducts the amount from a selected source account.</BulletPoint>
            </ul>
            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">5.2. SD Ledger</h3>
            <ul>
                <BulletPoint>A dedicated section to generate a detailed, transaction-by-transaction ledger for any Sub-Distributor. It shows all orders, payments, and manual adjustments, providing a clear history of their account.</BulletPoint>
            </ul>
        </InfoSection>

        <InfoSection title="6. Reporting & Analytics">
             <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">6.1. System Reports</h3>
            <ul>
                <BulletPoint>A powerful module to generate various reports based on a selected store and date range:</BulletPoint>
                <ul className="list-[circle] ml-6 mt-2 space-y-1">
                    <li><strong>Inventory Report:</strong> View current stock levels for all products in the selected store.</li>
                    <li><strong>Orders Report:</strong> Summarizes order volumes and values, filterable by TSO and area.</li>
                    <li><strong>Payments Report:</strong> Tracks all payments received through orders.</li>
                    <li><strong>Billing Report:</strong> A detailed financial log of all orders, including subtotals, totals, amounts paid, and outstanding balances.</li>
                    <li><strong>Accounts Ledger:</strong> Provides a detailed transaction history (debits/credits) for any of the company's financial accounts.</li>
                </ul>
            </ul>
            <h3 className="text-lg font-semibold text-foreground mt-4 mb-2">6.2. Performance Reports</h3>
            <ul>
                <BulletPoint>Analyze the performance of TSOs based on the number of orders, total items booked, total load (in cartons), and total billing amount generated within a selected date range.</BulletPoint>
            </ul>
        </InfoSection>
      </CardContent>
    </Card>
  );
}
