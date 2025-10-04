
import jsPDF from 'jspdf';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';

const logoUrl = 'https://firebasestorage.googleapis.com/v0/b/km-company-00786.firebasestorage.app/o/logo.png?alt=media&token=a5c5bbaa-a36b-41e2-8d95-f8cfaf62c594';

export const addHeaderWithLogo = (doc: jsPDF, title: string, dateRange?: DateRange) => {
    // This function is now synchronous.
    // jsPDF's addImage can handle fetching the image.
    // However, to be safe and avoid potential CORS issues with some browsers,
    // we simply add the placeholder text and title. The image can be added manually
    // in a template if needed, or CORS needs to be configured on the bucket.
    try {
        doc.addImage(logoUrl, 'PNG', 14, 10, 20, 20);
    } catch (e) {
        console.error("Error adding logo to PDF, possibly a CORS issue.", e);
        // Continue without the logo if it fails
    }
    
    const titleX = logoUrl ? 40 : 14;
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('KM Company Islamabad', titleX, 18, { align: 'left' });
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, titleX, 26, { align: 'left' }); 

    if (dateRange?.from) {
        const dateTitle = `${format(dateRange.from, 'PP')}${dateRange.to && dateRange.from !== dateRange.to ? ' to ' + format(dateRange.to, 'PP') : ''}`;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(dateTitle, titleX, 32, { align: 'left' });
    }
};


export const addReportHeader = (doc: jsPDF, title: string, dateRange?: DateRange) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('KM Company Islamabad', 14, 15, { align: 'left' });
    
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, 14, 25, { align: 'left' }); 

    if (dateRange?.from) {
        const dateTitle = `${format(dateRange.from, 'PP')}${dateRange.to && dateRange.from !== dateRange.to ? ' to ' + format(dateRange.to, 'PP') : ''}`;
        doc.setFontSize(10);
        doc.setFont('helvetica', 'normal');
        doc.text(dateTitle, 14, 32, { align: 'left' });
    }
};


export const addReportFooter = (doc: jsPDF, bottomMargin: number = 15) => {
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      const pageSize = doc.internal.pageSize;
      const pgWidth = pageSize.getWidth();
      const pgHeight = pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text("This report is computer-generated and does not require the signature.", pgWidth / 2, pgHeight - bottomMargin, { align: 'center' });
      doc.text(`Page ${i} of ${pageCount}`, pgWidth - 14, pgHeight - (bottomMargin - 5), { align: 'right' });
    }
};

export const getHeadStyles = () => ({
    fontStyle: 'bold',
    fillColor: [230, 230, 230],
    textColor: [0, 0, 0],
});
