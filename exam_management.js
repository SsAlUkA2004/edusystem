// ----------------------------------------
// ส่วนจัดการข้อมูลการสอบ (Exam Management)
// ----------------------------------------

function handleExamImport(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        if (json.length < 2) { 
            alert("ไฟล์ไม่มีข้อมูลหรือรูปแบบไม่ถูกต้อง"); 
            return; 
        }
        
        const importedExams = [];
        const headers = json[0].map(h => String(h || '').trim());
        let codeIdx = headers.findIndex(h => h.includes("รหัส") || h.toLowerCase().includes("code"));
        let nameIdx = headers.findIndex(h => h.includes("ชื่อวิชา") || h.includes("รายวิชา") || h.toLowerCase().includes("subject") || h.toLowerCase().includes("name"));
        let secIdx = headers.findIndex(h => h.includes("ตอน") || h.toLowerCase().includes("section") || h.toLowerCase().includes("sec"));
        let deptIdx = headers.findIndex(h => h.includes("สาขา") || h.toLowerCase().includes("department") || h.toLowerCase().includes("dept"));
        let creditIdx = headers.findIndex(h => h.includes("หน่วยกิต") || h.toLowerCase().includes("credit"));
        const stdIdx = headers.findIndex(h => h.includes("จำนวนนักศึกษา") || h.includes("จำนวน") || h.toLowerCase().includes("student"));
        
        if (codeIdx === -1) codeIdx = 0; 
        if (nameIdx === -1) nameIdx = 1; 
        if (secIdx === -1) secIdx = 2; 
        if (deptIdx === -1) deptIdx = 3;
        
        const dbDepts = appData.departments.map(d => d.dept_name.trim());
        const unknownDepts = new Set();

        for (let i = 1; i < json.length; i++) { 
            const row = json[i]; 
            if (row[codeIdx] && row[nameIdx]) { 
                let rawCode = String(row[codeIdx]).trim(); 
                let cleanCode = rawCode.replace(/^[']+/, ''); 
                let rawDept = row[deptIdx] ? String(row[deptIdx]).trim() : ''; 
                let cleanDept = dbDepts.includes(rawDept) ? rawDept : '';
                if (rawDept && !cleanDept) unknownDepts.add(rawDept);
                importedExams.push({
                    code: cleanCode,
                    name: String(row[nameIdx]).trim(),
                    section: row[secIdx] ? String(row[secIdx]).trim() : '01',
                    department: cleanDept,
                    credits: creditIdx !== -1 ? (parseInt(row[creditIdx]) || 3) : 3,
                    student_count: stdIdx !== -1 ? (parseInt(row[stdIdx]) || 0) : 0
                });
            } 
        }
        
        if (importedExams.length > 0) { 
            const deptWarn = unknownDepts.size ? `\n\n⚠️ สาขาที่ไม่มีในระบบ (จะถูกเว้นว่าง): ${[...unknownDepts].join(', ')}` : '';
            if (confirm(`พบข้อมูลวิชาสอบ ${importedExams.length} วิชา ยืนยันการนำเข้าสู่ภาคเรียนที่ ${document.getElementById('global-semester').value}/${document.getElementById('global-year').value}?${deptWarn}`)) {
                const fd = new FormData(); 
                fd.append('data', JSON.stringify(importedExams)); 
                fd.append('semester', document.getElementById('global-semester').value);
                fd.append('academic_year', document.getElementById('global-year').value);

                try {
                    const res = await fetch('api.php?action=import_exams', { method: 'POST', body: fd }); 
                    const result = await res.json(); 
                    if (result.success) { 
                        alert(`นำเข้าสำเร็จ ${result.count} วิชา` + (result.skipped ? `\nข้ามวิชาที่มีอยู่แล้ว (รหัส+ตอนซ้ำ) ${result.skipped} วิชา` : ''));
                        loadData();
                    } else {
                        alert(result.error || 'นำเข้าไม่สำเร็จ');
                    }
                } catch(e) {
                    console.error("Error importing exams:", e);
                    alert("เกิดข้อผิดพลาดในการนำเข้าข้อมูล");
                }
            } 
        }
        event.target.value = '';
    }; 
    reader.readAsArrayBuffer(file);
}

function renderExams() {
    const list = document.getElementById('exams-list');
    if(!list) return;
    const searchVal = document.getElementById('search-exams-tab') ? document.getElementById('search-exams-tab').value.toLowerCase().trim() : '';
    
    let html = '';
    
    currentTermExams().forEach(ex => {
        const code = ex.subject_code ? String(ex.subject_code).toLowerCase() : '';
        const name = ex.subject_name ? String(ex.subject_name).toLowerCase() : '';
        if (searchVal && !code.includes(searchVal) && !name.includes(searchVal)) return;

        const scheds = appData.schedule.filter(s => s.exam_id == ex.id);
        const schedCount = scheds.reduce((sum, s) => sum + parseInt(s.student_count || 0), 0);
        const remaining = (parseInt(ex.student_count) || 0) - schedCount;

        if (scheds.length === 0 || remaining > 0) {
            const defaultProctors = [ex.teacher_id, ex.teacher_id2, ex.teacher_id3]
                .map(tid => appData.teachers.find(t => t.id == tid)?.name)
                .filter(Boolean).map(n => `<div class="mb-1">${escapeHtml(n)}</div>`).join('') || '<span class="text-slate-300 text-xs font-normal">รอระบุในห้องสอบ</span>';
            
            html += `<tr class="hover:bg-slate-100 transition-all bg-white border-b border-slate-50">
                <td class="p-5"><span class="text-slate-400 italic text-[10px] bg-slate-100 px-2 py-1 rounded">ยังไม่ระบุห้อง</span></td>
                <td class="p-5 font-black text-slate-700">${escapeHtml(ex.subject_code)}</td>
                <td class="p-5 font-bold">${escapeHtml(ex.subject_name)}</td>
                <td class="p-5 text-center">${escapeHtml(ex.section)}</td>
                <td class="p-5 text-xs font-bold text-indigo-600">${escapeHtml(ex.department)}</td>
                <td class="p-5 text-sm font-bold text-slate-500 opacity-60">${defaultProctors}</td>
                <td class="p-5 text-center"><span class="bg-orange-100 text-orange-700 px-3 py-1 rounded-full font-black text-xs">เหลือ ${remaining} คน</span></td>
                <td class="p-5">
                    <div class="flex justify-center gap-2">
                        <button onclick="editExamById(${ex.id})" class="text-blue-500 hover:bg-blue-50 p-2 rounded-lg" title="แก้ไขข้อมูลวิชา"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                        <button onclick="deleteExamById(${ex.id})" class="text-red-400 hover:bg-red-50 p-2 rounded-lg" title="ลบวิชา"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                    </div>
                </td>
            </tr>`;
        }

        scheds.forEach(sch => {
            const room = appData.rooms.find(r => r.id == sch.room_id);
            const roomName = room ? room.room_name : 'Unknown';
            const timeLabel = sch.start_time.substring(0,5);
            const roomDisplay = `<span class="bg-blue-100 text-blue-700 px-2 py-1 rounded text-[10px] font-black">${escapeHtml(roomName)}<br><span class="opacity-70">${formatThaiDate(sch.exam_date).split(' ')[1]} ${timeLabel}</span></span>`;
            
            const roomProctors = [sch.teacher_id, sch.teacher_id2, sch.teacher_id3]
                .map(tid => appData.teachers.find(t => t.id == tid)?.name)
                .filter(Boolean).map(n => `<div class="mb-1">${escapeHtml(n)}</div>`).join('') || '<span class="text-red-400 text-[10px] font-bold bg-red-50 px-2 py-1 rounded border border-red-100">กรุณาระบุผู้คุมสอบ</span>';

            html += `<tr class="hover:bg-blue-50 transition-all bg-blue-50/20 border-b border-blue-50">
                <td class="p-5">${roomDisplay}</td>
                <td class="p-5 font-black text-slate-700 opacity-70">${escapeHtml(ex.subject_code)}</td>
                <td class="p-5 font-bold opacity-70">${escapeHtml(ex.subject_name)}</td>
                <td class="p-5 text-center opacity-70">${escapeHtml(ex.section)}</td>
                <td class="p-5 text-xs font-bold text-indigo-600 opacity-70">${escapeHtml(ex.department)}</td>
                <td class="p-5 text-sm font-bold text-blue-900">${roomProctors}</td>
                <td class="p-5 text-center"><span class="bg-green-100 text-green-700 px-3 py-1 rounded-full font-black text-xs">${sch.student_count || 0} คน</span></td>
                <td class="p-5">
                    <div class="flex justify-center">
                        <button onclick="editScheduleProctors(${sch.id})" class="bg-white text-indigo-600 hover:bg-indigo-600 hover:text-white px-3 py-1.5 rounded-lg text-[10px] font-bold border border-indigo-200 transition-colors shadow-sm">
                            จัดผู้คุมสอบ
                        </button>
                    </div>
                </td>
            </tr>`;
        });
    });
    
    list.innerHTML = html;
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

function renderDraggableExams() { 
    const container = document.getElementById('draggable-exams-container'); 
    if(!container) return; 
    const filterVal = document.getElementById('filter-sidebar').value; 
    const searchVal = document.getElementById('search-sidebar') ? document.getElementById('search-sidebar').value.toLowerCase().trim() : '';
    
    const unscheduled = currentTermExams().filter(ex => {
        const scheduledCount = appData.schedule.filter(s => s.exam_id == ex.id).reduce((acc, s) => acc + (parseInt(s.student_count) || 0), 0);
        const remaining = (parseInt(ex.student_count) || 0) - scheduledCount;
        ex._temp_remaining = remaining;
        const hasRemaining = remaining > 0;
        const matchesDept = (filterVal === "" || ex.department === filterVal);
        const code = ex.subject_code ? String(ex.subject_code).toLowerCase() : '';
        const name = ex.subject_name ? String(ex.subject_name).toLowerCase() : '';
        const matchesSearch = code.includes(searchVal) || name.includes(searchVal);
        return hasRemaining && matchesDept && matchesSearch;
    });
    
    if(unscheduled.length === 0) { 
        container.innerHTML = '<div class="text-xs text-slate-400 text-center py-4">ไม่พบวิชาค้าง</div>'; 
        return; 
    } 
    
    container.innerHTML = unscheduled.map(ex => `
        <div draggable="true" ondragstart="drag(event, ${ex.id})" class="p-4 bg-white border border-slate-200 rounded-2xl shadow-sm text-[11px] hover:shadow-md transition-all cursor-grab active:cursor-grabbing">
            <div class="font-black text-slate-900 mb-1">${escapeHtml(ex.subject_code)} ${escapeHtml(ex.subject_name)}</div>
            <div class="flex justify-between items-center">
                <div class="text-blue-600 font-bold">${escapeHtml(ex.department)}</div>
                <div class="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full font-bold text-[10px]">เหลือ ${ex._temp_remaining} คน</div>
            </div>
        </div>
    `).join(''); 
}

async function deleteExamById(id) { 
    if(confirm('ยืนยันลบวิชานี้ (ข้อมูลที่จัดตารางไปแล้วจะหายด้วย)?')) { 
        await fetch('api.php?action=delete_exam', {method:'POST', body:createFD({id})}); 
        loadData(); 
    } 
}

// ----------------------------------------
// ระบบ Auto-fill รหัสวิชา (ดึงจากฐานข้อมูลเก่า)
// ----------------------------------------
function openExamModal() { 
    document.getElementById('exam-modal-title').innerText = "เพิ่มวิชาสอบใหม่"; 
    ['exam-id', 'ex-code', 'ex-name', 'ex-sec', 'ex-cred', 'ex-std', 'ex-t1', 'ex-t2', 'ex-t3', 'ex-dept', 'search-t1', 'search-t2', 'search-t3'].forEach(f => { 
        if(document.getElementById(f)) document.getElementById(f).value = ''; 
    }); 
    
    // สร้างรายการแนะนำรหัสวิชา (Datalist)
    const datalist = document.getElementById('historical-codes');
    if (datalist && appData.exams) {
        // ดึงรหัสวิชาที่ไม่ซ้ำกันทั้งหมด
        const uniqueCodes = [...new Set(appData.exams.map(e => e.subject_code))];
        datalist.innerHTML = uniqueCodes.map(code => `<option value="${escapeHtml(code)}">`).join('');
    }

    openModal('exam'); 
}

// เมื่อผู้ใช้พิมพ์รหัสวิชา ให้ดึงข้อมูลเก่ามาเติมอัตโนมัติ
function autoFillExamData() {
    const codeInput = document.getElementById('ex-code').value.trim();
    if (!codeInput || !appData.exams) return;

    // หารหัสวิชานี้จากข้อมูลที่มี (เอาตัวล่าสุด)
    const pastExams = appData.exams.filter(e => e.subject_code === codeInput);
    if (pastExams.length > 0) {
        const latest = pastExams[pastExams.length - 1];
        
        const nameEl = document.getElementById('ex-name');
        const credEl = document.getElementById('ex-cred');
        const deptEl = document.getElementById('ex-dept');
        const secEl = document.getElementById('ex-sec');

        // เติมเฉพาะช่องที่ผู้ใช้ยังไม่ได้กรอก
        if (nameEl.value === '') nameEl.value = latest.subject_name;
        if (credEl.value === '') credEl.value = latest.credits;
        if (deptEl.value === '') deptEl.value = latest.department;
        if (secEl.value === '') secEl.value = latest.section;
    }
}

function editExamById(id) { 
    const data = appData.exams.find(e => e.id == id); 
    if(!data) return; 
    
    document.getElementById('exam-modal-title').innerText = "แก้ไขข้อมูลวิชาสอบ"; 
    document.getElementById('exam-id').value = data.id; 
    document.getElementById('ex-code').value = data.subject_code; 
    document.getElementById('ex-name').value = data.subject_name; 
    document.getElementById('ex-sec').value = data.section; 
    document.getElementById('ex-cred').value = data.credits; 
    document.getElementById('ex-std').value = data.student_count || 0; 
    document.getElementById('ex-dept').value = data.department; 
    
    document.getElementById('ex-t1').value = data.teacher_id || ''; 
    document.getElementById('ex-t2').value = data.teacher_id2 || ''; 
    document.getElementById('ex-t3').value = data.teacher_id3 || ''; 
    
    const t1 = appData.teachers.find(t => t.id == data.teacher_id); 
    const t2 = appData.teachers.find(t => t.id == data.teacher_id2); 
    const t3 = appData.teachers.find(t => t.id == data.teacher_id3);
    
    document.getElementById('search-t1').value = t1 ? t1.name : ''; 
    document.getElementById('search-t2').value = t2 ? t2.name : ''; 
    document.getElementById('search-t3').value = t3 ? t3.name : ''; 
    
    openModal('exam'); 
}

async function submitExam() { 
    const fd = new FormData(); 
    fd.append('id', document.getElementById('exam-id').value); 
    fd.append('code', document.getElementById('ex-code').value); 
    fd.append('name', document.getElementById('ex-name').value); 
    fd.append('section', document.getElementById('ex-sec').value); 
    fd.append('credits', document.getElementById('ex-cred').value); 
    fd.append('student_count', document.getElementById('ex-std').value); 
    fd.append('department', document.getElementById('ex-dept').value); 
    fd.append('t1', document.getElementById('ex-t1').value); 
    fd.append('t2', document.getElementById('ex-t2').value); 
    fd.append('t3', document.getElementById('ex-t3').value); 
    
    fd.append('semester', document.getElementById('global-semester').value);
    fd.append('academic_year', document.getElementById('global-year').value);
    
    try {
        const res = await fetch('api.php?action=save_exam', {method: 'POST', body: fd}); 
        const result = await res.json();
        if(result.success) { 
            closeModal(); 
            loadData(); 
        } else { 
            alert(result.error || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล'); 
        }
    } catch(e) {
        console.error(e);
        alert('การเชื่อมต่อมีปัญหา');
    }
}

// ----------------------------------------
// ระบบคัดลอกวิชาทั้งหมดจากเทอมก่อนหน้า (Bulk Clone)
// ----------------------------------------
function openCloneExamModal() {
    document.getElementById('clone-target-sem').innerText = document.getElementById('global-semester').value;
    document.getElementById('clone-target-year').innerText = document.getElementById('global-year').value;
    openModal('clone-exam');
}

async function submitCloneExams() {
    const srcSem = document.getElementById('clone-source-sem').value;
    const srcYr = document.getElementById('clone-source-year').value;
    const tgtSem = document.getElementById('global-semester').value;
    const tgtYr = document.getElementById('global-year').value;

    if (srcSem === tgtSem && srcYr === tgtYr) {
        alert('ไม่สามารถดึงข้อมูลจากเทอมเดียวกันได้ครับ');
        return;
    }

    if (confirm(`ยืนยันการดึงข้อมูลวิชาทั้งหมดจากเทอม ${srcSem}/${srcYr} มาใส่ในเทอม ${tgtSem}/${tgtYr} ใช่หรือไม่?\n\n(จำนวนนักศึกษาและข้อมูลคนคุมสอบจะถูกรีเซ็ตให้ว่างเปล่า)`)) {
        const fd = new FormData();
        fd.append('source_sem', srcSem);
        fd.append('source_year', srcYr);
        fd.append('target_sem', tgtSem);
        fd.append('target_year', tgtYr);

        try {
            const res = await fetch('api.php?action=clone_exams', {method: 'POST', body: fd});
            const result = await res.json();
            if (result.success) {
                alert(`ดึงข้อมูลสำเร็จ! คัดลอกมาทั้งหมด ${result.count} วิชา`);
                closeModal();
                loadData();
            } else {
                alert('เกิดข้อผิดพลาด: ' + result.error);
            }
        } catch (e) {
            console.error(e);
            alert('การเชื่อมต่อมีปัญหา');
        }
    }
}