// ----------------------------------------
// ส่วนจัดการผังตารางสอบ (Schedule Management)
// ----------------------------------------

// แสดงรายการวันที่ที่มีการจัดตารางสอบแล้ว (เฉพาะเทอมปัจจุบัน) ใน dropdown
function renderScheduledDates() {
    const sel = document.getElementById('scheduled-dates-select');
    if (!sel || typeof appData === 'undefined' || !appData.schedule) return;
    const selectedDate = document.getElementById('schedule-date').value;
    const termIds = (typeof currentTermExamIdSet === 'function') ? currentTermExamIdSet() : null;
    const counts = {};
    appData.schedule.forEach(s => {
        if (!s.exam_date) return;
        if (termIds && !termIds.has(String(s.exam_id))) return;
        counts[s.exam_date] = (counts[s.exam_date] || 0) + 1;
    });
    const dates = Object.keys(counts).sort();
    let html = `<option value="">${dates.length ? `-- เลือกวันที่ (${dates.length} วัน) --` : '-- ยังไม่มีวันที่จัด --'}</option>`;
    dates.forEach(d => {
        const label = (typeof formatThaiDate === 'function') ? formatThaiDate(d).replace('วันที่ ', '') : d;
        html += `<option value="${d}"${d === selectedDate ? ' selected' : ''}>${label} (${counts[d]} รายการ)</option>`;
    });
    sel.innerHTML = html;
}

function jumpToScheduledDate(date) {
    if (!date) return;
    const dateInput = document.getElementById('schedule-date');
    dateInput.value = date;
    renderSchedule();
}

function renderSchedule() {
    renderScheduledDates();
    const container = document.getElementById('schedule-grid');
    if(!container) return;
    const selectedDate = document.getElementById('schedule-date').value;
    const filterDept = document.getElementById('filter-grid').value;
    const termExamIds = currentTermExamIdSet();
    container.innerHTML = '';
    
    if(appData.rooms.length === 0) { 
        container.innerHTML = '<div class="p-12 text-center text-slate-400 font-bold uppercase">กรุณาเพิ่มห้องสอบก่อน</div>'; 
        return; 
    }

    appData.rooms.forEach(room => {
        const roomItemsAllTerms = appData.schedule.filter(s => s.room_id == room.id && s.exam_date == selectedDate);
        const roomItems = roomItemsAllTerms.filter(s => termExamIds.has(String(s.exam_id)));
        const lanes = [];
        const itemPlacements = roomItems.map(item => {
            const startH = parseInt(item.start_time.split(':')[0]);
            const endH = startH + parseInt(item.duration_hours);
            let laneIndex = 0;
            while (true) {
                if (!lanes[laneIndex]) lanes[laneIndex] = [];
                const isOverlap = lanes[laneIndex].some(range => (startH < range.end && endH > range.start));
                if (!isOverlap) { lanes[laneIndex].push({ start: startH, end: endH }); return { item, laneIndex }; }
                laneIndex++;
            }
        });

        const maxLane = lanes.length > 0 ? lanes.length : 1;
        const rowHeight = Math.max(160, maxLane * 145 + 20);
        const row = document.createElement('div');
        row.className = 'grid-container border-b border-slate-100 relative schedule-row overflow-visible';
        row.style.height = rowHeight + 'px';
        
        let html = `
            <div class="p-4 sticky-col flex flex-col justify-center items-center font-black text-slate-700 text-sm bg-white shadow-sm h-full">
                <div class="truncate w-full text-center">${escapeHtml(room.room_name)}</div>
                <div class="text-[10px] text-blue-500 font-bold">(${room.capacity || 0} คน)</div>
                <div class="flex gap-2 mt-2">
                    <button onclick="editRoomById(${room.id})" class="text-blue-400 hover:text-blue-600 flex-shrink-0"><i data-lucide="edit-3" class="w-4 h-4"></i></button>
                    <button onclick="deleteRoom(${room.id})" class="text-red-400 hover:text-red-600 flex-shrink-0"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
                </div>
            </div>`;
        
        for (let i = 9; i < 20; i++) {
            const timeStr = (i < 10 ? '0' : '') + i + ':00:00';
            
            // นับที่นั่งจากทุกเทอม (ห้องจริงเป็นห้องเดียวกัน) ให้ตรงกับที่ API ใช้ตรวจห้องเต็ม
            let usedCapacity = 0;
            roomItemsAllTerms.forEach(item => {
                const s = parseInt(item.start_time.split(':')[0]);
                const e = s + parseInt(item.duration_hours);
                if (i >= s && i < e) { usedCapacity += parseInt(item.student_count || 0); }
            });
            const capacityClass = usedCapacity >= room.capacity ? 'capacity-full' : (usedCapacity >= room.capacity * 0.8 ? 'capacity-warning' : '');
            const capacityHtml = `<div class="capacity-indicator ${capacityClass}">${usedCapacity}/${room.capacity}</div>`;

            html += `<div class="border-r border-slate-50 relative h-full" ondragover="allowDrop(event)" ondrop="drop(event, ${room.id}, '${timeStr}')">
                        <div class="slot-content">`;
            const itemsInThisSlot = itemPlacements.filter(p => p.item.start_time == timeStr);
            itemsInThisSlot.forEach(p => {
                const exam = appData.exams.find(e => e.id == p.item.exam_id);
                if (exam && (filterDept === "" || exam.department === filterDept)) {
                    const topPos = p.laneIndex * 145 + 10; 
                    html += renderScheduleCard(p.item, exam, topPos);
                }
            });
            html += `   </div>${capacityHtml}</div>`;
        }
        row.innerHTML = html; container.appendChild(row);
    });
    
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

function renderScheduleCard(item, exam, topPos) {
    const widthPct = (item.duration_hours * 100) - 1.5;
    const proctorList = [item.teacher_id, item.teacher_id2, item.teacher_id3].map(tid => appData.teachers.find(t => t.id == tid)?.name).filter(Boolean);
    const proctorNames = proctorList.length > 0 ? proctorList.map(escapeHtml).join(', ') : '<span class="text-red-400 font-bold italic text-[9px]">(ยังไม่จัดผู้คุมสอบ)</span>';
    const studentBadge = `<div class="inline-block bg-green-100 text-green-800 text-[10px] px-1.5 rounded border border-green-200 font-bold ml-1">${item.student_count || 0} คน</div>`;

    return `
        <div draggable="true" ondragstart="dragSchedule(event, ${item.id})" 
             class="schedule-card bg-white text-black rounded-xl shadow-xl border-2 border-black flex flex-col cursor-grab hover:bg-slate-50 transition-all overflow-hidden" 
             style="width: calc(${widthPct}% + ${(item.duration_hours - 1) * 1}px); top: ${topPos}px; height: 135px; min-width: 170px;">
            <div class="p-3 flex-1 flex flex-col min-w-0">
                <div class="flex justify-between items-start mb-1.5 gap-1">
                    <div class="font-black text-[13px] leading-tight flex-1 min-w-0">
                        <div class="flex flex-wrap items-center gap-1 mb-1">
                            <span class="bg-yellow-400 text-black px-1.5 rounded shadow-sm border border-black/10 inline-block">${escapeHtml(exam.subject_code)}</span> 
                            <span class="bg-blue-100 text-blue-900 px-1.5 rounded text-[11px] border border-blue-200 inline-block">${item.duration_hours} ชม.</span>
                        </div>
                        <span class="line-clamp-2">${escapeHtml(exam.subject_name)}</span>
                    </div>
                    <div class="flex gap-1 bg-slate-100 p-1 rounded-lg shrink-0 border border-black/20 self-start shadow-inner">
                        <button onclick="event.stopPropagation(); editScheduleProctors(${item.id})" class="w-5 h-5 flex items-center justify-center text-[13px] text-indigo-600 font-black hover:bg-white rounded transition-colors" title="จัดการผู้คุมสอบ"><i data-lucide="user-cog" class="w-3.5 h-3.5"></i></button>
                        <button onclick="event.stopPropagation(); changeDuration(${item.id}, 1)" class="w-5 h-5 flex items-center justify-center text-[13px] font-black hover:bg-white rounded transition-colors" title="เพิ่มเวลา">+</button>
                        <button onclick="event.stopPropagation(); changeDuration(${item.id}, -1)" class="w-5 h-5 flex items-center justify-center text-[13px] font-black hover:bg-white rounded transition-colors" title="ลดเวลา">-</button>
                        <button onclick="event.stopPropagation(); removeSchedule(${item.id})" class="w-5 h-5 flex items-center justify-center text-[13px] font-black hover:bg-red-600 hover:text-white rounded transition-colors" title="ลบวิชานี้ออก">×</button>
                    </div>
                </div>
                <div class="font-black text-[11px] mb-1 flex flex-wrap items-center gap-2">
                    <div class="bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200 truncate">สาขา: ${escapeHtml(exam.department)}</div>
                    <div class="bg-indigo-50 text-indigo-800 px-1.5 py-0.5 rounded border border-indigo-200 shrink-0">ตอน: ${escapeHtml(exam.section)}</div>
                    ${studentBadge}
                </div>
            </div>
            <div class="bg-slate-900 text-white px-3 py-2 flex items-center gap-2 mt-auto">
                <i data-lucide="user-check" class="w-4 h-4 text-yellow-400 shrink-0"></i>
                <div class="font-black text-[11px] truncate leading-tight flex-1">
                    <span class="text-yellow-400 mr-1 uppercase">ผู้คุม:</span> ${proctorNames}
                </div>
            </div>
        </div>`;
}

function allowDrop(ev) { ev.preventDefault(); }
function dragSchedule(ev, id) { ev.dataTransfer.setData("schedule_id", id); }
function drag(ev, id) { ev.dataTransfer.setData("exam_id", id); }

async function dropToSidebar(ev) { 
    ev.preventDefault(); 
    const sid = ev.dataTransfer.getData("schedule_id"); 
    if(sid) { 
        await fetch('api.php?action=remove_schedule', {method: 'POST', body: createFD({id: sid})}); 
        loadData(); 
    } 
}

async function drop(ev, roomId, startTime) {
    ev.preventDefault();
    const examId = ev.dataTransfer.getData("exam_id");
    const scheduleId = ev.dataTransfer.getData("schedule_id");
    const examDate = document.getElementById('schedule-date').value;
    let newScheduleId = null; 
    
    try {
        if (scheduleId) {
            // ย้ายแบบ UPDATE ในที่เดิม: ถ้าย้ายไม่ได้ แถวเดิมและผู้คุมสอบยังอยู่ครบ
            const res = await fetch('api.php?action=move_schedule', { method: 'POST', body: createFD({id: scheduleId, room_id: roomId, start_time: startTime, exam_date: examDate}) });
            const result = await res.json();
            if(!result.success) { alert(result.error); }
        } else if (examId) {
            const res = await fetch('api.php?action=drop_schedule', { method: 'POST', body: createFD({exam_id: examId, room_id: roomId, start_time: startTime, exam_date: examDate}) });
            const result = await res.json();
            if(!result.success) { alert(result.error); }
            else { newScheduleId = result.new_id; }
        }
        
        await loadData();
        
        if (newScheduleId) {
            editScheduleProctors(newScheduleId);
        }
        
    } catch(e) {
        console.error(e);
        alert("เกิดข้อผิดพลาดในการดึงข้อมูล");
    }
}

async function clearScheduleByDate() {
    const date = document.getElementById('schedule-date').value;
    if(!date) return;
    if(confirm(`คุณต้องการล้างข้อมูลการจัดสอบของวันที่ ${formatThaiDate(date)} ใช่หรือไม่?\n\nข้อมูลการจัดสอบทั้งหมดในวันนี้จะถูกลบ และวิชาจะถูกย้ายกลับไปที่ "รายการวิชาสอบ"`)) {
        const fd = new FormData();
        fd.append('exam_date', date);
        try {
            const res = await fetch('api.php?action=delete_schedule_by_date', {method: 'POST', body: fd});
            const result = await res.json();
            if(result.success) { loadData(); } else { alert('เกิดข้อผิดพลาดในการลบข้อมูล: ' + (result.error || 'ไม่ทราบสาเหตุ')); }
        } catch(e) { console.error(e); alert('เกิดข้อผิดพลาดในการเชื่อมต่อ'); }
    }
}

async function changeDuration(id, delta) { 
    try {
        const res = await fetch('api.php?action=update_duration', {method: 'POST', body: createFD({id, delta})}); 
        const result = await res.json();
        if(!result.success) { alert(result.error || 'เกิดข้อผิดพลาดในการเปลี่ยนเวลา'); }
        loadData(); 
    } catch(e) { console.error(e); alert('การเชื่อมต่อมีปัญหา'); }
}

async function removeSchedule(id) { 
    if(confirm('ลบออกจากตาราง?')) { 
        await fetch('api.php?action=remove_schedule', {method: 'POST', body: createFD({id})}); 
        loadData(); 
    } 
}