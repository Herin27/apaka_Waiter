import PDFDocument from 'pdfkit';

export const buildPlatformInvoicePdfBuffer = ({ invoice, restaurant, settings }) => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const company = settings?.companyName || 'HeryxStudio';

    doc.fontSize(20).font('Helvetica-Bold').text(`${company} — Tax Invoice`);
    doc.moveDown(0.3);
    doc.fontSize(10).font('Helvetica').fillColor('#555555');
    doc.text(`${settings?.address || 'Gujarat, India'}`);
    if (settings?.gstin) doc.text(`GSTIN: ${settings.gstin}`);
    doc.moveDown();

    doc.fillColor('#111111').font('Helvetica-Bold').text(`Invoice No: ${invoice.invoiceNo}`);
    doc.font('Helvetica').text(`Status: ${invoice.status}`);
    doc.text(`Issue Date: ${new Date(invoice.createdAt || Date.now()).toLocaleDateString()}`);
    doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString()}`);
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').text(`Billed To: ${restaurant?.name || 'Hotel Partner'}`);
    if (restaurant?.gstin) doc.font('Helvetica').text(`Client GSTIN: ${restaurant.gstin}`);
    if (restaurant?.ownerContact?.email) doc.text(`Email: ${restaurant.ownerContact.email}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').text('Line Items');
    doc.moveDown(0.3);
    for (const item of invoice.lineItems || []) {
      doc
        .font('Helvetica')
        .text(`${item.description} (${item.qty} × ₹${item.unitPrice}) — ₹${item.amount}`);
    }
    doc.moveDown();

    doc.text(`Subtotal: ₹${invoice.subtotal}`);
    if (invoice.discount > 0) doc.text(`Discount: -₹${invoice.discount}`);
    doc.text(`GST: ₹${invoice.gst}`);
    doc.font('Helvetica-Bold').fontSize(12).text(`Total Payable: ₹${invoice.total}`);
    doc.moveDown();

    doc.fontSize(9).font('Helvetica').fillColor('#444444');
    doc.text(`Payment Details: UPI: ${settings?.upiId || 'heryxstudio@okaxis'} | ${settings?.bankDetails || ''}`);
    doc.moveDown(2);
    doc.text('Designed & Developed by HeryxStudio', { align: 'center' });

    doc.end();
  });
};
