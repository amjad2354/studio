
import jsPDF from 'jspdf';

export const addReportHeader = (doc: jsPDF, title: string) => {
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text('KM Company Pvt Ltd-Rwp/ISB-Sole', 14, 15, { align: 'left' });
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(title, 14, 22, { align: 'left' });
    doc.setFontSize(9);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 32);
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
