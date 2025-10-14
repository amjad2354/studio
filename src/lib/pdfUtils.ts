
import jsPDF from 'jspdf';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';

export const addHeaderWithLogo = async (doc: jsPDF, title: string, dateRange?: DateRange) => {
    // The logo has been removed as per the user's request.
    // We will now just render the text.
    
    const titleX = 14; // Start from the left margin
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('KM Company Pvt Ltd Islamabad', titleX, 18, { align: 'left' });
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, doc.internal.pageSize.getWidth() - 14, 18, { align: 'right' }); 

    if (dateRange?.from) {
        const dateTitle = `${format(dateRange.from, 'PP')}${dateRange.to && dateRange.from !== dateRange.to ? ' to ' + format(dateRange.to, 'PP') : ''}`;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(dateTitle, titleX, 26, { align: 'left' });
    }
};


export const addReportHeader = (doc: jsPDF, title: string, dateRange?: DateRange) => {
    addHeaderWithLogo(doc, title, dateRange);
};


export const addReportFooter = (doc: jsPDF) => {
    const pageCount = doc.internal.getNumberOfPages();
    const printDateTime = format(new Date(), 'dd-MM-yyyy HH:mm:ss');
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const pageSize = doc.internal.pageSize;
      const pgWidth = pageSize.getWidth();
      const pgHeight = pageSize.getHeight();
      const bottomMargin = 15;
      
      doc.setFontSize(8);
      doc.setTextColor(150);

      // Centered text
      doc.text("This report is computer-generated and does not require a signature.", pgWidth / 2, pgHeight - bottomMargin, { align: 'center' });

      // Left-aligned print timestamp
      doc.text(`Printed on: ${printDateTime}`, 14, pgHeight - bottomMargin + 5);
      
      // Right-aligned page number
      doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - bottomMargin + 5, { align: 'right' });
    }
};

export const getHeadStyles = () => ({
    fontStyle: 'bold',
    fillColor: [230, 230, 230],
    textColor: [0, 0, 0],
});
