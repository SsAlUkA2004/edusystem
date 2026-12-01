// ดึงข้อมูลรายวิชาจากระบบทะเบียน (REG) -> พรีวิว -> นำเข้าผ่าน api.php?action=import_exams
let regRows = [];

async function regLoadStatus() {
    const el = document.getElementById('reg-status');
    if (!el) return;
    try {
        const r = await (await fetch('reg_api.php?action=status')).json();
        const map = {
            mock: ['bg-amber-100 text-amber-700', 'โหมดทดสอบ (ข้อมูลตัวอย่าง) — รอ API จาก REG'],
            live: ['bg-green-100 text-green-700', r.configured ? 'เชื่อมต่อ REG จริง' : 'โหมด live แต่ยังไม่ได้ตั้ง base_url'],
            off:  ['bg-slate-100 text-slate-600', 'ปิดใช้งาน'],
        };
        const [cls, txt] = map[r.mode] || map.off;
        el.className = `px-3 py-1 rounded-full text-xs font-bold ${cls}`;
        el.innerText = txt;
    } catch (e) { el.innerText = 'ตรวจสอบสถานะไม่ได้'; }
}

async function regTestConnection() {
    try {
        const r = await (await fetch('reg_api.php?action=test')).json();
        alert(r.success ? r.message : ('ทดสอบไม่สำเร็จ: ' + r.error));
    } catch (e) { alert('ทดสอบไม่สำเร็จ'); }
}

async function regFetchCourses() {
    const sem = getCurrentSemester(), yr = getCurrentYear();
    const tbody = document.getElementById('reg-preview');
    tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">กำลังดึงข้อมูล...</td></tr>`;
    try {
        const r = await (await fetch(`reg_api.php?action=fetch_courses&semester=${encodeURIComponent(sem)}&year=${encodeURIComponent(yr)}`)).json();
        if (!r.success) throw new Error(r.error);
        regRows = r.rows;
        regRenderPreview();
    } catch (e) {
        regRows = [];
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-red-500">ดึงข้อมูลไม่สำเร็จ: ${escapeHtml(e.message)}</td></tr>`;
        regUpdateSummary();
    }
}

function regRenderPreview() {
    const tbody = document.getElementById('reg-preview');
    const termIds = currentTermExamIdSet();
    const existing = new Set(appData.exams.filter(ex => termIds.has(String(ex.id))).map(ex => `${String(ex.subject_code).trim()}|${String(ex.section).trim()}`));
    if (!regRows.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">ไม่พบรายวิชา</td></tr>`;
    } else {
        tbody.innerHTML = regRows.map((r, i) => {
            const dup = existing.has(`${r.code}|${r.section}`);
            return `<tr class="${dup ? 'bg-slate-50 text-slate-400' : ''}">
                <td class="p-3 text-center"><input type="checkbox" class="reg-chk" data-i="${i}" ${dup ? 'disabled' : 'checked'} onchange="regUpdateSummary()"></td>
                <td class="p-3 font-bold">${escapeHtml(r.code)}</td>
                <td class="p-3">${escapeHtml(r.name)}</td>
                <td class="p-3 text-center">${escapeHtml(r.section)}</td>
                <td class="p-3 text-center">${r.credits}</td>
                <td class="p-3">${escapeHtml(r.department || '-')}</td>
                <td class="p-3 text-center">${r.student_count}${dup ? ' <span class="ml-1 text-[10px] bg-slate-200 px-2 py-0.5 rounded">มีแล้ว</span>' : ''}</td>
            </tr>`;
        }).join('');
    }
    regUpdateSummary();
}

function regToggleAll(on) {
    document.querySelectorAll('.reg-chk:not(:disabled)').forEach(c => c.checked = on);
    regUpdateSummary();
}

function regUpdateSummary() {
    const n = document.querySelectorAll('.reg-chk:checked').length;
    document.getElementById('reg-summary').innerText = regRows.length ? `พบ ${regRows.length} รายการ · เลือก ${n} รายการ` : '';
    document.getElementById('reg-import-btn').disabled = n === 0;
}

async function regImportSelected() {
    const sel = [...document.querySelectorAll('.reg-chk:checked')].map(c => regRows[c.dataset.i]);
    if (!sel.length) return;
    const sem = getCurrentSemester(), yr = getCurrentYear();
    const dbDepts = (appData.departments || []).map(d => d.dept_name);
    const data = sel.map(r => ({ ...r, department: dbDepts.includes(r.department) ? r.department : '' }));
    if (!confirm(`นำเข้า ${data.length} วิชา สู่ภาคเรียนที่ ${sem}/${yr}?`)) return;
    const fd = new FormData();
    fd.append('data', JSON.stringify(data));
    fd.append('semester', sem);
    fd.append('academic_year', yr);
    try {
        const r = await (await fetch('api.php?action=import_exams', { method: 'POST', body: fd })).json();
        if (!r.success) throw new Error(r.error || 'นำเข้าไม่สำเร็จ');
        alert(`นำเข้าสำเร็จ ${r.count} วิชา` + (r.skipped ? `\nข้ามวิชาซ้ำ ${r.skipped} วิชา` : ''));
        await loadData();
        regRenderPreview();
    } catch (e) { alert(e.message); }
}
