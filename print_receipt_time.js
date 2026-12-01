// ----------------------------------------
// เอกสารที่ 2: ใบสำคัญรับเงินและลงเวลาปฏิบัติงานคุมสอบ
// รูปแบบตามแบบฟอร์มกระดาษ: หัวกระดาษ 5 บรรทัด, ตารางเส้นแนวตั้ง, ยอดยกไป/ยอดยกมา/รวมเงิน, ลายเซ็นท้ายเอกสาร
// เรียก 1 ครั้งต่อ 1 วัน (index.php แยกวันให้) วันที่หัวกระดาษและวันที่ลงนามจึงเป็นวันสอบนั้น
// ----------------------------------------
const RECEIPT_ROWS_PER_PAGE = 20; // หน้าที่ไม่มีส่วนลงนาม
const RECEIPT_ROWS_LAST_PAGE = 14; // หน้าสุดท้าย (เว้นที่ให้ส่วนลงนาม)
const THAI_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

function executePrintReceiptTime(selectedDates, examType, semester, year, timeSlot, supName, supPos, payerName) {
    // เฉพาะวิชาของเทอมที่เลือกอยู่ (วันสอบอาจซ้ำกับเทอมอื่น)
    const termIds = currentTermExamIdSet();
    let filteredSchedules = appData.schedule.filter(s => selectedDates.includes(s.exam_date) && termIds.has(String(s.exam_id)));

    // กรองช่วงเวลา
    filteredSchedules = filteredSchedules.filter(s => {
        if (timeSlot === 'ALL' || !timeSlot) return true;
        const startH = parseInt(s.start_time.split(':')[0]);
        if (timeSlot === 'MORNING' && startH >= 9 && startH < 13) return true;
        if (timeSlot === 'AFTERNOON' && startH >= 13 && startH < 17) return true;
        if (timeSlot === 'EVENING' && startH >= 17) return true;
        return false;
    });

    if (filteredSchedules.length === 0) {
        alert('ไม่มีข้อมูลการจัดสอบในช่วงเวลาที่เลือกของวันที่กำหนดครับ');
        return;
    }

    const roomName = id => (appData.rooms.find(r => r.id == id) || {}).room_name || '';
    filteredSchedules.sort((a, b) => a.exam_date.localeCompare(b.exam_date)
        || a.start_time.localeCompare(b.start_time)
        || roomName(a.room_id).localeCompare(roomName(b.room_id), 'th', { numeric: true }));

    // วันที่แบบฟอร์ม: "วันที่ 24 เดือน มกราคม พ.ศ. 2569" / ลงนาม: "วันที่ 24 มกราคม 2569"
    const firstDate = [...selectedDates].sort()[0];
    const [yy, mm, dd] = firstDate.split('-').map(Number);
    const dayTxt = String(dd), monthTxt = THAI_MONTHS.at(mm - 1), yearTxt = String(yy + 543);
    const u = t => `<span style="text-decoration: underline; text-decoration-style: dotted; text-underline: dotted;">&nbsp;${escapeHtml(t)}&nbsp;</span>`;

    // รวมรายการผู้คุมสอบ (1 แถวต่อ 1 คนต่อ 1 ช่วงสอบ)
    let assignments = [];
    let appliedRates = new Set();
    filteredSchedules.forEach(item => {
        const exam = appData.exams.find(e => e.id == item.exam_id);
        const room = appData.rooms.find(r => r.id == item.room_id);
        if (!exam || !room) return;

        const startH = parseInt(item.start_time.split(':')[0]);
        const hours = parseInt(item.duration_hours);
        const endH = startH + hours;
        const timeLabel = `${item.start_time.substring(0, 5).replace(':', '.')}-${(endH < 10 ? '0' : '') + endH}.00 น.`;

        const dayOfWeek = new Date(item.exam_date).getDay();
        const ratePerHour = (dayOfWeek === 0 || dayOfWeek === 6 || startH >= 17) ? 50 : 20;
        appliedRates.add(ratePerHour);

        const seen = new Set();
        [item.teacher_id, item.teacher_id2, item.teacher_id3].forEach(tId => {
            if (!tId || seen.has(String(tId))) return;
            seen.add(String(tId));
            const teacher = appData.teachers.find(t => t.id == tId);
            if (!teacher) return;
            // แยก "คำนำหน้า+ชื่อ" กับ "นามสกุล" เป็น 2 ช่องให้ตรงกันแบบฟอร์ม
            const full = String(teacher.name || '').trim();
            const sp = full.indexOf(' ');
            const first = sp > 0 ? full.slice(0, sp) : full;
            const last = sp > 0 ? full.slice(sp + 1).trim() : '';
            // ห้องรวม: ผู้คุมชุดเดียวกันถูกบันทึกในหลายแถว schedule จึงไม่ใส่ซ้ำ
            if (assignments.some(a => a.teacherId == tId && a.roomName === room.room_name && a.timeLabel === timeLabel)) return;
            assignments.push({
                teacherId: tId,
                firstName: escapeHtml((teacher.prefix || '') + first),
                lastName: escapeHtml(last),
                roomName: room.room_name,
                timeLabel: timeLabel,
                hours: hours,
                amount: hours * ratePerHour
            });
        });
    });

    const rateTxt = appliedRates.size === 1 ? [...appliedRates][0].toFixed(2) : '20.00 / 50.00';

    // แบ่งหน้า: หน้าทั่วไป 20 แถว, หน้าสุดท้ายไม่เกิน 14 แถว (เว้นที่ลงนาม)
    let pages = [];
    for (let i = 0; i < assignments.length; i += RECEIPT_ROWS_PER_PAGE) pages.push(assignments.slice(i, i + RECEIPT_ROWS_PER_PAGE));
    if (pages.length === 0) pages.push([]);
    const last = pages[pages.length - 1];
    if (last.length > RECEIPT_ROWS_LAST_PAGE) pages.push(last.splice(RECEIPT_ROWS_LAST_PAGE));

    const printSupName = supName ? escapeHtml(supName) : '.......................................................';
    const printSupPos = supPos ? escapeHtml(supPos) : '.......................................................';
    const printPayerName = payerName ? escapeHtml(payerName) : '.......................................................';

    // ทุกส่วนใช้ inline style (ไม่พึ่ง class) เพื่อให้ Word แสดงเหมือนหน้าพิมพ์ทุกประการ
    // data-word-raw: ให้ print_export.js ส่ง HTML นี้เข้า Word ตรง ๆ โดยไม่ผ่านการแปลงตามตำแหน่ง
    const F = "font-family:'TH SarabunPSK','TH Sarabun New','Sarabun',Tahoma,sans-serif;font-size:16pt;line-height:20pt;mso-line-height-rule:exactly;"; // Word: ระยะบรรทัดตายตัว ไม่งั้นแถวสูงจนยอดยกไปตกหน้าถัดไป
    const LINE = '1.0pt solid #000';
    // ข้อความในช่องตารางต้องอยู่ใน <p> ที่ไม่มีระยะก่อน/หลังย่อหน้า ไม่งั้น Word (altChunk) ใส่ระยะย่อหน้าเริ่มต้นจนแถวสูงเกิน
    const PC = (inner, align, bold) => `<p style="margin:0;mso-margin-top-alt:0;mso-margin-bottom-alt:0;${F}text-align:${align || 'left'};font-weight:${bold ? 'bold' : 'normal'};">${inner === '' ? '&nbsp;' : inner}</p>`;
    const P = (extra, inner) => `<p style="margin:0;text-align:center;font-weight:bold;${F}${extra}">${inner}</p>`;
    const cell = (inner, o = {}) => {
        const st = F + 'padding:1pt 3pt;' +
            `border-left:${o.noL ? 'none' : LINE};border-right:${o.noR ? 'none' : LINE};` +
            `border-top:${o.top ? LINE : 'none'};border-bottom:${o.bottom ? LINE : 'none'};` +
            `text-align:${o.align || 'left'};vertical-align:${o.valign || 'bottom'};font-weight:${o.bold ? 'bold' : 'normal'};` +
            (o.nowrap ? 'white-space:nowrap;' : '');
        return `<td${o.colspan ? ` colspan="${o.colspan}"` : ''}${o.width ? ` width="${o.width}%"` : ''}${o.nowrap ? ' nowrap' : ''} style="${st}${o.width ? `width:${o.width}%;` : ''}">${PC(inner, o.align, o.bold)}</td>`;
    };
    const head = (inner, w, cs) => cell(inner, { top: true, bottom: true, align: 'center', valign: 'middle', width: w, colspan: cs });
    const tableOpen = `<table width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;margin-top:6pt;">`;

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>ใบสำคัญรับเงินและลงเวลาปฏิบัติงานคุมสอบ</title>
        <style>
            @page { size: portrait; margin: 0; }
            body { ${F} color: #000; margin: 0; padding: 12mm 12mm; }
            tr { page-break-inside: avoid; }
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
    <div data-word-raw="1">
    `;

    let runNo = 0;
    pages.forEach((pageRows, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === pages.length - 1;
        const capacity = isLastPage ? RECEIPT_ROWS_LAST_PAGE : RECEIPT_ROWS_PER_PAGE;

        // ขึ้นหน้าใหม่ด้วย page-break-before (ทั้งหน้าพิมพ์และ Word รองรับ)
        html += P(isFirstPage ? '' : 'page-break-before:always;', 'ใบสำคัญรับเงินและลงเวลาปฏิบัติงานคุมสอบ')
            + P('', `ประจำ${escapeHtml(examType)}เรียนที่ ${u(semester)} ปีการศึกษา ${u(year)}`)
            + P('', `ส่วนงาน ${u('คณะครุศาสตร์อุตสาหกรรม')}`)
            + P('', `วันที่ ${u(dayTxt)} เดือน ${u(monthTxt)} พ.ศ. ${u(yearTxt)}`)
            + P('', `อัตรา ชั่วโมงละ ${u(rateTxt)} บาท`);

        html += tableOpen + '<tr>'
            + head('ลำดับที่', 7) + head('ชื่อ - สกุล', 25, 2) + head('ห้องสอบ', 14) + head('เวลาคุมสอบ', 14)
            + head('ลายมือชื่อผู้คุมสอบ', 11) + head('จำนวน<br>ชั่วโมงสอบ', 9) + head('จำนวนเงิน', 8) + head('ลายมือชื่อผู้รับเงิน', 11)
            + '</tr>';

        // แต่ละแถว = ค่า 9 ช่อง; sig = ช่องลายมือชื่อ (มีเส้นใต้)
        const rows = [];
        if (!isFirstPage) rows.push({ v: ['', '', '', '', '', 'ยอดยกมา', '', '', ''], carried: true });
        pageRows.forEach(item => {
            runNo++;
            rows.push({ v: [runNo, item.firstName, item.lastName, escapeHtml(item.roomName), item.timeLabel, '', `${item.hours} ชั่วโมง`, item.amount.toFixed(2), ''], data: true });
        });
        if (assignments.length === 0) rows.push({ v: ['', 'ไม่มีข้อมูลอาจารย์คุมสอบในวันที่เลือก', '', '', '', '', '', '', ''] });
        // แถวว่างให้เส้นแนวตั้งยาวถึงท้ายหน้าเหมือนแบบฟอร์ม
        while (rows.length < capacity + (isFirstPage ? 0 : 1)) rows.push({ v: ['&nbsp;', '', '', '', '', '', '', '', ''] });

        rows.forEach((r, i) => {
            const end = i === rows.length - 1;
            const v = r.v;
            html += '<tr>'
                + cell(v[0], { align: 'center', bottom: end })
                + cell(v[1], { noR: true, nowrap: true, bottom: end })
                + cell(v[2], { noL: true, nowrap: true, bottom: end })
                + cell(v[3], { align: 'center', nowrap: true, bottom: end })
                + cell(v[4], { align: 'center', nowrap: true, bottom: end })
                + cell(v[5], { align: 'center', bold: r.carried, bottom: end || r.data })
                + cell(v[6], { align: 'center', nowrap: true, bottom: end })
                + cell(v[7], { align: 'right', nowrap: true, bottom: end })
                + cell(v[8], { bottom: end || r.data })
                + '</tr>';
        });

        // ยอดยกไป / รวมเงิน: กล่องใต้ช่องจำนวนเงิน
        const none = F + 'border:none;padding:3pt 3pt 0 3pt;';
        html += `<tr>
                <td colspan="7" style="${none}text-align:right;font-weight:bold;">${PC((isLastPage ? 'รวมเงิน' : 'ยอดยกไป') + '&nbsp;&nbsp;', 'right', true)}</td>
                <td style="${F}padding:3pt;border-left:${LINE};border-right:${LINE};border-top:${LINE};border-bottom:3.0pt double #000;">${PC('')}</td>
                <td style="${none}">${PC('')}</td>
            </tr></table>`;

        if (isLastPage) {
            const s = (inner, align) => `<td width="50%" style="${F}border:none;padding:2pt 3pt;width:50%;text-align:${align};vertical-align:top;">${PC(inner, align)}</td>`;
            html += `<p style="margin:0;${F}">&nbsp;</p>
        <table width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">
            <tr>${s('ลงชื่อ ..................................................... ผู้ควบคุม', 'left')}${s('ลงชื่อ ..................................................... ผู้จ่ายเงิน', 'left')}</tr>
            <tr>${s(`(${printSupName})`, 'center')}${s(`(${printPayerName})`, 'center')}</tr>
            <tr>${s(printSupPos, 'center')}${s(`วันที่ ${dayTxt} ${monthTxt} ${yearTxt}`, 'center')}</tr>
            <tr>${s(`วันที่ ${dayTxt} ${monthTxt} ${yearTxt}`, 'center')}${s('', 'center')}</tr>
        </table>`;
        }
    });

    html += `
    </div>
    </body>
    </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();

    closeModal();
}
