
"use client";
import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, HelpCircle } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { useToast } from '@/hooks/use-toast';

export default function OperatingManual() {
  const { toast } = useToast();

  const handleDownload = () => {
    try {
      const doc = new jsPDF('p', 'mm', 'a4');
      const content = document.getElementById('manual-content-table');
      if (!content) {
        toast({ title: 'Error', description: 'Could not find manual content to download.', variant: 'destructive' });
        return;
      }

      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text("Laraib Traders Operating Manual", doc.internal.pageSize.getWidth() / 2, 20, { align: 'center' });
      
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      doc.text("Contact: 0341-3551934", doc.internal.pageSize.getWidth() / 2, 26, { align: 'center' });
      doc.setFontSize(9);
      doc.setTextColor(100);
      doc.text(`Generated on: ${new Date().toLocaleString()}`, doc.internal.pageSize.getWidth() / 2, 31, { align: 'center' });

      const addFooter = (pdf: jsPDF) => {
        const pageCount = pdf.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
          pdf.setPage(i);
          const pageSize = pdf.internal.pageSize;
          const pgWidth = pageSize.getWidth();
          const pgHeight = pageSize.getHeight();
          pdf.setFontSize(8);
          pdf.setTextColor(150);
          pdf.text("This document is computer-generated and does not require a signature.", pgWidth / 2, pgHeight - 15, { align: 'center' });
          pdf.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - 10, { align: 'right' });
        }
      };

      (doc as any).autoTable({
        html: '#manual-content-table',
        startY: 35,
        theme: 'grid',
        headStyles: {
            fillColor: [243, 244, 246],
            textColor: [0, 0, 0],
            fontStyle: 'bold',
        },
        didParseCell: function (data: any) {
            if (data.cell.raw.tagName === 'H2') {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fontSize = 14;
                data.cell.styles.fillColor = '#E8EBF4';
            } else if (data.cell.raw.tagName === 'H3') {
                data.cell.styles.fontStyle = 'bold';
                data.cell.styles.fontSize = 12;
            }
        },
        didDrawPage: (data: any) => addFooter(doc),
      });

      addFooter(doc);

      doc.save('Laraib_Traders_Operating_Manual.pdf');
    } catch (error) {
      console.error("PDF Generation Error:", error);
      toast({ title: 'Download Failed', description: 'There was an error generating the PDF.', variant: 'destructive' });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row justify-between items-center">
        <div>
            <CardTitle className="text-2xl font-headline flex items-center">
              <HelpCircle className="mr-2 h-6 w-6 text-primary" />
              Laraib Traders Operating Manual
            </CardTitle>
            <CardDescription>
              A complete guide to using the Laraib Traders application for all user roles.
            </CardDescription>
        </div>
        <Button onClick={handleDownload}>
            <Download className="mr-2 h-4 w-4" /> Download as PDF
        </Button>
      </CardHeader>
      <CardContent id="manual-content" className="prose max-w-none">
        {/* Hidden table for PDF generation */}
        <table id="manual-content-table" style={{ display: 'none' }}>
            <thead><tr><th>Section</th></tr></thead>
            <tbody>
                <tr><td><h2>Introduction</h2></td></tr>
                <tr><td>Welcome to Laraib Traders, your comprehensive solution for managing inventory, sales, and field operations. This manual will guide you through the features available for each user role.</td></tr>

                <tr><td><h2>User Roles</h2></td></tr>
                <tr><td>Laraib Traders has two primary roles: <strong>Admin</strong> and <strong>Order Booker</strong>. Admins have full access to all system functions, while Order Bookers have a focused interface for daily sales tasks.</td></tr>

                <tr><td><h2>Admin Functions</h2></td></tr>
                <tr><td><h3>Dashboard Overview</h3></td></tr>
                <tr><td>The Admin Dashboard provides a real-time summary of key metrics like product counts, staff numbers, daily orders, and monthly sales. It also features a section for approving new user sign-up requests.</td></tr>
                
                <tr><td><h3>Product Management</h3></td></tr>
                <tr><td>Add, edit, and manage all products in the system. Each product is assigned to a specific store, and its stock is tracked in pieces, with a defined number of pieces per box.</td></tr>
                
                <tr><td><h3>Salesmen & Order Bookers</h3></td></tr>
                <tr><td>Manage user accounts for your field staff. Salesmen are delivery personnel, while Order Bookers take orders. New Order Booker accounts can be approved from the pending requests on the dashboard.</td></tr>

                <tr><td><h3>Shop, Store & Area Management</h3></td></tr>
                <tr><td>- <strong>Stores:</strong> Manage your warehouses or storage units where products are kept.</td></tr>
                <tr><td>- <strong>Areas:</strong> Define geographical zones for sales routes.</td></tr>
                <tr><td>- <strong>Shops:</strong> Manage details for all client shops, including their location, contact information, and assigned area.</td></tr>

                <tr><td><h3>Daily Assignments</h3></td></tr>
                <tr><td>This is a crucial daily task. Assign Order Bookers to specific areas and stores. Then, assign Salesmen to one or more Order Bookers, defining their delivery route for the day.</td></tr>

                <tr><td><h3>All Orders</h3></td></tr>
                <tr><td>View a comprehensive log of all orders placed in the system. You can filter by date, store, order booker, and payment type. You can also view and print individual order bills.</td></tr>

                <tr><td><h3>Payment Management</h3></td></tr>
                <tr><td>Handle all financial transactions. Record payments received from shops against their outstanding balances and log company expenses or payments to suppliers.</td></tr>

                <tr><td><h3>Reports</h3></td></tr>
                <tr><td>Access detailed reports:</td></tr>
                <tr><td>- <strong>Inventory:</strong> Check current stock levels for all products.</td></tr>
                <tr><td>- <strong>Orders:</strong> Get a summary of order volumes and values.</td></tr>
                <tr><td>- <strong>Payments:</strong> See a summary of receivables and payments.</td></tr>
                <tr><td>- <strong>Load Pass:</strong> Calculate the total load (in boxes) for a given day, summarized by order booker.</td></tr>
                <tr><td>- <strong>Billing:</strong> View a detailed financial log of all orders.</td></tr>

                <tr><td><h3>Returns Management</h3></td></tr>
                <tr><td>Process product returns from salesmen. Select a salesman and their assignment date to see all relevant orders. Enter the quantity of returned items to automatically adjust product stock and shop balances.</td></tr>

                <tr><td><h3>Performance Management</h3></td></tr>
                <tr><td>Analyze the performance of your Order Bookers based on orders taken, items booked, and total billing amount for a selected day.</td></tr>
                
                <tr><td><h3>Operating Manual</h3></td></tr>
                <tr><td>Access and download this guide at any time from the sidebar.</td></tr>


                <tr><td><h2>Order Booker Functions</h2></td></tr>
                <tr><td><h3>Dashboard Overview</h3></td></tr>
                <tr><td>View a personalized summary of your daily activity, including orders placed today and total shops managed. Quick links allow you to start a new order or view your shops.</td></tr>

                <tr><td><h3>New Order</h3></td></tr>
                <tr><td>Create a new order for a shop in your assigned area. If you have a duty assignment for the day, the system will automatically load the correct shops and products from your assigned store. You can add items, apply discounts, and record payments.</td></tr>
                
                <tr><td><h3>My Shops</h3></td></tr>
                <tr><td>View and manage the shops you have added to the system. You can add new shops and edit existing ones.</td></tr>

                <tr><td><h3>My Orders</h3></td></tr>
                <tr><td>See a complete history of all the orders you have placed. You can view and print the bill for any past order.</td></tr>

                <tr><td><h3>My Assignments</h3></td></tr>
                <tr><td>Check your history of daily duty assignments to see which areas and stores you were assigned to on previous days.</td></tr>
            </tbody>
        </table>

        <div className="space-y-6">
            <section>
                <h2 className="text-xl font-bold border-b pb-2 mb-2">Introduction</h2>
                <p>Welcome to Laraib Traders, your comprehensive solution for managing inventory, sales, and field operations. This manual will guide you through the features available for each user role.</p>
            </section>

            <section>
                <h2 className="text-xl font-bold border-b pb-2 mb-2">User Roles</h2>
                <p>Laraib Traders has two primary roles: <strong>Admin</strong> and <strong>Order Booker</strong>. Admins have full access to all system functions, while Order Bookers have a focused interface for daily sales tasks.</p>
            </section>

            <section>
                <h2 className="text-xl font-bold border-b pb-2 mb-2">Admin Functions</h2>
                <div className="space-y-4">
                    <div>
                        <h3 className="text-lg font-semibold">Dashboard Overview</h3>
                        <p>The Admin Dashboard provides a real-time summary of key metrics like product counts, staff numbers, daily orders, and monthly sales. It also features a section for approving new user sign-up requests.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">Product Management</h3>
                        <p>Add, edit, and manage all products in the system. Each product is assigned to a specific store, and its stock is tracked in pieces, with a defined number of pieces per box.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">Salesmen & Order Bookers</h3>
                        <p>Manage user accounts for your field staff. Salesmen are delivery personnel, while Order Bookers take orders. New Order Booker accounts can be approved from the pending requests on the dashboard.</p>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">Shop, Store & Area Management</h3>
                        <ul className="list-disc pl-5 space-y-1">
                            <li><strong>Stores:</strong> Manage your warehouses or storage units where products are kept.</li>
                            <li><strong>Areas:</strong> Define geographical zones for sales routes.</li>
                            <li><strong>Shops:</strong> Manage details for all client shops, including their location, contact information, and assigned area.</li>
                        </ul>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">Daily Assignments</h3>
                        <p>This is a crucial daily task. Assign Order Bookers to specific areas and stores. Then, assign Salesmen to one or more Order Bookers, defining their delivery route for the day.</p>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">All Orders</h3>
                        <p>View a comprehensive log of all orders placed in the system. You can filter by date, store, order booker, and payment type. You can also view and print individual order bills.</p>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">Payment Management</h3>
                        <p>Handle all financial transactions. Record payments received from shops against their outstanding balances and log company expenses or payments to suppliers.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">Reports</h3>
                        <p>Access detailed reports:</p>
                        <ul className="list-disc pl-5 space-y-1">
                            <li><strong>Inventory:</strong> Check current stock levels for all products.</li>
                            <li><strong>Orders:</strong> Get a summary of order volumes and values.</li>
                            <li><strong>Payments:</strong> See a summary of receivables and payments.</li>
                            <li><strong>Load Pass:</strong> Calculate the total load (in boxes) for a given day, summarized by order booker.</li>
                            <li><strong>Billing:</strong> View a detailed financial log of all orders.</li>
                        </ul>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">Returns Management</h3>
                        <p>Process product returns from salesmen. Select a salesman and their assignment date to see all relevant orders. Enter the quantity of returned items to automatically adjust product stock and shop balances.</p>
                    </div>
                     <div>
                        <h3 className="text-lg font-semibold">Performance Management</h3>
                        <p>Analyze the performance of your Order Bookers based on orders taken, items booked, and total billing amount for a selected day.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">Operating Manual</h3>
                        <p>Access and download this guide at any time from the sidebar.</p>
                    </div>
                </div>
            </section>
            
            <section>
                <h2 className="text-xl font-bold border-b pb-2 mb-2">Order Booker Functions</h2>
                <div className="space-y-4">
                    <div>
                        <h3 className="text-lg font-semibold">Dashboard Overview</h3>
                        <p>View a personalized summary of your daily activity, including orders placed today and total shops managed. Quick links allow you to start a new order or view your shops.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">New Order</h3>
                        <p>Create a new order for a shop in your assigned area. If you have a duty assignment for the day, the system will automatically load the correct shops and products from your assigned store. You can add items, apply discounts, and record payments.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">My Shops</h3>
                        <p>View and manage the shops you have added to the system. You can add new shops and edit existing ones.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">My Orders</h3>
                        <p>See a complete history of all the orders you have placed. You can view and print the bill for any past order.</p>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">My Assignments</h3>
                        <p>Check your history of daily duty assignments to see which areas and stores you were assigned to on previous days.</p>
                    </div>
                </div>
            </section>

        </div>
      </CardContent>
    </Card>
  );
}
