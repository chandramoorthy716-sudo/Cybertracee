'use strict';

const ExcelJS = require('exceljs');
const { sanitizeExcelCell } = require('../utils/validation');

async function generateRegistrationsWorkbook(registrations) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CyberTrace 2026 Admin';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Registrations', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'Registration ID', key: 'registrationId', width: 18 },
    { header: 'Date', key: 'date', width: 16 },
    { header: 'Time (IST)', key: 'time', width: 14 },
    { header: 'Team Name', key: 'teamName', width: 24 },
    { header: 'Member 1 Name', key: 'member1Name', width: 26 },
    { header: 'Member 1 Gender', key: 'member1Gender', width: 16 },
    { header: 'Member 2 Name', key: 'member2Name', width: 26 },
    { header: 'Member 2 Gender', key: 'member2Gender', width: 16 },
    { header: 'Contact Phone', key: 'phone', width: 16 },
    { header: 'College Name', key: 'college', width: 38 },
    { header: 'Total Fee (INR)', key: 'totalFee', width: 16 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF061426' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const reg of registrations) {
    const addedRow = sheet.addRow({
      registrationId: sanitizeExcelCell(reg.registrationId),
      date: sanitizeExcelCell(reg.date),
      time: sanitizeExcelCell(reg.time),
      teamName: sanitizeExcelCell(reg.teamName || '—'),
      member1Name: sanitizeExcelCell(reg.member1Name),
      member1Gender: sanitizeExcelCell(reg.member1Gender),
      member2Name: sanitizeExcelCell(reg.member2Name),
      member2Gender: sanitizeExcelCell(reg.member2Gender),
      phone: sanitizeExcelCell(reg.phone),
      college: sanitizeExcelCell(reg.college),
      totalFee: Number(reg.totalFee) || 500,
    });

    addedRow.getCell('phone').numFmt = '@';
    addedRow.getCell('totalFee').numFmt = '₹#,##0';
    addedRow.alignment = { vertical: 'middle' };
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columns.length },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

module.exports = {
  generateRegistrationsWorkbook,
};
