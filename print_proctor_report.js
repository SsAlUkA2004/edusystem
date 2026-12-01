// ----------------------------------------
// เอกสารที่ 4: รายงานผลกรรมการคุมสอบ (รับพารามิเตอร์ timeSlot เพิ่มเติม)
// รูปแบบตามแบบฟอร์ม: 1 กล่องต่อห้อง/เวลา, ผู้คุมคนละแถว + แถว "ผู้ไม่มา" ท้ายห้อง, หมายเหตุ/ผู้รายงานท้ายหน้า
// ----------------------------------------
function executePrintSupervisionReport(selectedDates, examType, semester, year, timeSlot) {
    // เฉพาะวิชาของเทอมที่เลือกอยู่ (วันสอบอาจซ้ำกับเทอมอื่น)
    const termIds = currentTermExamIdSet();
    let filteredSchedules = appData.schedule.filter(s => selectedDates.includes(s.exam_date) && termIds.has(String(s.exam_id)));

    // 1. กรองข้อมูลตามช่วงเวลา (timeSlot) ที่เลือก
    if (timeSlot && timeSlot !== 'ALL') {
        filteredSchedules = filteredSchedules.filter(s => {
            const startH = parseInt(s.start_time.split(':')[0]);
            if (timeSlot === 'MORNING' && startH >= 9 && startH < 13) return true;
            if (timeSlot === 'AFTERNOON' && startH >= 13 && startH < 17) return true;
            if (timeSlot === 'EVENING' && startH >= 17) return true;
            return false;
        });
    }

    if (filteredSchedules.length === 0) {
        alert('ไม่มีข้อมูลการจัดสอบในช่วงเวลาที่เลือกของวันที่กำหนดครับ');
        return;
    }

    const subtitleText = `การสอบ${escapeHtml(examType)}เรียนที่ ${escapeHtml(semester)} ปีการศึกษา ${escapeHtml(year)}`;

    // 2. จัดกลุ่ม: วันที่+ช่วงเวลา -> (ห้อง+เวลา) = 1 กล่องข้อมูล
    let groupedData = {};
    filteredSchedules.forEach(item => {
        const exam = appData.exams.find(e => e.id == item.exam_id);
        const room = appData.rooms.find(r => r.id == item.room_id);
        if (!exam || !room) return;

        const startH = parseInt(item.start_time.split(':')[0]);
        const endH = startH + parseInt(item.duration_hours);
        const timeLabel = `${item.start_time.substring(0, 5).replace(':', '.')} น. - ${(endH < 10 ? '0' : '') + endH}.00 น.`;
        const period = startH < 13 ? 'เช้า' : (startH < 17 ? 'บ่าย' : 'ค่ำ');
        const dpKey = item.exam_date + '|' + period;
        if (!groupedData[dpKey]) groupedData[dpKey] = { date: item.exam_date, period, blocks: {} };

        const bKey = room.room_name + '|' + item.start_time;
        const blocks = groupedData[dpKey].blocks;
        if (!blocks[bKey]) blocks[bKey] = { roomName: room.room_name, start: item.start_time, timeLabel, subjects: [], proctors: [] };
        const b = blocks[bKey];
        if (!b.subjects.some(s => s.code === exam.subject_code && s.sec === exam.section)) b.subjects.push({ code: exam.subject_code, sec: exam.section });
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
            blocks: Object.values(g.blocks).sort((a, b) => a.roomName.localeCompare(b.roomName, 'th', { numeric: true }) || a.start.localeCompare(b.start))
        }));

    // ---------- HTML (inline style ทั้งหมด + data-word-raw เพื่อให้ Word เหมือนหน้าพิมพ์) ----------
    const F = "font-family:'TH SarabunPSK','TH Sarabun New','Sarabun',Tahoma,sans-serif;font-size:16pt;line-height:20pt;mso-line-height-rule:exactly;";
    const LINE = '1.0pt solid #000';
    // ข้อความในช่องตารางอยู่ใน <p> ที่ไม่มีระยะก่อน/หลังย่อหน้า (กัน Word ใส่ระยะย่อหน้าเริ่มต้นจนแถวสูงเกิน)
    const PC = (inner, align, bold) => `<p style="margin:0;mso-margin-top-alt:0;mso-margin-bottom-alt:0;${F}text-align:${align || 'center'};font-weight:${bold ? 'bold' : 'normal'};">${inner === '' || inner == null ? '&nbsp;' : inner}</p>`;
    const td = (inner, o = {}) => `<td${o.rowspan > 1 ? ` rowspan="${o.rowspan}"` : ''}${o.width ? ` width="${o.width}%"` : ''}${o.nowrap ? ' nowrap' : ''} style="${F}border:${LINE};padding:1pt 3pt;vertical-align:middle;${o.nowrap ? 'white-space:nowrap;' : ''}${o.width ? `width:${o.width}%;` : ''}">${o.raw ? inner : PC(inner, o.align, o.bold)}</td>`;

    // แบ่ง total แถวเป็น n ส่วนให้ใกล้เคียงกัน (ใช้กับ rowspan ของวิชา และของผู้คุมสอบ)
    const split = (total, n) => Array.from({ length: n }, (_, i) => Math.floor(total * (i + 1) / n) - Math.floor(total * i / n));
    const box = '[&nbsp;&nbsp;&nbsp;]';
    const lateTxt = PC(`${box} ปกติ&nbsp;&nbsp;${box} ผู้มาสาย&nbsp;&nbsp;&nbsp;&nbsp;ชม&nbsp;&nbsp;&nbsp;&nbsp;นาที`, 'left');
    const absentTxt = PC(`${box} ผู้ไม่มา&nbsp;&nbsp;&nbsp;&nbsp;ผู้แทน มี / ไม่มี`, 'left') + PC('ชื่อผู้คุมสอบแทน', 'left');

    const theadHtml = '<tr>'
        + td('ห้อง', { width: 10, bold: true }) + td('เวลา', { width: 15, bold: true }) + td('วิชา', { width: 12, bold: true })
        + td('ตอน', { width: 5, bold: true }) + td('ชื่อกรรมการคุมสอบ', { width: 20, bold: true }) + td('ลงชื่อ', { width: 12, bold: true })
        + td('ผลการคุมสอบ', { width: 26, bold: true })
        + '</tr>';

    // 1 กล่อง = ห้อง/เวลา (รวมแถว) | วิชา+ตอน (กระจายแถว) | ผู้คุมแต่ละคน 1 แถว + แถว "ผู้ไม่มา" ท้ายห้อง
    const blockHtml = b => {
        const entries = [...b.proctors.map(n => ({ name: escapeHtml(n), result: lateTxt })), { name: '', result: absentTxt }];
        const R = Math.max(entries.length, b.subjects.length || 1);
        const subjSpans = b.subjects.length ? split(R, b.subjects.length) : [R];
        const entrySpans = split(R, entries.length);
        const subjAt = {}, entryAt = {};
        let r = 0;
        subjSpans.forEach((s, i) => { subjAt[r] = { s, v: b.subjects[i] }; r += s; });
        r = 0;
        entrySpans.forEach((s, i) => { entryAt[r] = { s, v: entries[i] }; r += s; });
        let h = '';
        for (let i = 0; i < R; i++) {
            h += '<tr>';
            if (i === 0) {
                h += td(escapeHtml(b.roomName), { rowspan: R, nowrap: true }) + td(b.timeLabel, { rowspan: R, nowrap: true });
            }
            if (subjAt[i]) {
                const v = subjAt[i].v;
                h += td(v ? escapeHtml(v.code) : '-', { rowspan: subjAt[i].s }) + td(v ? escapeHtml(v.sec) : '-', { rowspan: subjAt[i].s });
            }
            if (entryAt[i]) {
                const e = entryAt[i];
                h += td(e.v.name, { rowspan: e.s, nowrap: true }) + td('', { rowspan: e.s }) + td(e.v.result, { rowspan: e.s, nowrap: true, raw: true });
            }
            h += '</tr>';
        }
        return h;
    };

    const headerHtml = (g, breakBefore) => {
        const [gy, gm, gd] = g.date.split('-').map(Number);
        const dayName = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'].at(new Date(gy, gm - 1, gd).getDay());
        const monthName = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'].at(gm - 1);
        const p = (inner, align, first) => `<p${first ? ' class="ptop"' : ''} style="margin:0;${F}text-align:${align};font-weight:bold;${breakBefore && first ? 'page-break-before:always;' : ''}">${inner}</p>`;
        return p('รายงานผลกรรมการคุมสอบ', 'center', true)
            + p(subtitleText, 'center')
            + p(`วัน${dayName}ที่ ${gd} ${monthName} ${gy + 543}`, 'center')
            + p(g.period, 'right');
    };
    // หมายเหตุ/ผู้รายงาน: เส้นจุดเป็นเส้นขอบล่างของย่อหน้า (Word แสดงได้ ต่างจาก span ที่มีเส้นขอบ)
    const DOT = 'border-bottom:1.0pt dotted #000;';
    const footerHtml = `<p style="margin:6pt 0 0 0;${F}${DOT}"><b>หมายเหตุ</b></p>`
        + `<p style="margin:0;${F}${DOT}">&nbsp;</p>`
        + `<p style="margin:6pt 0 0 0;${F}text-align:right;"><b>ผู้รายงาน</b> ......................................................................</p>`;
    const tableOpen = `<table width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:collapse;">`;

    const styles = `
            @page { size: portrait; margin: 0; }
            body { ${F} color: #000; margin: 0; padding: 10mm; }
            /* @page margin: 0 เพื่อไม่ให้เบราว์เซอร์พิมพ์วันที่/ชื่อหน้า/about:blank; ขอบบนของทุกหน้าใช้ .ptop */
            @media print { body { padding: 0 10mm; } .ptop { padding-top: 10mm; } }
            tr { page-break-inside: avoid; }
    `;

    // 3. แบ่งหน้าตามความสูงจริงของแต่ละกล่อง (ไม่ตัดกล่องห้องข้ามหน้า) ทุกหน้ามีหัวเอกสาร หัวตาราง และหมายเหตุ/ผู้รายงาน
    const pages = paginateSupervisionReport(groups, styles,
        g => headerHtml(g, false) + tableOpen + theadHtml + '</table>' + footerHtml,
        tableOpen + theadHtml + '</table>',
        b => tableOpen + theadHtml + blockHtml(b) + '</table>');

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>รายงานผลกรรมการคุมสอบ</title>
        <style>${styles}</style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
    <div data-word-raw="1">
    `;
    pages.forEach((pg, i) => {
        html += headerHtml(pg.group, i > 0) + tableOpen + theadHtml + pg.blocks.map(blockHtml).join('') + '</table>' + footerHtml;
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

function paginateSupervisionReport(groups, styles, fixedHtml, theadTable, blockTable) {
    const MM = 96 / 25.4;
    // A4 แนวตั้ง ลบขอบบน-ล่าง 10 มม. แล้วใช้แค่ 92%: เผื่อ Word/เครื่องพิมพ์จัดบรรทัดสูงกว่าเบราว์เซอร์เล็กน้อย
    const avail0 = (297 * MM - 20 * MM) * 0.92;
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:absolute;left:-10000px;top:0;border:0;visibility:hidden;width:210mm;height:3000px;';
    document.body.appendChild(iframe);
    try {
        const d = iframe.contentDocument;
        const override = typeof printOverrideCss === 'function' ? printOverrideCss() : '';
        d.open();
        d.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${styles}${override} body { padding: 0 10mm !important; }</style></head><body></body></html>`);
        d.close();
        const pages = [];
        groups.forEach(group => {
            d.body.innerHTML = `<div id="h">${fixedHtml(group)}</div>`;
            const fixedH = d.getElementById('h').getBoundingClientRect().height;
            d.body.innerHTML = theadTable;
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
