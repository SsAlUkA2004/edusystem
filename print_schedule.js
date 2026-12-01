// ----------------------------------------
// เอกสาร: พิมพ์ผังตารางสอบ (แนวนอน)
// ----------------------------------------

function printSchedule() {
    const selectedDate = document.getElementById('schedule-date').value;
    if (!selectedDate) {
        alert("กรุณาเลือกวันที่ต้องการพิมพ์ตารางสอบก่อนครับ");
        return;
    }

    const dateLabel = formatThaiDate(selectedDate);
    const termIds = currentTermExamIdSet(); // เฉพาะเทอมที่เลือก ให้ตรงกับผังบนหน้าจอ
    const todaysSchedules = appData.schedule.filter(s => s.exam_date === selectedDate && termIds.has(String(s.exam_id)));
    
    let printWindow = openPrintOutput();
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>พิมพ์ผังตารางสอบ - ${dateLabel}</title>
        <style>
            @page { size: landscape; margin: 0; }
            body { font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 10pt; color: #000; line-height: 1.3; padding: 10mm; }
            
            /* บังคับความกว้างตารางให้คงที่ (Fixed Layout) เพื่อให้ช่องเวลาเท่ากันทุกช่อง */
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; table-layout: fixed; }
            
            /* ปรับแถว คอลัมน์ ให้ใช้ฟอนต์ 10pt, TH SarabunPSK และเอาตัวหนาออก */
            th, td { border: 1px solid #000; padding: 5px; text-align: center; vertical-align: middle; font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 10pt; font-weight: normal; overflow: hidden; word-wrap: break-word; }
            th { background-color: #f3f4f6; text-align: center; font-weight: normal; }
            
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            .print-header-container { text-align: center; padding-bottom: 15px; border: none !important; background: transparent !important; }
            
            /* ปรับส่วนหัวเรื่องบนสุดให้เป็น 14pt ตามที่ต้องการ */
            .print-title { font-size: 14pt; font-weight: normal; margin-bottom: 5px; }
            
            /* กำหนดความกว้างของคอลัมน์ (ห้องสอบ 12% ส่วนช่องเวลา 11 ช่อง ช่องละ 8%) */
            .room-col { width: 12%; }
            
            /* ปรับขนาดตัวอักษรของ row เวลา ลง 2 ระดับ (จาก 10pt เหลือ 8pt) */
            th:not(.room-col):not(.print-header-container) { width: 8%; font-size: 10pt; }
            
            /* ปรับให้เนื้อหาข้อมูลวิชาชิดซ้าย (flex-start และ text-align: left) */
            .exam-item { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; text-align: left; height: 100%; padding: 0 4px; }
            .exam-title { font-weight: normal; font-size: 10pt; margin-bottom: 4px; }
            .exam-proctor { font-size: 10pt; color: #333; }
            
            .bg-filled { background-color: #f8fafc; }
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
        <table>
            <thead>
                <tr>
                    <th colspan="12" class="print-header-container">
                        <div class="print-title">ผังตารางสอบ ประจำ${dateLabel}</div>
                    </th>
                </tr>
                <tr>
                    <th class="room-col">ห้องสอบ</th>
    `;
    
    // สร้างหัวตารางเวลาตั้งแต่ 09:00 ถึง 20:00 (11 ช่อง)
    for (let i = 9; i < 20; i++) {
        html += `<th>${(i < 10 ? '0' : '') + i}:00<br>-<br>${(i+1 < 10 ? '0' : '') + (i+1)}:00</th>`;
    }
    
    html += `
                </tr>
            </thead>
            <tbody>
    `;

    // วนลูปสร้างแถวสำหรับแต่ละห้องสอบ
    appData.rooms.forEach(room => {
        const roomItems = todaysSchedules.filter(s => s.room_id == room.id);
        
        html += `<tr><td class="room-col">${escapeHtml(room.room_name)}<br><span style="font-size:10pt;font-weight:normal;">(จุ ${room.capacity} คน)</span></td>`;
        
        let h = 9;
        while (h < 20) {
            // ค้นหาวิชาที่เริ่มสอบในชั่วโมงนี้
            const item = roomItems.find(s => parseInt(s.start_time.split(':')[0]) === h);
            
            if (item) {
                const exam = appData.exams.find(e => e.id == item.exam_id);
                const duration = parseInt(item.duration_hours) || 1;
                
                // คำนวณ colspan ให้รวมคอลัมน์ตามชั่วโมงการสอบ
                const span = Math.min(duration, 20 - h);
                
                let proctors = '-';
                if (exam) {
                     proctors = [item.teacher_id, item.teacher_id2, item.teacher_id3]
                            .map(tid => appData.teachers.find(t => t.id == tid)?.name).map(n => n && escapeHtml(n))
                            .filter(Boolean).join(', ') || 'ไม่ระบุ';
                }

                // สร้างเซลล์ที่มี colspan ยาวตามระยะเวลาสอบ
                html += `<td colspan="${span}" class="bg-filled">
                    <div class="exam-item">
                        <div class="exam-title">${exam ? escapeHtml(exam.subject_code) : ''} ${exam ? escapeHtml(exam.subject_name) : ''} <br>(ตอน ${exam ? escapeHtml(exam.section) : ''}) - ${item.student_count || 0} คน</div>
                        <div class="exam-proctor">ผู้คุมสอบ: ${proctors}</div>
                    </div>
                </td>`;
                
                h += span; // ข้ามชั่วโมงไปตามระยะเวลาที่สอบไปแล้ว
            } else {
                // เช็คว่ามีวิชาอื่นที่เริ่มสอบก่อนหน้านี้ แต่กินเวลาทับช่วงนี้หรือไม่
                const overlapping = roomItems.find(s => {
                    const start = parseInt(s.start_time.split(':')[0]);
                    const end = start + parseInt(s.duration_hours);
                    return h >= start && h < end;
                });

                if (overlapping) {
                    h++; // ข้ามไปเพราะโดน colspan ของชั่วโมงก่อนหน้ากินพื้นที่มาแล้ว
                } else {
                    html += `<td></td>`; // ช่องว่างถ้าไม่มีสอบ
                    h++;
                }
            }
        }
        
        html += `</tr>`;
    });

    html += `
            </tbody>
        </table>
    </body>
    </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
}