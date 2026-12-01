// ----------------------------------------
// ส่วนแสดงตารางสอบทั้งหมด (Report Management)
// ----------------------------------------

function renderFullReport() {
    const tbody = document.getElementById('report-body');
    if(!tbody) return;
    
    const filterDept = document.getElementById('report-filter-dept').value;
    
    let filtered = appData.schedule.map(s => ({ 
            ...s, 
            exam: appData.exams.find(e => e.id == s.exam_id), 
            room: appData.rooms.find(r => r.id == s.room_id) 
        }))
        .filter(item => item.exam && isExamInCurrentTerm(item.exam) && (filterDept === "" || item.exam.department === filterDept))
        .sort((a, b) => a.exam_date.localeCompare(b.exam_date) || a.start_time.localeCompare(b.start_time));
        
    if(filtered.length === 0) { 
        tbody.innerHTML = '<tr><td colspan="7" class="p-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">ไม่มีข้อมูลการจัดตารางสอบ</td></tr>'; 
        return; 
    }
    
    let html = '';
    filtered.forEach((item, index) => {
        const endTimeInt = parseInt(item.start_time.split(':')[0]) + parseInt(item.duration_hours);
        const timeLabel = `${item.start_time.substring(0,5)}-${(endTimeInt < 10 ? '0' : '') + endTimeInt}:00`;
        
        const dateDisplay = formatThaiDate(item.exam_date);
        const timeDisplay = timeLabel;
        
        const isNewDate = index === 0 || item.exam_date !== filtered[index-1].exam_date;
        const borderClass = (isNewDate && index !== 0) ? 'border-t-4 border-slate-200' : 'border-t border-slate-100';
        
        html += `
            <tr class="${borderClass} hover:bg-slate-50 transition-colors">
                <td class="p-5 border-r border-slate-100 font-black text-slate-900">${dateDisplay}</td>
                <td class="p-5 border-r border-slate-100 text-center font-bold text-blue-600">${timeDisplay}</td>
                <td class="p-5 border-r border-slate-100 font-black text-indigo-700 uppercase">${escapeHtml(item.exam.subject_code)}</td>
                <td class="p-5 border-r border-slate-100 font-bold text-slate-800">${escapeHtml(item.exam.subject_name)}</td>
                <td class="p-5 border-r border-slate-100 text-center font-medium">${escapeHtml(item.exam.section)}</td>
                <td class="p-5 border-r border-slate-100 text-center font-bold text-slate-600">${item.student_count || 0} คน</td>
                <td class="p-5 text-center"><span class="bg-slate-100 px-3 py-1 rounded-full font-black text-xs text-slate-600">${escapeHtml(item.room.room_name)}</span></td>
            </tr>
        `;
    });
    
    tbody.innerHTML = html;
}

function printReport() {
    const deptSelect = document.getElementById('report-filter-dept');
    const deptName = deptSelect.value ? `ภาควิชา: ${escapeHtml(deptSelect.value)}` : 'ทุกภาควิชา';
    const tbodyContent = document.getElementById('report-body').innerHTML;
    
    if (appData.schedule.length === 0 || tbodyContent.includes('ไม่มีข้อมูลการจัดตารางสอบ')) {
        alert('ไม่มีข้อมูลสำหรับพิมพ์');
        return;
    }

    let printWindow = window.open('', '_blank');
    let html = `
    <!DOCTYPE html>
    <html lang="th">
    <head>
        <meta charset="UTF-8">
        <title>พิมพ์รายงานตารางสอบ</title>
        <style>
            @page { size: landscape; margin: 0; }
            body { font-family: 'TH SarabunPSK', 'Sarabun', Tahoma, sans-serif; font-size: 16pt; color: #000; line-height: 1.4; padding: 10mm; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #000; padding: 10px 8px; vertical-align: top; }
            th { background-color: #f3f4f6 !important; -webkit-print-color-adjust: exact; text-align: center; font-weight: bold; }
            thead { display: table-header-group; }
            tr { page-break-inside: avoid; }
            .print-header-container { text-align: center; padding-bottom: 20px; border: none !important; background: transparent !important; }
            .print-title { font-size: 24pt; font-weight: bold; margin-bottom: 5px; }
            .print-subtitle { font-size: 18pt; color: #333; }
            .c-date { width: 12%; text-align: left; }
            .c-time { width: 10%; text-align: center; }
            .c-code { width: 12%; text-align: left; }
            .c-name { width: 30%; text-align: left; }
            .c-sec { width: 8%; text-align: center; }
            .c-std { width: 10%; text-align: center; }
            .c-room { width: 18%; text-align: center; }
            td.text-center { text-align: center; }
        </style>
    </head>
    <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
        <table>
            <thead>
                <tr>
                    <th colspan="7" class="print-header-container">
                        <div class="print-title">ตารางสอบ</div>
                        <div class="print-subtitle">${deptName}</div>
                    </th>
                </tr>
                <tr>
                    <th class="c-date">วันที่</th>
                    <th class="c-time">เวลา</th>
                    <th class="c-code">รหัสวิชา</th>
                    <th class="c-name">ชื่อวิชา</th>
                    <th class="c-sec">ตอน</th>
                    <th class="c-std">จำนวน นศ.</th>
                    <th class="c-room">ห้องสอบ</th>
                </tr>
            </thead>
            <tbody>
                ${tbodyContent.replace(/text-blue-600|text-indigo-700|text-slate-800|text-slate-600|bg-slate-100|text-slate-900/g, '')}
            </tbody>
        </table>
    </body>
    </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
}