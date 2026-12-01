// ----------------------------------------
// ส่วนจัดการข้อมูลอาจารย์ (Teacher Management)
// ----------------------------------------

function renderTeachers() {
    const list = document.getElementById('teachers-list');
    if(!list) return;
    
    list.innerHTML = appData.teachers.map(t => {
        // คำนวณชั่วโมงรวมของอาจารย์แต่ละท่าน
        const totalHours = appData.schedule.reduce((acc, s) => { 
            if ([String(s.teacher_id), String(s.teacher_id2), String(s.teacher_id3)].includes(String(t.id))) { 
                acc += parseInt(s.duration_hours || 0); 
            } 
            return acc; 
        }, 0);
        
        return `
            <tr class="hover:bg-indigo-50/20 transition-colors">
                <td class="p-5 text-slate-400 text-xs font-bold">${escapeHtml(t.prefix)}</td>
                <td class="p-5 font-bold">${escapeHtml(t.name)}</td>
                <td class="p-5">${escapeHtml(t.department)}</td>
                <td class="p-5 text-center">
                    <span class="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-black">${totalHours} ชม.</span>
                </td>
                <td class="p-5 text-center">
                    <div class="flex justify-center gap-2">
                        <button onclick="editTeacherById(${t.id})" class="text-indigo-500 hover:bg-indigo-50 p-2 rounded-lg" title="แก้ไข">
                            <i data-lucide="edit-3" class="w-4 h-4"></i>
                        </button>
                        <button onclick="deleteTeacherById(${t.id})" class="text-red-400 hover:bg-red-50 p-2 rounded-lg" title="ลบ">
                            <i data-lucide="trash-2" class="w-4 h-4"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
    
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

async function deleteTeacherById(id) { 
    if(confirm('ยืนยันลบอาจารย์ท่านนี้?\nชื่อจะถูกนำออกจากผู้คุมสอบทุกห้องและทุกวิชาด้วย')) {
        await fetch('api.php?action=delete_teacher', {
            method: 'POST', 
            body: createFD({id})
        }); 
        loadData(); 
    } 
}

function openTeacherModal() { 
    document.getElementById('teacher-modal-title').innerText = "เพิ่มข้อมูลอาจารย์ใหม่"; 
    ['t-id', 't-pre', 't-name', 't-dept'].forEach(f => { 
        if(document.getElementById(f)) document.getElementById(f).value = ''; 
    }); 
    openModal('teacher'); 
}

function editTeacherById(id) { 
    const data = appData.teachers.find(t => t.id == id); 
    if(!data) return; 
    
    document.getElementById('teacher-modal-title').innerText = "แก้ไขข้อมูลอาจารย์"; 
    document.getElementById('t-id').value = data.id; 
    document.getElementById('t-pre').value = data.prefix; 
    document.getElementById('t-name').value = data.name; 
    document.getElementById('t-dept').value = data.department; 
    openModal('teacher'); 
}

async function submitTeacher() { 
    const fd = createFD({
        id: document.getElementById('t-id').value, 
        prefix: document.getElementById('t-pre').value, 
        name: document.getElementById('t-name').value, 
        department: document.getElementById('t-dept').value
    }); 
    
    try {
        const res = await fetch('api.php?action=save_teacher', {method: 'POST', body: fd}); 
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