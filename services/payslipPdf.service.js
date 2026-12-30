const PDFDocument = require('pdfkit');
const { env } = require('../config/env');

function fmtInr(paise) {
  return `Rs. ${(Number(paise || 0) / 100).toFixed(2)}`;
}

function generatePayslipPdfBuffer(payslip) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).font('Helvetica-Bold').text(env.COMPANY_NAME || 'Araanto International');
    doc.fontSize(9).font('Helvetica');
    if (env.COMPANY_ADDRESS) doc.text(env.COMPANY_ADDRESS);
    doc.moveDown(0.5);
    doc.fontSize(14).font('Helvetica-Bold').text(`PAYSLIP — ${payslip.month}`, { align: 'center' });
    doc.moveDown(0.8);

    const snap = payslip.snapshot || {};
    doc.fontSize(10).font('Helvetica');
    doc.text(`Employee Code: ${snap.employeeCode || '-'}`);
    doc.text(`Employee Name: ${snap.employeeName || '-'}`);
    doc.text(`Role: ${snap.role || '-'}`);
    doc.moveDown(0.5);

    const d = payslip.days || {};
    doc.text(
      `Calendar Days: ${d.calendar ?? 0}   Working: ${d.working ?? 0}   Present: ${d.present ?? 0}   Absent: ${d.absent ?? 0}   Payable: ${d.payable ?? 0}`
    );
    doc.moveDown(0.8);

    doc.font('Helvetica-Bold').text('Earnings & Deductions');
    doc.font('Helvetica');
    for (const line of payslip.lines || []) {
      doc.text(`${line.type} | ${line.label} (${line.code}): ${fmtInr(line.calculatedPaise)}`);
    }
    for (const adj of payslip.adjustments || []) {
      doc.text(`ADJ ${adj.type} | ${adj.label}: ${fmtInr(adj.amountPaise)} (${adj.reason})`);
    }
    doc.moveDown(0.8);

    doc.font('Helvetica-Bold');
    doc.text(`Gross: ${fmtInr(payslip.grossPaise)}`);
    doc.text(`Deductions: ${fmtInr(payslip.deductionPaise)}`);
    doc.text(`Net Payable: ${fmtInr(payslip.netPaise)}`);

    doc.end();
  });
}

module.exports = { generatePayslipPdfBuffer };
