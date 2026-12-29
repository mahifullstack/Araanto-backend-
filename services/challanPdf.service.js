const PDFDocument = require('pdfkit');
const { env } = require('../config/env');
const { CHALLAN_STATUS } = require('../models/Challan');

/**
 * Generates an A4 Delivery Challan PDF buffer.
 * No amounts or tax are included (this is a material challan, not an invoice).
 */
function generateChallanPdfBuffer(challan) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawWatermark = () => {
      if (challan.status === CHALLAN_STATUS.DRAFT || challan.status === CHALLAN_STATUS.CANCELLED) {
        doc.save();
        doc.fontSize(60).fillColor('#e5e7eb').rotate(-35, { origin: [300, 420] });
        doc.text(challan.status, 150, 380, { align: 'center', width: 320 });
        doc.restore();
        doc.fillColor('#111827');
      }
    };

    drawWatermark();

    // Header
    doc.fontSize(18).font('Helvetica-Bold').text(env.COMPANY_NAME || 'Araanto International');
    doc.fontSize(9).font('Helvetica');
    if (env.COMPANY_ADDRESS) doc.text(env.COMPANY_ADDRESS);
    if (env.COMPANY_PHONE) doc.text(`Phone: ${env.COMPANY_PHONE}`);

    doc.moveDown(0.5);
    doc.fontSize(14).font('Helvetica-Bold').text('DELIVERY CHALLAN', { align: 'center' });
    doc.moveDown(0.5);

    // Meta row
    const challanDateStr = challan.challanDate
      ? new Date(challan.challanDate).toISOString().slice(0, 10)
      : '';
    doc.fontSize(10).font('Helvetica-Bold').text(`Challan No: `, { continued: true });
    doc.font('Helvetica').text(challan.challanNo || '(DRAFT - NOT ISSUED)');
    doc.font('Helvetica-Bold').text(`Date: `, { continued: true });
    doc.font('Helvetica').text(challanDateStr);
    doc.font('Helvetica-Bold').text(`Financial Year: `, { continued: true });
    doc.font('Helvetica').text(challan.financialYear || '');
    doc.font('Helvetica-Bold').text(`Type: `, { continued: true });
    doc.font('Helvetica').text(challan.transactionType || '');
    if (challan.referenceNo) {
      doc.font('Helvetica-Bold').text(`Reference No: `, { continued: true });
      doc.font('Helvetica').text(challan.referenceNo);
    }

    doc.moveDown(0.6);
    const snap = challan.customerSnapshot || {};
    doc.font('Helvetica-Bold').text('Customer Details:');
    doc.font('Helvetica');
    if (snap.name) doc.text(`${snap.name}${snap.customerCode ? ` (${snap.customerCode})` : ''}`);
    if (snap.companyName) doc.text(snap.companyName);
    if (snap.mobile) doc.text(`Mobile: ${snap.mobile}`);
    if (snap.gstNumber) doc.text(`GST: ${snap.gstNumber}`);

    const addr = challan.deliveryAddress || {};
    if (addr.addressText || addr.city) {
      doc.moveDown(0.4);
      doc.font('Helvetica-Bold').text('Delivery Address:');
      doc.font('Helvetica');
      const line = [addr.addressText, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
      if (line) doc.text(line);
      if (addr.contactName || addr.contactMobile) {
        doc.text(`Contact: ${[addr.contactName, addr.contactMobile].filter(Boolean).join(' - ')}`);
      }
    }

    doc.moveDown(0.8);

    // Table helper with header repetition across pages
    const colX = { idx: 40, name: 70, qty: 350, unit: 410, serials: 460 };
    const drawTableHeader = (y) => {
      doc.rect(40, y, 515, 22).fill('#f3f4f6');
      doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9);
      doc.text('#', colX.idx + 4, y + 6, { width: 25 });
      doc.text('Item / Description', colX.name, y + 6, { width: 270 });
      doc.text('Qty', colX.qty, y + 6, { width: 50, align: 'right' });
      doc.text('Unit', colX.unit + 4, y + 6, { width: 45 });
      doc.text('Serial Nos', colX.serials, y + 6, { width: 95 });
      doc.font('Helvetica');
      return y + 26;
    };

    let y = drawTableHeader(doc.y);
    const items = challan.items || [];

    items.forEach((item, index) => {
      if (y > 720) {
        doc.addPage();
        drawWatermark();
        y = drawTableHeader(40);
      }

      const nameText = item.description ? `${item.itemName}\n${item.description}` : item.itemName;
      const serialText = Array.isArray(item.serialNumbers) ? item.serialNumbers.join(', ') : '';
      const rowHeight = Math.max(
        20,
        doc.heightOfString(nameText, { width: 270 }) + 8,
        serialText ? doc.heightOfString(serialText, { width: 95 }) + 8 : 20
      );

      doc.fontSize(9).fillColor('#111827');
      doc.text(String(index + 1), colX.idx + 4, y, { width: 25 });
      doc.text(nameText, colX.name, y, { width: 270 });
      doc.text(String(item.quantity), colX.qty, y, { width: 50, align: 'right' });
      doc.text(item.unit || 'NOS', colX.unit + 4, y, { width: 45 });
      doc.text(serialText || '-', colX.serials, y, { width: 95 });

      y += rowHeight;
      doc.moveTo(40, y - 4).lineTo(555, y - 4).strokeColor('#e5e7eb').stroke();
    });

    if (challan.remarks) {
      if (y > 700) {
        doc.addPage();
        drawWatermark();
        y = 40;
      }
      doc.moveDown(1);
      doc.fontSize(9).font('Helvetica-Bold').text('Remarks:', 40, y + 6);
      doc.font('Helvetica').text(challan.remarks, 40, y + 18, { width: 515 });
      y = doc.y + 12;
    }

    // Signatures
    if (y > 710) {
      doc.addPage();
      drawWatermark();
      y = 40;
    }
    const sigY = Math.max(y + 40, 700);
    doc.moveTo(40, sigY).lineTo(200, sigY).strokeColor('#111827').stroke();
    doc.moveTo(395, sigY).lineTo(555, sigY).strokeColor('#111827').stroke();
    doc.fontSize(9).font('Helvetica');
    doc.text('Issued by', 40, sigY + 6, { width: 160, align: 'center' });
    doc.text('Received by', 395, sigY + 6, { width: 160, align: 'center' });

    doc.end();
  });
}

module.exports = {
  generateChallanPdfBuffer,
};
