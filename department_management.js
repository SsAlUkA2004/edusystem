// ----------------------------------------
// ส่วนจัดการสาขาวิชา (Department Management)
// ----------------------------------------

function renderDepartments() {
    const list = document.getElementById('departments-list');
    if(!list) return;
    
    list.innerHTML = appData.departments.map((d, i) => `
        <tr class="hover:bg-teal-50/30">
            <td class="p-5 text-center font-black text-slate-400 text-xs">${i + 1}</td>
            <td class="p-5 font-bold">${escapeHtml(d.dept_name)}</td>
            <td class="p-5 text-center">
                <div class="flex justify-center gap-2">
                    <button onclick="editDepartmentById(${d.id})" class="text-teal-500 hover:bg-teal-50 p-2 rounded-lg" title="แก้ไข">
                        <i data-lucide="edit-3" class="w-4 h-4"></i>
                    </button>
                    <button onclick="deleteDepartmentById(${d.id})" class="text-red-400 hover:bg-red-50 p-2 rounded-lg" title="ลบ">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
    
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
}

async function deleteDepartmentById(id) { 
    if(confirm('ยืนยันลบสาขานี้?')) { 
        await fetch('api.php?action=delete_department', {
            method: 'POST', 
            body: createFD({id})
        }); 
        loadData(); 
    } 
}

function openDepartmentModal() { 
    document.getElementById('dept-modal-title').innerText = "เพิ่มสาขาวิชาใหม่"; 
    document.getElementById('dept-id').value = ''; 
    document.getElementById('dept-name').value = ''; 
    openModal('department'); 
}

function editDepartmentById(id) { 
    const data = appData.departments.find(d => d.id == id); 
    if(!data) return; 
    
    document.getElementById('dept-modal-title').innerText = "แก้ไขสาขาวิชา"; 
    document.getElementById('dept-id').value = data.id; 
    document.getElementById('dept-name').value = data.dept_name; 
    openModal('department'); 
}

async function submitDepartment() { 
    const fd = createFD({
        id: document.getElementById('dept-id').value, 
        dept_name: document.getElementById('dept-name').value
    }); 
    
    try {
        const res = await fetch('api.php?action=save_department', {method: 'POST', body: fd}); 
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

// อัปเดตฟังก์ชัน updateDeptSelects ให้คงข้อความ Default ไว้
function updateDeptSelects() { 
    const htmlForm = '<option value="">-- เลือกสาขาวิชา --</option>' + appData.departments.map(d => `<option value="${escapeHtml(d.dept_name)}">${escapeHtml(d.dept_name)}</option>`).join(''); 
    
    document.querySelectorAll('.dept-dynamic-select').forEach(s => { 
        const v = s.value; 
        s.innerHTML = htmlForm; 
        s.value = v; 
    }); 
    
    document.querySelectorAll('.filter-dynamic-dept').forEach(s => { 
        const v = s.value; 
        const firstOptionText = s.options.length > 0 ? s.options[0].text : 'ทั้งหมด';
        s.innerHTML = `<option value="">${escapeHtml(firstOptionText)}</option>` + appData.departments.map(d => `<option value="${escapeHtml(d.dept_name)}">${escapeHtml(d.dept_name)}</option>`).join(''); 
        s.value = v; 
    }); 
}