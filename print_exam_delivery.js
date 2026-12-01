// ----------------------------------------
// เอกสารที่ 3: ตารางรับส่งข้อสอบ (จัดกลุ่มตามช่วงเวลา เช้า/บ่าย/ค่ำ)
// รูปแบบตามแบบฟอร์ม: 1 กล่องต่อห้อง/เวลา, วิชาละ 1 แถว (น.ศ. ในห้องนี้ + ลำดับ), ผู้คุมสอบรวมในช่องเดียว
// ทุกส่วนใช้ inline style + data-word-raw เพื่อให้ไฟล์ Word เหมือนหน้าพิมพ์
// ----------------------------------------
function executePrintExamDelivery(selectedDates, examType, semester, year, timeSlot) {
    let sortedAllSchedules = [...appData.schedule].sort((a, b) => {
        if (a.exam_id !== b.exam_id) return a.exam_id - b.exam_id;
        let dateCmp = a.exam_date.localeCompare(b.exam_date);
        if (dateCmp !== 0) return dateCmp;
        let timeCmp = a.start_time.localeCompare(b.start_time);
        if (timeCmp !== 0) return timeCmp;
        return a.room_id - b.room_id;
    });

    // ลำดับที่นักศึกษาของแต่ละวิชา ต่อเนื่องข้ามห้อง (เช่น 01-33, 34-41)
    const pad = n => String(n).padStart(2, '0');
    let seqTracker = {};
    sortedAllSchedules.forEach(sch => {
        if (!seqTracker[sch.exam_id]) seqTracker[sch.exam_id] = 1;
        let count = parseInt(sch.student_count) || 0;
        if (count > 0) {
            let start = seqTracker[sch.exam_id];
            let end = start + count - 1;
            sch._sequence = `${pad(start)}-${pad(end)}`;
            seqTracker[sch.exam_id] = end + 1;
        } else {
            sch._sequence = '-';
        }
    });

    // กรองวันที่ และ กรองตามช่วงเวลาที่เลือก
    const termIds = currentTermExamIdSet(); // เฉพาะวิชาของเทอมที่เลือก (ลำดับที่ยังนับจากทุกแถวของวิชานั้น)
    let filteredSchedules = sortedAllSchedules.filter(s => {
        if (!selectedDates.includes(s.exam_date)) return false;
        if (!termIds.has(String(s.exam_id))) return false;
        if (timeSlot === 'ALL' || !timeSlot) return true;
        const startH = parseInt(s.start_time.split(':')[0]);
        if (timeSlot === 'MORNING' && startH >= 9 && startH < 13) return true;
        if (timeSlot === 'AFTERNOON' && startH >= 13 && startH < 17) return true;
        if (timeSlot === 'EVENING' && startH >= 17) return true;
        return false;
    });

    if (filteredSchedules.length === 0) {
        alert('ไม่มีข้อมูลการสอบในวันที่และช่วงเวลาที่เลือกครับ');
        return;
    }

    const subtitleText = `การสอบ${escapeHtml(examType)}เรียนที่ ${escapeHtml(semester)} ปีการศึกษา ${escapeHtml(year)}`;

    // จัดกลุ่ม: วันที่+ช่วงเวลา -> (ห้อง+เวลา) = 1 กล่อง -> วิชาในห้องนั้น
    let groupedData = {};
    filteredSchedules.forEach(item => {
        const exam = appData.exams.find(e => e.id == item.exam_id);
        const room = appData.rooms.find(r => r.id == item.room_id);
        if (!exam || !room) return;

        const startH = parseInt(item.start_time.split(':')[0]);
        const endH = startH + parseInt(item.duration_hours);
        const timeLabel = `${item.start_time.substring(0, 5).replace(':', '.')} น. - ${pad(endH)}.00 น.`;
        const period = startH < 13 ? 'เช้า' : (startH < 17 ? 'บ่าย' : 'ค่ำ');
        const dpKey = item.exam_date + '|' + period;
        if (!groupedData[dpKey]) groupedData[dpKey] = { date: item.exam_date, period, blocks: {} };

        const bKey = room.room_name + '|' + item.start_time;
        const blocks = groupedData[dpKey].blocks;
        if (!blocks[bKey]) blocks[bKey] = { roomName: room.room_name, start: item.start_time, timeLabel, subjects: [], proctors: [] };
        const b = blocks[bKey];
        b.subjects.push({ code: exam.subject_code, sec: exam.section, count: parseInt(item.student_count) || 0, seq: item._sequence || '-' });
        [item.teacher_id, item.teacher_id2, item.teacher_id3].forEach(tId => {
            const t = tId && appData.teachers.find(x => x.id == tId);
            if (t && !b.proctors.includes(t.name)) b.proctors.push(t.name);
        });
    });

    const pOrder = { 'เช้า': 1, 'บ่าย': 2, 'ค่ำ': 3 };
    const groups = Object.values(groupedData)
        .sort((a, b) => a.date.localeCompare(b.date) || pOrder[a.period] - pOrder[b.period])
        .map(g => ({
            date: g.date, period: g.period,
            blocks: Object.values(g.blocks)
                .sort((a, b) => a.roomName.localeCompare(b.roomName, 'th', { numeric: true }) || a.start.localeCompare(b.start))
                .map(b => ({ ...b, subjects: b.subjects.sort((x, y) => String(x.code).localeCompare(String(y.code)) || String(x.sec).localeCompare(String(y.sec), 'th', { numeric: true })) }))
        }));

    // ---------- HTML (inline style ทั้งหมด) ----------
    const F = "font-family:'TH SarabunPSK','TH Sarabun New','Sarabun',Tahoma,sans-serif;font-size:16pt;line-height:20pt;mso-line-height-rule:exactly;";
    const LINE = '1.0pt solid #000';
    // ข้อความในช่องตารางอยู่ใน <p> ที่ไม่มีระยะก่อน/หลังย่อหน้า (กัน Word ใส่ระยะย่อหน้าเริ่มต้นจนแถวสูงเกิน)
    const PC = (inner, align, bold) => `<p style="margin:0;mso-margin-top-alt:0;mso-margin-bottom-alt:0;${F}text-align:${align || 'center'};font-weight:${bold ? 'bold' : 'normal'};">${inner === '' || inner == null ? '&nbsp;' : inner}</p>`;
    const td = (inner, o = {}) => `<td${o.rowspan > 1 ? ` rowspan="${o.rowspan}"` : ''}${o.width ? ` width="${o.width}%"` : ''}${o.nowrap ? ' nowrap' : ''} style="${F}border:${LINE};padding:1pt 3pt;vertical-align:middle;${o.nowrap ? 'white-space:nowrap;' : ''}${o.width ? `width:${o.width}%;` : ''}">${o.raw ? inner : PC(inner, o.align, o.bold)}</td>`;
    const split = (total, n) => Array.from({ length: n }, (_, i) => Math.floor(total * (i + 1) / n) - Math.floor(total * i / n));

    const theadHtml = '<tr>'
        + td('ห้องสอบ', { width: 8, bold: true }) + td('เวลา', { width: 12, bold: true }) + td('วิชา', { width: 9, bold: true })
        + td('ตอน', { width: 4, bold: true }) + td('ผู้คุมสอบ', { width: 17, bold: true }) + td('ผู้รับข้อสอบ', { width: 8, bold: true })
        + td('ผู้ส่งข้อสอบ', { width: 8, bold: true }) + td('น.ศ.<br>ทั้งหมด', { width: 5, bold: true }) + td('ลำดับ', { width: 6, bold: true })
        + td('น.ศ.<br>ขาด', { width: 4, bold: true }) + td('ชื่อนักศึกษาขาดสอบ', { width: 12, bold: true }) + td('ผู้ตรวจ<br>ข้อสอบ', { width: 7, bold: true })
        + '</tr>';

    // 1 กล่อง: ห้อง/เวลา/ผู้คุม/ผู้รับ/ผู้ส่ง รวมทั้งกล่อง, วิชาแต่ละตัวกระจายแถวเท่า ๆ กัน
    const blockHtml = b => {
        const R = Math.max(b.subjects.length, b.proctors.length, 1);
        const spans = split(R, Math.max(b.subjects.length, 1));
        const proctorsHtml = b.proctors.length ? b.proctors.map(n => PC(escapeHtml(n))).join('') : PC('-');
        let h = '', r = 0;
        spans.forEach((s, i) => {
            const v = b.subjects[i];
            let row = '<tr>';
            if (i === 0) {
                row += td(escapeHtml(b.roomName), { rowspan: R, nowrap: true }) + td(b.timeLabel, { rowspan: R, nowrap: true });
            }
            row += td(v ? escapeHtml(v.code) : '-', { rowspan: s }) + td(v ? escapeHtml(v.sec) : '-', { rowspan: s });
            if (i === 0) {
                row += td(proctorsHtml, { rowspan: R, raw: true }) + td('', { rowspan: R }) + td('', { rowspan: R });
            }
            row += td(v ? v.count : '', { rowspan: s }) + td(v ? v.seq : '', { rowspan: s, nowrap: true })
                + td('', { rowspan: s }) + td('', { rowspan: s }) + td('', { rowspan: s });
            row += '</tr>';
            // แถวที่เหลือในช่วง rowspan ของวิชานี้ (ไม่มีช่องของตัวเอง)
            for (let k = 1; k < s; k++) row += '<tr></tr>';
            h += row;
            r += s;
        });
        return h;
    };

    const headerHtml = (g, breakBefore) => {
        const [gy, gm, gd] = g.date.split('-').map(Number);
        const dayName = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'].at(new Date(gy, gm - 1, gd).getDay());
        const monthName = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'].at(gm - 1);
        const p = (inner, align, extra) => `<p class="${extra || ''}" style="margin:0;${F}text-align:${align};font-weight:bold;${breakBefore && extra === 'ptop' ? 'page-break-before:always;' : ''}">${inner}</p>`;
        return p(subtitleText, 'center', 'ptop')
            + p(`ตารางรับส่งข้อสอบ วัน${dayName}ที่ ${gd} ${monthName} ${gy + 543}`, 'center')
            + p(g.period, 'right');
    };
    const tableOpen = `<table width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">`;

    const styles = `
            @page { size: landscape; margin: 0; }
            body { ${F} color: #000; margin: 0; padding: 10mm; }
            /* @page margin: 0 เพื่อไม่ให้เบราว์เซอร์พิมพ์วันที่/ชื่อหน้า/about:blank ที่หัว-ท้ายกระดาษ; ขอบบนของทุกหน้าใช้ .ptop */
            @media print { body { padding: 0 10mm; } .ptop { padding-top: 10mm; } }
            tr { page-break-inside: avoid; }
    `;

    // แบ่งหน้าตามความสูงจริงของแต่ละกล่อง (ไม่ตัดกล่องข้ามหน้า) ทุกหน้ามีหัวเอกสาร + หัวตารางชุดเดียวกัน
    const pages = paginateExamDelivery(groups, styles, headerHtml, tableOpen + theadHtml + '</table>', b => tableOpen + theadHtml + blockHtml(b) + '</table>');

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>ตารางรับส่งข้อสอบ</title>
        <style>${styles}</style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
    <div data-word-raw="1">
    `;
    pages.forEach((pg, i) => {
        html += headerHtml(pg.group, i > 0) + tableOpen + theadHtml + pg.blocks.map(blockHtml).join('') + '</table>';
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

function paginateExamDelivery(groups, styles, headerHtml, theadTable, blockTable) {
    const MM = 96 / 25.4;
    // A4 แนวนอน ลบขอบบน-ล่าง 10 มม. แล้วใช้แค่ 92%: เผื่อ Word/เครื่องพิมพ์จัดบรรทัดสูงกว่าเบราว์เซอร์เล็กน้อย ไม่ให้กล่องสุดท้ายล้นไปหน้าถัดไป
    const avail0 = (210 * MM - 20 * MM) * 0.92;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:absolute;left:-10000px;top:0;border:0;visibility:hidden;width:297mm;height:3000px;';
    document.body.appendChild(iframe);
    try {
        const d = iframe.contentDocument;
        const override = typeof printOverrideCss === 'function' ? printOverrideCss() : '';
        d.open();
        d.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${styles}${override} body { padding: 0 10mm !important; }</style></head><body></body></html>`);
        d.close();
        const pages = [];
        groups.forEach(group => {
            d.body.innerHTML = `<div id="h">${headerHtml(group, false)}${theadTable}</div>`;
            const fixedH = d.getElementById('h').getBoundingClientRect().height;
            const theadH = d.querySelector('table').getBoundingClientRect().height;
            const blockHs = group.blocks.map(b => {
                d.body.innerHTML = blockTable(b);
                return d.querySelector('table').getBoundingClientRect().height - theadH;
            });
            let cur = [], used = 0;
            group.blocks.forEach((b, i) => {
                if (cur.length > 0 && used + blockHs[i] > avail0 - fixedH) { pages.push({ group, blocks: cur }); cur = []; used = 0; }
                cur.push(b); used += blockHs[i];
            });
            if (cur.length > 0) pages.push({ group, blocks: cur });
        });
        return pages;
    } finally {
        iframe.remove();
    }
}
