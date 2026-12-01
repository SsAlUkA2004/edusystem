// ----------------------------------------
// เอกสารที่ 5: รีพอร์ตรายละเอียดวิชา / หน้าซองข้อสอบ
// ----------------------------------------
function executePrintSubjectDetails(selectedDates, examType, semester, year, subjectId, deadlineDate) {
    // 1. คำนวณลำดับ (Sequence) นักศึกษาทั้งหมดเพื่อความถูกต้อง
    let sortedAllSchedules = [...appData.schedule].sort((a, b) => {
        if (a.exam_id !== b.exam_id) return a.exam_id - b.exam_id;
        let dateCmp = a.exam_date.localeCompare(b.exam_date);
        if (dateCmp !== 0) return dateCmp;
        let timeCmp = a.start_time.localeCompare(b.start_time);
        if (timeCmp !== 0) return timeCmp;
        return a.room_id - b.room_id;
    });

    let seqTracker = {};
    sortedAllSchedules.forEach(sch => {
        if (!seqTracker[sch.exam_id]) seqTracker[sch.exam_id] = 1;
        let count = parseInt(sch.student_count) || 0;
        if (count > 0) {
            let start = seqTracker[sch.exam_id];
            let end = start + count - 1;
            let startStr = start < 10 ? '0' + start : start;
            let endStr = end < 10 ? '0' + end : end;
            sch._sequence = `${startStr}-${endStr}`;
            seqTracker[sch.exam_id] = end + 1;
        } else {
            sch._sequence = '-';
        }
    });

    // 2. กรองข้อมูลตามวิชาที่เลือก และ วันที่ ที่เลือก
    let filteredSchedules = sortedAllSchedules.filter(s => s.exam_id == subjectId && selectedDates.includes(s.exam_date));

    if (filteredSchedules.length === 0) {
        alert('วิชาที่เลือก ไม่มีการจัดสอบในวันที่คุณเลือกครับ');
        return;
    }

    const exam = appData.exams.find(e => e.id == subjectId);
    if (!exam) return;

    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>หน้าซองข้อสอบ</title>
        <style>
            /* margin หน้ากระดาษเป็น 0 เพื่อตัด header/footer ของเบราว์เซอร์ แล้วไปใส่ระยะขอบที่ .page-container แทน */
            @page { size: A4 portrait; margin: 0; }
            html, body { margin: 0; padding: 0; background: #fff; }
            
            /* ปรับขนาดตัวอักษรพื้นฐานให้ใหญ่ขึ้นเล็กน้อย (14pt) เพื่อให้เหมาะกับหน้าซอง */
            body { font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 14pt; color: #000; line-height: 1.4; font-weight: normal; }
            
            /* หัวใจสำคัญ: กำหนดความสูงให้เต็มหน้ากระดาษ (260mm คือ A4 หักขอบแล้ว) 
               และใช้ Flexbox กระจายเนื้อหา (space-between) ให้เต็มหน้าพอดี
            */
            .page-container { 
                position: relative; 
                width: 100%; 
                height: 296mm;            /* เต็มความสูง A4 (กันเศษ 1mm ไม่ให้ล้นไปหน้าว่าง) */
                box-sizing: border-box; 
                page-break-inside: avoid; 
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                padding: 15mm;            /* ระยะขอบ 15mm รอบด้านของทุกหน้า */
            }
            
            /* ตัดหน้ากระดาษ */
            .page-container + .page-container { page-break-before: always; }
            
            .header-section { text-align: center; }
            .logo { width: 90px; height: auto; display: block; margin: 0 auto 10px auto; }
            .title-bold { font-weight: normal; font-size: 16pt; margin: 0; line-height: 1.3; } /* เอาตัวหนาออก */
            
            .detail-section { margin-left: 5%; margin-right: 5%; }
            /* ใช้ตารางแทน flex เพื่อให้หน้าตาเหมือนกันทั้งตอนพิมพ์และไฟล์ Word */
            .detail-table { width: 100%; border-collapse: collapse; }
            .detail-table td { padding: 0 0 5px 0; border: none; font-size: 14pt; font-weight: normal; vertical-align: top; }
            .detail-label { width: 85px; white-space: nowrap; }
            .nowrap { white-space: nowrap; }
            .header-section, .detail-section, .summary-section, .absent-section { margin-bottom: 18pt; }
            
            .summary-section { text-align: center; }
            .summary-line { margin-bottom: 8px; }
            
            .absent-section { margin-left: 5%; margin-right: 5%; }
            .absent-title { font-weight: normal; margin-bottom: 10px; font-size: 15pt; } /* เอาตัวหนาออก */
            .absent-grid { width: 100%; border-collapse: collapse; }
            .absent-col { width: 50%; line-height: 1.8; padding: 0; border: none; vertical-align: top; font-size: 14pt; }
            
            .signature-section { text-align: center; }
            .sig-line { margin-bottom: 15px; }
            .sig-line:last-child { margin-bottom: 0; } 
            
            /* ปรับให้ส่วนวันส่งคะแนนมีกรอบและช่องว่างภายใน */
            .footer-deadline { font-weight: normal; border: 1px solid #000; padding: 10px 30px; display: inline-block; } 
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
    `;

    // วนลูปสร้างกระดาษ 1 แผ่น ต่อ 1 ห้องสอบ (ของวิชานั้นๆ)
    filteredSchedules.forEach((item, index) => {
        const room = appData.rooms.find(r => r.id == item.room_id);
        const roomName = room ? escapeHtml(room.room_name) : 'ไม่ระบุ';
        
        const startH = parseInt(item.start_time.split(':')[0]);
        const endH = startH + parseInt(item.duration_hours);
        const timeLabel = `${item.start_time.substring(0,5)}-${(endH < 10 ? '0' : '') + endH}:00`;
        
        // ----------------------------------------------------
        // คำนวณหาวันในสัปดาห์ (วันจันทร์, อังคาร, พุธ ...)
        // ----------------------------------------------------
        const dateObj = new Date(item.exam_date);
        const thaiDays = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
        const dayName = thaiDays[dateObj.getDay()];
        
        // ดึงวันที่แบบ 6 มีนาคม 2569
        const baseDateDisplay = formatThaiDate(item.exam_date).replace('วันที่ ', '');
        
        // นำมาต่อกันเป็น: วันศุกร์ที่ 6 มีนาคม 2569
        const dateDisplay = `${dayName}ที่ ${baseDateDisplay}`;
        // ----------------------------------------------------

        html += `
        <div class="page-container"${index > 0 ? ' style="page-break-before: always;"' : ''}>
            <!-- 1. ส่วนหัว (โลโก้ + ชื่อคณะ) -->
            <div class="header-section">
                <img src="https://upload.wikimedia.org/wikipedia/th/thumb/b/be/Seal_of_KMUTNB.svg/1280px-Seal_of_KMUTNB.svg.png" class="logo" width="90" height="90" alt="Logo" onerror="this.style.display='none'">
                <div class="title-bold">คณะครุศาสตร์อุตสาหกรรม</div>
                <div class="title-bold">มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ</div>
                <div class="title-bold">การสอบ${examType}เรียนที่ ${semester}/${year}</div>
            </div>
            
            <!-- 2. ข้อมูลวิชาและเวลาสอบ -->
            <div class="detail-section">
                <table class="detail-table">
                    <tr>
                        <td class="detail-label">รหัสวิชา</td>
                        <td colspan="2">${escapeHtml(exam.subject_code)}</td>
                        <td class="nowrap" style="text-align: right;">ตอนที่ ${escapeHtml(exam.section)}</td>
                    </tr>
                    <tr>
                        <td class="detail-label">ชื่อวิชา</td>
                        <td colspan="3">${escapeHtml(exam.subject_name)}</td>
                    </tr>
                    <tr>
                        <td class="detail-label">สอบวันที่</td>
                        <td colspan="3">${dateDisplay}</td>
                    </tr>
                    <tr>
                        <td class="detail-label">เวลา</td>
                        <td class="nowrap" style="width: 25%;">${timeLabel}</td>
                        <td class="nowrap" style="text-align: center;">ห้องสอบ &nbsp;&nbsp;&nbsp; ${roomName}</td>
                        <td class="nowrap" style="width: 25%; text-align: right;">ลำดับที่ &nbsp;&nbsp;&nbsp; ${item._sequence}</td>
                    </tr>
                </table>
            </div>
            
            <!-- 3. สรุปยอดนักศึกษา -->
            <div class="summary-section">
                <div class="summary-line">จำนวนผู้เข้าสอบทั้งหมด ${exam.student_count || 0} คน</div>
                <div class="summary-line">จำนวนผู้ที่มาสอบ...........................................คน</div>
                <div class="summary-line">จำนวนผู้ขาดสอบ............................................คน</div>
                <div class="summary-line">จำนวนสมุดคำตอบ...........................................เล่ม</div>
            </div>
            
            <!-- 4. รายชื่อนักศึกษาขาดสอบ -->
            <div class="absent-section">
                <div class="absent-title">รายชื่อนักศึกษาขาดสอบ</div>
                <table class="absent-grid"><tr>
                    <td class="absent-col">
                        1. ..............................................<br>
                        2. ..............................................<br>
                        3. ..............................................<br>
                        4. ..............................................<br>
                        5. ..............................................<br>
                    </td>
                    <td class="absent-col">
                        6. ..............................................<br>
                        7. ..............................................<br>
                        8. ..............................................<br>
                        9. ..............................................<br>
                        10. .............................................<br>
                    </td>
                </tr></table>
            </div>
            
            <!-- 5. ลายเซ็นและวันส่งคะแนน -->
            <div>
                <div class="signature-section">
                    <div class="sig-line">ลงชื่อ ................................................. กรรมการคุมสอบ</div>
                    <div class="sig-line">ลงชื่อ ................................................. กรรมการคุมสอบ</div>
                    <div class="sig-line">ลงชื่อ ................................................. กรรมการคุมสอบ</div>
                </div>
                
                ${examType === 'ปลายภาค' && deadlineDate ? `
                <div style="text-align: center; margin-top: 20px;">
                    <div class="footer-deadline">
                        วันสุดท้ายของการส่งคะแนน ${deadlineDate}
                    </div>
                </div>
                ` : ''}
            </div>
        </div>`;
    });

    html += `
    </body>
    </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    
    closeModal();
}