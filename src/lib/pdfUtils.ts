
import jsPDF from 'jspdf';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';

export const addReportHeader = (doc: jsPDF, title: string, dateRange?: DateRange) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('KM Company Pvt Ltd-Rwp/ISB-Sole', 14, 15, { align: 'left' });
    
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
    fillColor: [255, 255, 255],
    textColor: [0, 0, 0],
});
