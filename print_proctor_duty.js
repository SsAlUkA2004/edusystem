// ----------------------------------------
// เอกสารที่ 6: รายละเอียดการปฏิบัติหน้าที่คุมสอบ
// ----------------------------------------
function executePrintProctorDuty(...args) {
    // รองรับการรับค่าแบบยืดหยุ่น (เผื่อกรณีไฟล์ HTML ยังไม่ได้ตัดตัวแปร selectedDates ออก)
    let semester, year, teacherId;
    if (args.length >= 4) {
        semester = args[1];
        year = args[2];
        teacherId = args[3];
    } else {
        semester = args[0];
        year = args[1];
        teacherId = args[2];
    }

    // ดึงข้อมูลอาจารย์ที่เลือก
    const teacher = appData.teachers.find(t => t.id == teacherId);
    if (!teacher) {
        alert("กรุณาเลือกอาจารย์ก่อนครับ");
        return;
    }
    const teacherFullName = escapeHtml(teacher.name);

    // คำนวณชั่วโมงรวมทั้งหมดของอาจารย์ท่านนี้ (ตรงกับหน้าข้อมูลอาจารย์)
    const teacherTotalHours = appData.schedule.reduce((acc, s) => { 
        if ([String(s.teacher_id), String(s.teacher_id2), String(s.teacher_id3)].includes(String(teacherId))) { 
            acc += parseInt(s.duration_hours || 0); 
        } 
        return acc; 
    }, 0);

    // กรองตาราง *เฉพาะอาจารย์คนนี้* โดยไม่ต้องสนใจวันที่ (ดึงมาทุกวัน)
    let mySchedules = appData.schedule.filter(s => {
        return (s.teacher_id == teacherId || s.teacher_id2 == teacherId || s.teacher_id3 == teacherId);
    });

    if (mySchedules.length === 0) {
        alert('ไม่พบข้อมูลการคุมสอบของอาจารย์ท่านนี้ในระบบครับ');
        return;
    }

    // จัดเรียง: วันที่ -> เวลา -> ห้องสอบ
    mySchedules.sort((a, b) => {
        let dateCmp = a.exam_date.localeCompare(b.exam_date);
        if (dateCmp !== 0) return dateCmp;
        let timeCmp = a.start_time.localeCompare(b.start_time);
        if (timeCmp !== 0) return timeCmp;
        return a.room_id - b.room_id;
    });

    let reportData = [];
    mySchedules.forEach(sch => {
        const room = appData.rooms.find(r => r.id == sch.room_id);
        const exam = appData.exams.find(e => e.id == sch.exam_id);
        if (!room || !exam) return;

        const startH = parseInt(sch.start_time.split(':')[0]);
        const endH = startH + parseInt(sch.duration_hours);
        const timeLabel = `${sch.start_time.substring(0,5)}-${(endH < 10 ? '0' : '') + endH}:00`;
        
        // นำรูปแบบ วันจันทร์/อังคาร/พุธ มาใช้ให้สวยงาม
        const dateObj = new Date(sch.exam_date);
        const thaiDays = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
        const dayName = thaiDays[dateObj.getDay()];
        const baseDateDisplay = formatThaiDate(sch.exam_date).replace('วันที่ ', '');
        const dateDisplay = `${dayName}ที่ ${baseDateDisplay}`;

        reportData.push({
            rawDate: sch.exam_date,
            dateLabel: dateDisplay,
            timeLabel: timeLabel,
            roomName: escapeHtml(room.room_name),
            subjectDisplay: escapeHtml(`${exam.subject_code} ${exam.subject_name}`)
        });
    });

    // คำนวณ Rowspan สำหรับ วันที่ และ เวลา
    reportData.forEach(item => {
        item.printDate = true; item.dateSpan = 1;
        item.printTime = true; item.timeSpan = 1;
    });

    for (let i = 0; i < reportData.length; i++) {
        // ยุบรวมช่อง "วันสอบ"
        if (reportData[i].printDate) {
            let span = 1;
            for (let j = i + 1; j < reportData.length; j++) {
                if (reportData[i].rawDate === reportData[j].rawDate) { span++; reportData[j].printDate = false; } else break;
            }
            reportData[i].dateSpan = span;
        }

        // ยุบรวมช่อง "เวลา"
        if (reportData[i].printTime) {
            let span = 1;
            for (let j = i + 1; j < reportData.length; j++) {
                // ต้องเป็นวันเดียวกันและเวลาเดียวกันถึงจะรวมช่อง
                if (reportData[i].rawDate === reportData[j].rawDate && reportData[i].timeLabel === reportData[j].timeLabel) {
                    span++; reportData[j].printTime = false;
                } else break;
            }
            reportData[i].timeSpan = span;
        }
    }

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>รายละเอียดการปฏิบัติหน้าที่คุมสอบ</title>
        <style>
            @page { size: portrait; margin: 0; }
            html, body { margin: 0; padding: 0; background: #fff; }
            body { font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 10pt; color: #000; line-height: 1.4; padding: 15mm; }
            
            /* ส่วนหัว 4 บรรทัด จัดกึ่งกลาง */
            .header-container { text-align: center; margin-bottom: 20px; }
            .print-title { font-size: 12pt; margin-bottom: 5px; }
            .print-subtitle { font-size: 12pt; margin-bottom: 5px; }
            .print-teacher { font-size: 12pt; margin-top: 5px; }
            
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10pt; }
            th, td { border: 1px solid #000; padding: 10px; vertical-align: top; font-weight: normal; }
            th { background-color: #f3f4f6 !important; -webkit-print-color-adjust: exact; text-align: center; font-weight: normal; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            
            .c-date { width: 22%; text-align: center; }
            .c-time { width: 20%; text-align: center; }
            .c-room { width: 18%; text-align: center; }
            .c-subj { width: 40%; }
            
            .text-center { text-align: center; }
            
            /* ส่วนท้าย จัดกึ่งกลาง */
            .footer-content { margin-top: 40px; text-align: center; font-size: 12pt; padding-bottom: 20px; font-weight: normal; }
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
        
        <!-- ข้อมูลส่วนหัว 4 บรรทัด -->
        <div class="header-container">
            <div class="print-title">รายละเอียดการปฎิบัติหน้าที่คุมสอบ</div>
            <div class="print-subtitle">คณะครุศาสตร์อุตสาหกรรม</div>
            <div class="print-subtitle">ประจำภาคเรียนที่ ${semester}/${year}</div>
            <div class="print-teacher">${teacherFullName}</div>
        </div>

        <table>
            <thead>
                <tr>
                    <th class="c-date">วันสอบ</th>
                    <th class="c-time">เวลา</th>
                    <th class="c-room">ห้องสอบ</th>
                    <th class="c-subj">ชื่อวิชาที่สอบ</th>
                </tr>
            </thead>
            <tbody>
    `;

    reportData.forEach(item => {
        html += `<tr>`;
        
        if (item.printDate) {
            html += `<td rowspan="${item.dateSpan}" class="text-center c-date" style="padding-top: 15px;">${item.dateLabel}</td>`;
        }
        
        if (item.printTime) {
            html += `<td rowspan="${item.timeSpan}" class="text-center c-time" style="padding-top: 15px;">${item.timeLabel}</td>`;
        }

        html += `
                <td class="text-center c-room">${item.roomName}</td>
                <td class="c-subj">${item.subjectDisplay}</td>
            </tr>
        `;
    });

    html += `
            </tbody>
        </table>
        
        <!-- ข้อมูลสรุปจำนวนชั่วโมงท้ายตาราง -->
        <div class="footer-content">
            จำนวนชั่วโมงในการปฎิบัติหน้าที่คุมสอบ ${teacherTotalHours} ชั่วโมง
        </div>

    </body>
    </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    
    closeModal();
}