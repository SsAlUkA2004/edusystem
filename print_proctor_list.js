// ----------------------------------------
// เอกสารที่ 1: พิมพ์รายชื่อคุมสอบ
// ----------------------------------------
function executePrintProctorList(selectedDates, examType, semester, year) {
    // เฉพาะวิชาของเทอมที่เลือกอยู่ (วันสอบอาจซ้ำกับเทอมอื่น)
    const termIds = currentTermExamIdSet();
    let filteredSchedules = appData.schedule.filter(s => selectedDates.includes(s.exam_date) && termIds.has(String(s.exam_id)));
    
    const dateLabels = selectedDates.map(d => formatThaiDate(d).replace('วันที่ ', '')).join(', ');
    const fullDateHeader = `วันที่ ${dateLabels}`;

    const subtitleText = `ตารางคุมสอบ${examType}เรียนที่ ${semester} ปีการศึกษา ${year}`;

    let reportData = [];
    
    filteredSchedules.forEach(item => {
        const exam = appData.exams.find(e => e.id == item.exam_id);
        const room = appData.rooms.find(r => r.id == item.room_id);
        if(!exam || !room) return;

        const startH = parseInt(item.start_time.split(':')[0]);
        const endH = startH + parseInt(item.duration_hours);
        const timeLabel = `${item.start_time.substring(0,5)}-${(endH < 10 ? '0' : '') + endH}:00`;
        
        let timePeriod = '';
        if (startH < 13) timePeriod = 'Morning';
        else if (startH < 17) timePeriod = 'Afternoon';
        else timePeriod = 'Evening';

        const proctors = [item.teacher_id, item.teacher_id2, item.teacher_id3]
            .map(tid => appData.teachers.find(t => t.id == tid)?.name).map(n => n && escapeHtml(n))
            .filter(Boolean);
        const proctorDisplay = proctors.length > 0 ? proctors.join('<br>') : '<span style="color:#999;font-style:italic;">ยังไม่ระบุผู้คุมสอบ</span>';

        let existingGroup = reportData.find(g => g.roomName === room.room_name && g.timePeriod === timePeriod && g.timeLabel === timeLabel);
        
        if (existingGroup) {
            if (!existingGroup.proctorDisplay.includes(proctorDisplay) && proctors.length > 0) {
                existingGroup.proctorDisplay += '<br>' + proctorDisplay;
            }
            existingGroup.duration = Math.max(existingGroup.duration, item.duration_hours);
        } else {
            reportData.push({
                timeLabel: timeLabel,
                timePeriod: timePeriod,
                roomName: room.room_name,
                proctorDisplay: proctorDisplay,
                duration: parseInt(item.duration_hours)
            });
        }
    });

    reportData.sort((a, b) => {
        let timeCmp = a.timeLabel.localeCompare(b.timeLabel);
        if (timeCmp !== 0) return timeCmp;
        return a.roomName.localeCompare(b.roomName);
    });

    let timeRowSpans = {};
    reportData.forEach(item => {
        timeRowSpans[item.timeLabel] = (timeRowSpans[item.timeLabel] || 0) + 1;
    });

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>พิมพ์รายชื่อคุมสอบ</title>
        <style>
            @page { size: portrait; margin: 0; }
            /* @page margin: 0 = ไม่มีหัว-ท้ายกระดาษของเบราว์เซอร์; ขอบบน-ล่างทุกหน้าใช้แถวเว้นว่างใน thead/tfoot ที่พิมพ์ซ้ำทุกหน้า (ไม่แสดงใน Word) */
            .pspace { display: none; }
            @media print { body { padding: 0 15mm !important; } .pspace { display: table-row; } .pspace td { height: 12mm; border: none !important; padding: 0 !important; } }
            body { font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 14pt; color: #000; line-height: 1.4; padding: 15mm; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th, td { border: 1px solid #000; padding: 10px; vertical-align: middle; font-weight: normal; }
            th { background-color: #f3f4f6 !important; -webkit-print-color-adjust: exact; text-align: center; font-weight: bold; }
            td { font-size: 12pt; } /* ปรับขนาดฟอนต์ข้อมูลในตารางเป็น 12pt */
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            .print-header-container { text-align: center; padding-bottom: 20px; border: none !important; background: transparent !important; }
            .print-title { font-size: 14pt; font-weight: bold; margin-bottom: 5px; }
            .print-subtitle { font-size: 14pt; font-weight: bold; margin-bottom: 5px; }
            .print-date { font-size: 14pt; font-weight: bold; }
            .c-time { width: 20%; text-align: center; font-weight: normal; }
            .c-room { width: 20%; text-align: center; font-weight: normal; }
            .c-proctor { width: 45%; font-weight: normal; }
            .c-hours { width: 15%; text-align: center; font-weight: normal; }
            .text-center { text-align: center; }
            thead th { font-weight: bold !important; } /* หัวเอกสารและหัวคอลัมน์เป็นตัวหนา (ชนะ .c-time ฯลฯ ที่ตั้ง normal) */
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
        <table>
            <thead>
                <tr class="pspace"><td colspan="4"></td></tr>
                <tr>
                    <th colspan="4" class="print-header-container">
                        <div class="print-title">คณะครุศาสตร์อุตสาหกรรม</div>
                        <div class="print-subtitle">${subtitleText}</div>
                        <div class="print-date">${fullDateHeader}</div>
                    </th>
                </tr>
                <tr>
                    <th class="c-time">เวลา</th>
                    <th class="c-room">ห้อง</th>
                    <th class="c-proctor">ชื่อกรรมการคุมสอบ</th>
                    <th class="c-hours">ชั่วโมง</th>
                </tr>
            </thead>
            <tfoot><tr class="pspace"><td colspan="4"></td></tr></tfoot>
            <tbody>
    `;

    let printedTimes = {};

    reportData.forEach(item => {
        html += `<tr>`;
        
        if (!printedTimes[item.timeLabel]) {
            html += `<td rowspan="${timeRowSpans[item.timeLabel]}" class="text-center c-time" style="vertical-align: top; padding-top: 15px;">${item.timeLabel}</td>`;
            printedTimes[item.timeLabel] = true;
        }

        html += `
            <td class="text-center c-room">${escapeHtml(item.roomName)}</td>
            <td class="c-proctor">${item.proctorDisplay}</td>
            <td class="text-center c-hours">${item.duration}</td>
        </tr>`;
    });

    html += `
            </tbody>
        </table>
    </body>
    </html>
    `;
    printWindow.document.open(); printWindow.document.write(html); printWindow.document.close();
    closeModal();
}