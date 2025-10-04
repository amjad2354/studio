
import jsPDF from 'jspdf';
import { format } from 'date-fns';
import type { DateRange } from 'react-day-picker';

const getLogoBase64 = async () => {
    try {
        // This is a browser environment, so we use fetch
        const response = await fetch('https://firebasestorage.googleapis.com/v0/b/km-company-00786.firebasestorage.app/o/logo.png?alt=media&token=a5c5bbaa-a36b-41e2-8d95-f8cfaf62c594');
        if (!response.ok) return null;

        const blob = await response.blob();
        return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    } catch (error) {
        console.error("Error fetching or converting logo:", error);
        return null;
    }
};


export const addHeaderWithLogo = async (doc: jsPDF, title: string, dateRange?: DateRange) => {
    const logoBase64 = await getLogoBase64();
    if (logoBase64) {
        doc.addImage(logoBase64, 'PNG', 14, 10, 20, 20);
    }
    
    const titleX = logoBase64 ? 40 : 14;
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
