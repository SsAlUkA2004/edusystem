<?php require_once 'auth.php'; require_login_html(); ?>
<!DOCTYPE html>
<html lang="th" class="h-full overflow-hidden">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ระบบจัดตารางสอบ - ยกระดับการจัดการ</title>
    <!-- หมายเหตุความปลอดภัย: cdn.tailwindcss.com เป็น Play CDN เหมาะกับงานทดสอบ
         สำหรับใช้งานจริงควรติดตั้ง Tailwind แบบ build (npm) เพื่อ pin เวอร์ชันและลดความเสี่ยง supply-chain -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- pin เวอร์ชัน lucide แทน @latest เพื่อความเสถียรและลดความเสี่ยง supply-chain -->
    <script src="https://unpkg.com/lucide@0.460.0/dist/umd/lucide.min.js"></script>
    <script src="https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js"></script>

    <!-- ฟังก์ชันป้องกัน XSS ส่วนกลาง: ต้องถูกประกาศก่อนไฟล์ JS อื่นๆ ทำงาน -->
    <script>
        function escapeHtml(value) {
            if (value === null || value === undefined) return '';
            return String(value).replace(/[&<>"']/g, function (c) {
                return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
            });
        }
    </script>

    <!-- นำเข้าไฟล์ JavaScript สำหรับการพิมพ์ให้ครบทุกฟังก์ชัน (เติม ?v=2 เพื่อล้างแคช) -->
    <script src="https://cdn.jsdelivr.net/npm/html-docx-js@0.3.1/dist/html-docx.js"></script>
    <script src="print_export.js?v=20"></script> <!-- ส่งออก พิมพ์ / Excel / Word -->
    <script src="print_proctor_list.js?v=9"></script>
    <script src="print_receipt_time.js?v=13"></script>
    <script src="print_exam_delivery.js?v=14"></script>
    <script src="print_proctor_report.js?v=11"></script> <!-- ฟอร์มที่ 4: รายงานผลการคุมสอบ -->
    <script src="print_subject_details.js?v=7"></script> <!-- ฟอร์มที่ 5: หน้าซองข้อสอบ (รายละเอียดวิชา) -->
    <script src="print_proctor_duty.js?v=7"></script> <!-- ฟอร์มที่ 6 -->
    
    <script src="department_management.js?v=4"></script>
    <script src="teacher_management.js?v=4"></script>
    <script src="exam_management.js?v=4"></script>
    <script src="report_management.js?v=4"></script>
    <script src="schedule_management.js?v=4"></script>
    <script src="print_schedule.js?v=8"></script>
    <script src="reg_sync.js?v=1"></script>

    <style>
        html, body { height: 100%; margin: 0; overflow: hidden; }
        .grid-container { display: grid; grid-template-columns: minmax(140px, auto) repeat(11, minmax(150px, 1fr)); }
        .sticky-col { position: sticky; left: 0; z-index: 30; border-right: 2px solid #e5e7eb; background-color: inherit; }
        .sticky-header { position: sticky; top: 0; z-index: 40; background-color: #f8fafc; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        /* Modal สูงเกินจอให้เลื่อนภายในได้ ปุ่มด้านล่างจะไม่หลุดจอ */
        .modal-inner { max-height: calc(100vh - 2rem); overflow-y: auto; }
        .sticky-corner { z-index: 50 !important; background-color: #f1f5f9 !important; }
        .schedule-row:nth-child(even) { background-color: #f9fafb; }
        .schedule-row:nth-child(even) .sticky-col { background-color: #f9fafb; }
        .schedule-row:nth-child(odd) { background-color: #ffffff; }
        .schedule-row:nth-child(odd) .sticky-col { background-color: #ffffff; }
        .schedule-row:hover, .schedule-row:hover .sticky-col { background-color: #f0f7ff !important; }
        [draggable="true"] { cursor: grab; }
        .schedule-card { z-index: 20; position: absolute; left: 2px; right: 2px; width: auto; transition: all 0.2s ease; user-select: none; }
        .custom-scrollbar::-webkit-scrollbar { width: 12px; height: 12px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 6px; border: 3px solid #f1f5f9; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #64748b; }
        .report-table th { background: #f8fafc; color: #64748b; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
        .line-clamp-2 { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .capacity-indicator { position: absolute; bottom: 2px; right: 2px; font-size: 9px; font-weight: bold; color: #64748b; background: rgba(255,255,255,0.9); padding: 1px 4px; border-radius: 4px; pointer-events: none; border: 1px solid #e2e8f0; z-index: 10; }
        .capacity-full { color: #dc2626; background: #fee2e2; border-color: #fecaca; }
        .capacity-warning { color: #d97706; background: #fef3c7; border-color: #fde68a; }
        .search-dropdown-item { padding: 8px 12px; cursor: pointer; border-bottom: 1px solid #f1f5f9; }
        .search-dropdown-item:last-child { border-bottom: none; }
        .search-dropdown-item:hover { background-color: #f0f9ff; color: #0284c7; font-weight: bold; }
    </style>
</head>
<body class="bg-slate-50 font-sans flex flex-col h-full"> 
    
    <div class="flex-none w-full bg-white p-2 border-b border-slate-200 z-50">
        <div class="flex flex-wrap gap-2 max-w-[1600px] mx-auto">
            <button onclick="switchTab('schedule')" id="btn-schedule" class="tab-btn px-5 py-2.5 rounded-xl bg-blue-600 text-white shadow-lg transition-all font-bold text-sm">ตารางสอบ</button>
            <button onclick="switchTab('report')" id="btn-report" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm">แสดงตารางสอบ</button>
            <button onclick="switchTab('exams')" id="btn-exams" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm">ข้อมูลการสอบ</button>
            <button onclick="switchTab('teachers')" id="btn-teachers" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm">ข้อมูลอาจารย์</button>
            <button onclick="switchTab('departments')" id="btn-departments" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm">จัดการสาขา</button>
            <button onclick="switchTab('reg')" id="btn-reg" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm">ดึงข้อมูล REG</button>
            <button onclick="switchTab('printcenter')" id="btn-printcenter" class="tab-btn px-5 py-2.5 rounded-xl hover:bg-slate-100 transition-all text-slate-600 font-medium text-sm border border-dashed border-slate-300">การปริ้นข้อมูล</button>
            <a href="logout.php" class="ml-auto px-5 py-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 transition-all font-bold text-sm flex items-center gap-1.5 border border-red-100"><i data-lucide="log-out" class="w-4 h-4"></i> ออกจากระบบ</a>
        </div>
    </div>

    <div class="flex-1 min-h-0 w-full relative overflow-hidden">
        
        <div id="tab-schedule" class="tab-content flex flex-col lg:flex-row h-full">
            <div id="sidebar-container" ondragover="allowDrop(event)" ondrop="dropToSidebar(event)" class="drop-zone-sidebar flex-none w-full lg:w-1/5 min-w-[280px] bg-white border-r border-slate-200 p-4 h-full overflow-y-auto custom-scrollbar z-20">
                <h3 class="font-bold text-lg mb-3 flex items-center text-blue-800 border-b border-slate-100 pb-3"><i data-lucide="layout-list" class="w-5 h-5 mr-2"></i> รายการวิชาสอบ</h3>
                <div class="mb-3">
                    <label class="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">ค้นหาวิชา</label>
                    <div class="relative">
                        <input type="text" id="search-sidebar" autocomplete="off" oninput="renderDraggableExams()" placeholder="รหัสวิชา หรือ ชื่อวิชา..." class="w-full text-xs border-2 border-slate-100 rounded-xl p-2.5 pl-8 outline-none focus:border-blue-500 transition-all font-bold text-slate-600">
                        <i data-lucide="search" class="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400"></i>
                    </div>
                </div>
                <div class="mb-5">
                    <label class="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1.5">กรองตามสาขาวิชา</label>
                    <select id="filter-sidebar" onchange="renderDraggableExams()" class="filter-dynamic-dept w-full text-xs border-2 border-slate-100 rounded-xl p-2.5 outline-none focus:border-blue-500 transition-all"><option value="">ทั้งหมด</option></select>
                </div>
                <div id="draggable-exams-container" class="space-y-4 pb-20"></div>
            </div>

            <div class="flex-1 flex flex-col h-full bg-slate-50 min-w-0">
                <div class="flex-none p-4 border-b border-slate-200 bg-white shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4 z-10">
                    <div class="flex flex-wrap items-center gap-4">
                        <div>
                            <h2 class="font-bold text-xl text-slate-900 flex items-center"><i data-lucide="calendar" class="mr-2 text-blue-600"></i> ผังการจัดสอบ</h2>
                            <select id="filter-grid" onchange="renderSchedule()" class="filter-dynamic-dept text-[10px] font-bold text-blue-700 outline-none mt-1"><option value="">ทุกสาขาวิชา</option></select>
                        </div>
                        <div class="bg-blue-50 px-4 py-2 rounded-2xl border border-blue-100 flex items-center gap-3">
                            <label class="text-[10px] font-black text-blue-400 uppercase tracking-tighter">วันที่จัดสอบ:</label>
                            <input type="date" id="schedule-date" onchange="renderSchedule()" class="bg-transparent border-none font-bold text-blue-700 outline-none cursor-pointer">
                            <div class="h-6 w-px bg-blue-200 mx-1"></div>
                            <button onclick="clearScheduleByDate()" class="bg-red-50 text-red-600 px-3 py-1.5 rounded-lg font-bold flex items-center hover:bg-red-100 transition-all text-xs border border-red-200">
                                <i data-lucide="trash-2" class="w-3.5 h-3.5 mr-1"></i> ล้างตารางวันนี้
                            </button>
                        </div>
                        <div class="bg-amber-50 px-3 py-2 rounded-2xl border border-amber-200 flex items-center gap-2">
                            <i data-lucide="calendar-check" class="w-4 h-4 text-amber-600"></i>
                            <label class="text-[10px] font-black text-amber-600 tracking-tighter whitespace-nowrap">วันที่จัดแล้ว:</label>
                            <select id="scheduled-dates-select" onchange="jumpToScheduledDate(this.value)" class="bg-transparent border-none font-bold text-amber-700 text-xs outline-none cursor-pointer max-w-[220px]">
                                <option value="">-- ยังไม่มีวันที่จัด --</option>
                            </select>
                        </div>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="printSchedule()" class="bg-purple-600 text-white px-4 py-2 rounded-xl font-bold flex items-center hover:bg-purple-700 shadow-md transition-all text-xs">
                            <i data-lucide="printer" class="w-4 h-4 mr-1.5"></i> พิมพ์ผังสอบ
                        </button>
                        <input type="file" id="room-import-file" class="hidden" accept=".csv, .xls, .xlsx" onchange="handleRoomImport(event)">
                        <button onclick="document.getElementById('room-import-file').click()" class="bg-blue-600 text-white px-4 py-2 rounded-xl font-bold flex items-center hover:bg-blue-700 shadow-md transition-all text-xs">
                            <i data-lucide="file-up" class="w-4 h-4 mr-1.5"></i> นำเข้าห้อง
                        </button>
                        <button onclick="openRoomModal()" class="bg-green-600 text-white px-4 py-2 rounded-xl font-bold flex items-center hover:bg-green-700 shadow-md transition-all text-xs">
                            <i data-lucide="plus" class="w-4 h-4 mr-1.5"></i> เพิ่มห้อง
                        </button>
                    </div>
                </div>
                <div class="flex-1 overflow-auto relative custom-scrollbar">
                    <div class="inline-block min-w-full pb-10">
                        <div class="grid-container border-b border-slate-200 sticky-header" id="schedule-header-times">
                            <div class="p-4 sticky-col sticky-corner border-r border-slate-200 font-bold text-slate-600 text-xs text-center uppercase flex items-center justify-center bg-slate-100">ห้อง / เวลา</div>
                            <!-- เวลาจะถูกสร้างอัตโนมัติด้วย Javascript -->
                        </div>
                        <div id="schedule-grid"></div>
                    </div>
                </div>
            </div>
        </div>

        <div id="tab-report" class="tab-content hidden h-full overflow-y-auto custom-scrollbar p-6">
            <div class="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 max-w-[1400px] mx-auto">
                <div class="flex flex-col md:flex-row justify-between items-center mb-10 gap-4">
                    <div class="w-full md:w-48 hidden md:block"></div>
                    <div class="text-center">
                        <h1 class="text-3xl font-black text-slate-900 mb-2">แสดงตารางสอบ</h1>
                        <div class="flex items-center justify-center gap-3">
                            <span class="text-slate-400 font-bold uppercase tracking-widest text-xs">ภาควิชา:</span>
                            <select id="report-filter-dept" onchange="renderFullReport()" class="filter-dynamic-dept text-blue-600 font-black border-b-2 border-blue-100 outline-none px-2"><option value="">ทุกภาควิชา</option></select>
                        </div>
                    </div>
                    <div class="w-full md:w-48 flex justify-end">
                        <button onclick="printReport()" class="bg-purple-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center shadow-xl shadow-purple-100 hover:bg-purple-700 transition-all text-sm whitespace-nowrap">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์รายงาน
                        </button>
                    </div>
                </div>
                <div class="overflow-x-auto border border-slate-100 rounded-2xl">
                    <table class="w-full text-left report-table border-collapse">
                        <thead>
                            <tr>
                                <th class="p-5 border-b border-r">วันที่</th>
                                <th class="p-5 border-b border-r text-center">เวลา</th>
                                <th class="p-5 border-b border-r">รหัสวิชา</th>
                                <th class="p-5 border-b border-r">ชื่อวิชา</th>
                                <th class="p-5 border-b border-r text-center">ตอน</th>
                                <th class="p-5 border-b border-r text-center">จำนวน นศ.</th>
                                <th class="p-5 border-b text-center">ห้องสอบ</th>
                            </tr>
                        </thead>
                        <tbody id="report-body" class="text-sm font-medium text-slate-700"></tbody>
                    </table>
                </div>
            </div>
        </div>

        <div id="tab-exams" class="tab-content hidden h-full flex flex-col bg-white">
            <div class="p-6 border-b border-slate-100 flex flex-col md:flex-row justify-between items-center bg-blue-50/20 shrink-0 gap-4">
                <div class="flex items-center gap-4 w-full md:w-auto">
                    <h2 class="font-bold text-2xl text-blue-800 whitespace-nowrap">จัดการข้อมูลวิชาสอบ</h2>
                    <div class="relative w-full md:w-64">
                         <input type="text" id="search-exams-tab" autocomplete="off" oninput="renderExams()" placeholder="ค้นหารหัส หรือ ชื่อวิชา..." class="w-full border-2 border-slate-100 rounded-xl px-4 py-2 pl-10 outline-none focus:border-blue-500 text-sm font-bold text-slate-600 bg-white/80 focus:bg-white shadow-sm transition-all">
                         <i data-lucide="search" class="w-4 h-4 absolute left-3 top-3 text-slate-400"></i>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2 items-center">
                    <div class="flex items-center gap-2 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-sm">
                        <label class="text-[10px] font-black text-slate-400 uppercase">เทอมปัจจุบัน</label>
                        <select id="global-semester" class="text-sm font-bold text-blue-700 outline-none bg-transparent">
                            <option value="1">1</option>
                            <option value="2">2</option>
                            <option value="3">3</option>
                        </select>
                        <span class="text-slate-300">/</span>
                        <input type="number" id="global-year" min="2500" max="2600" class="w-20 text-sm font-bold text-blue-700 outline-none bg-transparent">
                    </div>
                    <input type="file" id="exam-import-file" class="hidden" accept=".csv, .xls, .xlsx" onchange="handleExamImport(event)">
                    <button onclick="openCloneExamModal()" class="bg-amber-500 text-white px-5 py-3 rounded-2xl font-bold flex items-center shadow-xl shadow-amber-100 hover:bg-amber-600 transition-all text-sm whitespace-nowrap">
                        <i data-lucide="copy" class="w-4 h-4 mr-2"></i> คัดลอกจากเทอมก่อน
                    </button>
                    <button onclick="document.getElementById('exam-import-file').click()" class="bg-indigo-600 text-white px-5 py-3 rounded-2xl font-bold flex items-center shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all text-sm whitespace-nowrap">
                        <i data-lucide="file-up" class="w-4 h-4 mr-2"></i> นำเข้าข้อมูล
                    </button>
                    <button onclick="openExamModal()" class="bg-blue-600 text-white px-5 py-3 rounded-2xl font-bold flex items-center shadow-xl shadow-blue-100 hover:bg-blue-700 transition-all text-sm whitespace-nowrap">
                        <i data-lucide="plus" class="w-4 h-4 mr-2"></i> เพิ่มข้อมูล
                    </button>
                </div>
            </div>
            <div class="overflow-auto flex-1 custom-scrollbar p-6">
                <div class="max-w-[1400px] mx-auto bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <table class="w-full text-left table-auto">
                        <thead class="bg-slate-50 text-slate-400 text-[10px] uppercase tracking-widest font-black sticky top-0 z-10 shadow-sm">
                            <tr>
                                <th class="p-5 bg-slate-50">ห้องสอบ</th>
                                <th class="p-5 bg-slate-50">รหัสวิชา</th>
                                <th class="p-5 bg-slate-50">ชื่อวิชา</th>
                                <th class="p-5 text-center bg-slate-50">ตอน</th>
                                <th class="p-5 bg-slate-50">สาขาวิชา</th>
                                <th class="p-5 bg-slate-50">ผู้คุมสอบ</th>
                                <th class="p-5 bg-slate-50 text-center">จำนวนนักศึกษา</th>
                                <th class="p-5 text-center bg-slate-50">จัดการ</th>
                            </tr>
                        </thead>
                        <tbody id="exams-list" class="divide-y divide-slate-50"></tbody>
                    </table>
                </div>
            </div>
        </div>

        <div id="tab-teachers" class="tab-content hidden h-full flex flex-col bg-white">
            <div class="p-6 border-b border-slate-100 flex justify-between items-center bg-indigo-50/20 shrink-0">
                <h2 class="font-bold text-2xl text-indigo-800">ข้อมูลอาจารย์</h2>
                <button onclick="openTeacherModal()" class="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center shadow-xl shadow-indigo-100 hover:bg-indigo-700 transition-all">
                    <i data-lucide="plus" class="w-5 h-5 mr-2"></i> เพิ่มข้อมูลอาจารย์
                </button>
            </div>
            <div class="overflow-auto flex-1 custom-scrollbar p-6">
                <div class="max-w-[1200px] mx-auto bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <table class="w-full text-left table-auto">
                        <thead class="bg-indigo-50 text-indigo-700 text-[10px] uppercase tracking-widest font-black sticky top-0 z-10">
                            <tr><th class="p-5 bg-indigo-50">คำนำหน้า</th><th class="p-5 bg-indigo-50">ชื่อ-นามสกุล</th><th class="p-5 bg-indigo-50">สาขา</th><th class="p-5 text-center bg-indigo-50">ชั่วโมงรวม</th><th class="p-5 text-center bg-indigo-50">จัดการ</th></tr>
                        </thead>
                        <tbody id="teachers-list" class="divide-y divide-slate-50"></tbody>
                    </table>
                </div>
            </div>
        </div>

        <div id="tab-departments" class="tab-content hidden h-full flex flex-col bg-white">
            <div class="p-6 border-b border-slate-100 flex justify-between items-center bg-teal-50/20 shrink-0">
                <h2 class="font-bold text-2xl text-teal-800">จัดการสาขาวิชา</h2>
                <button onclick="openDepartmentModal()" class="bg-teal-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center shadow-xl shadow-teal-100 hover:bg-teal-700 transition-all">
                    <i data-lucide="plus" class="w-5 h-5 mr-2"></i> เพิ่มสาขาวิชา
                </button>
            </div>
            <div class="overflow-auto flex-1 custom-scrollbar p-6">
                <div class="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <table class="w-full text-left table-auto">
                        <thead class="bg-teal-50 text-teal-700 text-[10px] uppercase tracking-widest font-black sticky top-0 z-10">
                            <tr><th class="p-5 text-center w-24 bg-teal-50">ลำดับ</th><th class="p-5 bg-teal-50">ชื่อสาขาวิชา</th><th class="p-5 text-center bg-teal-50">จัดการ</th></tr>
                        </thead>
                        <tbody id="departments-list" class="divide-y divide-slate-50"></tbody>
                    </table>
                </div>
            </div>
        </div>

        <div id="tab-reg" class="tab-content hidden h-full flex flex-col bg-white">
            <div class="p-6 border-b border-slate-100 flex flex-wrap gap-3 justify-between items-center bg-indigo-50/30 shrink-0">
                <div>
                    <h2 class="font-bold text-2xl text-indigo-800 flex items-center"><i data-lucide="cloud-download" class="mr-2"></i> ดึงข้อมูลรายวิชาจากระบบทะเบียน (REG)</h2>
                    <div class="mt-2 flex items-center gap-2 text-xs text-slate-500">สถานะ: <span id="reg-status" class="px-3 py-1 rounded-full text-xs font-bold bg-slate-100">กำลังตรวจสอบ...</span>
                        <span>· นำเข้าสู่เทอมที่เลือกในหน้า "ข้อมูลการสอบ"</span></div>
                </div>
                <div class="flex gap-2">
                    <button onclick="regTestConnection()" class="bg-white border border-indigo-200 text-indigo-700 px-4 py-2 rounded-xl font-bold text-xs flex items-center hover:bg-indigo-50"><i data-lucide="plug" class="w-4 h-4 mr-1.5"></i> ทดสอบการเชื่อมต่อ</button>
                    <button onclick="regFetchCourses()" class="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center hover:bg-indigo-700 shadow-md"><i data-lucide="refresh-cw" class="w-4 h-4 mr-1.5"></i> ดึงรายวิชา</button>
                </div>
            </div>
            <div class="px-6 py-3 flex flex-wrap justify-between items-center gap-2 border-b border-slate-100">
                <div class="flex gap-2 text-xs">
                    <button onclick="regToggleAll(true)" class="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold">เลือกทั้งหมด</button>
                    <button onclick="regToggleAll(false)" class="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold">ไม่เลือก</button>
                    <span id="reg-summary" class="self-center text-slate-500"></span>
                </div>
                <button id="reg-import-btn" onclick="regImportSelected()" disabled class="bg-green-600 text-white px-4 py-2 rounded-xl font-bold text-xs flex items-center hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed"><i data-lucide="download" class="w-4 h-4 mr-1.5"></i> นำเข้ารายการที่เลือก</button>
            </div>
            <div class="overflow-auto flex-1 custom-scrollbar p-6">
                <table class="w-full text-left text-sm border border-slate-200">
                    <thead class="bg-indigo-50 text-indigo-700 text-[10px] uppercase font-black sticky top-0">
                        <tr><th class="p-3 w-12"></th><th class="p-3">รหัสวิชา</th><th class="p-3">ชื่อวิชา</th><th class="p-3 text-center">ตอน</th><th class="p-3 text-center">หน่วยกิต</th><th class="p-3">สาขา</th><th class="p-3 text-center">จำนวน นศ.</th></tr>
                    </thead>
                    <tbody id="reg-preview" class="divide-y divide-slate-100"><tr><td colspan="7" class="p-6 text-center text-slate-400">กด "ดึงรายวิชา" เพื่อดึงข้อมูลจาก REG</td></tr></tbody>
                </table>
            </div>
        </div>

        <div id="tab-printcenter" class="tab-content hidden h-full overflow-y-auto custom-scrollbar p-6 bg-slate-50">
            <div class="max-w-[1200px] mx-auto">
                <div class="mb-10 text-center">
                    <h1 class="text-3xl font-black text-slate-900 mb-2">ศูนย์การพิมพ์ข้อมูล (Print Center)</h1>
                    <p class="text-slate-500">เลือกรายการเอกสารที่คุณต้องการสร้างและพิมพ์จากระบบ</p>
                </div>
                
                <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="users" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">1. พิมพ์รายชื่อคุมสอบ</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">สร้างเอกสารรายชื่ออาจารย์และบุคลากรที่ต้องปฏิบัติหน้าที่คุมสอบ</p>
                        <button onclick="openPrintDateModal('proctorList')" class="w-full bg-blue-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-100 hover:bg-blue-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>

                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-green-50 text-green-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="receipt" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">2. ใบเสร็จรับเงินและลงเวลา</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">เอกสารสำหรับลงเวลาปฏิบัติงานและใบเสร็จรับเงินค่าตอบแทน</p>
                        <button onclick="openPrintDateModal('receiptTime')" class="w-full bg-green-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-green-100 hover:bg-green-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>

                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="package" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">3. ตารางรับส่งข้อสอบ</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">เอกสารสำหรับเช็คการรับ-ส่ง ซองข้อสอบและกระดาษคำตอบ</p>
                        <button onclick="openPrintDateModal('examDelivery')" class="w-full bg-purple-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-purple-100 hover:bg-purple-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>

                    <!-- ฟอร์ม 4: รายงานผลการคุมสอบ -->
                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-orange-50 text-orange-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="clipboard-check" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">4. รายงานผลการคุมสอบ</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">แบบฟอร์มสรุปรายงานการปฏิบัติหน้าที่และการเกิดทุจริต (ถ้ามี)</p>
                        <button onclick="openPrintDateModal('supervisionReport')" class="w-full bg-orange-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-orange-100 hover:bg-orange-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>

                    <!-- ฟอร์ม 5: หน้าซองข้อสอบ -->
                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-teal-50 text-teal-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="book-open" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">5. หน้าซองข้อสอบ</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">รายงานสรุปข้อมูลวิชาสอบ จำนวนนักศึกษา และห้องสอบที่จัดไว้</p>
                        <button onclick="openPrintDateModal('proctorReport')" class="w-full bg-teal-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-teal-100 hover:bg-teal-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>

                    <!-- ฟอร์ม 6: รายละเอียดการปฏิบัติหน้าที่คุมสอบ -->
                    <div class="bg-white p-8 rounded-3xl shadow-sm border border-slate-200 flex flex-col items-center text-center hover:shadow-md transition-all">
                        <div class="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mb-4">
                            <i data-lucide="clipboard-list" class="w-8 h-8"></i>
                        </div>
                        <h3 class="text-xl font-bold text-slate-800 mb-2">6. รายละเอียดการปฏิบัติหน้าที่คุมสอบ</h3>
                        <p class="text-sm text-slate-500 mb-6 flex-1">เอกสารลงรายละเอียดการปฏิบัติงานคุมสอบของกรรมการแต่ละท่าน</p>
                        <button onclick="openPrintDateModal('proctorDuty')" class="w-full bg-rose-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-rose-100 hover:bg-rose-700 flex justify-center items-center">
                            <i data-lucide="printer" class="w-4 h-4 mr-2"></i> พิมพ์เอกสาร
                        </button>
                    </div>
                </div>
            </div>
        </div>

    </div>

    <!-- Modals -->
    <div id="modal-container" class="fixed inset-0 bg-black/60 hidden items-center justify-center z-[100] p-4 backdrop-blur-sm">
        
        <!-- Modal: จัดการห้องสอบ -->
        <div id="modal-room" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 id="room-modal-title" class="text-2xl font-bold text-green-700 mb-6">เพิ่มห้องสอบ</h3>
            <input type="hidden" id="room-id">
            <div class="space-y-4 mb-8">
                <div><label class="text-[10px] font-bold text-slate-400 ml-1">ชื่อห้องสอบ</label><input id="room-name" placeholder="เช่น 44-701" class="w-full border-2 p-4 rounded-2xl outline-none focus:border-green-500"></div>
                <div><label class="text-[10px] font-bold text-slate-400 ml-1">ความจุ (คน)</label><input id="room-capacity" type="number" placeholder="เช่น 40" class="w-full border-2 p-4 rounded-2xl outline-none focus:border-green-500"></div>
            </div>
            <div class="flex gap-3"><button onclick="closeModal()" class="flex-1 bg-slate-100 py-4 rounded-2xl font-bold">ยกเลิก</button><button onclick="submitRoom()" class="flex-1 bg-green-600 text-white py-4 rounded-2xl font-bold">บันทึก</button></div>
        </div>
        
        <!-- Modal: ข้อมูลวิชาสอบ -->
        <div id="modal-exam" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-2xl overflow-y-auto max-h-[90vh]">
            <h3 id="exam-modal-title" class="text-2xl font-bold text-blue-700 mb-6">ข้อมูลวิชาสอบ</h3>
            <input type="hidden" id="exam-id">
            <div class="grid grid-cols-2 gap-5">
                <div><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">รหัสวิชา</label><input id="ex-code" list="historical-codes" oninput="autoFillExamData()" placeholder="เช่น SWE-101" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"><datalist id="historical-codes"></datalist></div>
                <div><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">ชื่อวิชา</label><input id="ex-name" placeholder="ชื่อวิชา" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"></div>
                <div><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">ตอน</label><input id="ex-sec" placeholder="01" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"></div>
                <div><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">หน่วยกิต</label><input id="ex-cred" type="number" placeholder="3" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"></div>
                <div class="col-span-2"><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">จำนวนนักศึกษา (คน)</label><input id="ex-std" type="number" placeholder="ระบุจำนวนนักศึกษา" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"></div>
                <div class="col-span-2"><label class="text-[10px] font-bold text-slate-400 uppercase ml-1">สาขาวิชา</label><select id="ex-dept" class="dept-dynamic-select w-full border-2 p-3.5 rounded-2xl outline-none focus:border-blue-500"></select></div>
                
                <div class="col-span-2 border-t pt-4">
                    <label class="text-[10px] font-bold text-blue-500 uppercase ml-1">ผู้คุมสอบ (ค่าเริ่มต้น)</label>
                    <p class="text-[10px] text-slate-400 ml-1 mb-2">เมื่อลากวิชานี้ลงตาราง ระบบจะพยายามดึงรายชื่อนี้ไปใส่ให้อัตโนมัติ (หากไม่ชนกับตารางอื่น)</p>
                    <div class="space-y-3">
                        <div class="relative teacher-search-wrapper">
                            <input type="text" id="search-t1" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 1..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-blue-500 text-sm" 
                                   oninput="filterTeachers(this, 'list-t1')" 
                                   onfocus="initTeacherSearchList('list-t1', 'ex-t1', 'search-t1', true, 'exam', document.getElementById('exam-id').value); showList('list-t1')" 
                                   onblur="hideList('list-t1')">
                            <input type="hidden" id="ex-t1">
                            <div id="list-t1" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                        </div>
                        <div class="relative teacher-search-wrapper">
                            <input type="text" id="search-t2" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 2..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-blue-500 text-sm" 
                                   oninput="filterTeachers(this, 'list-t2')" 
                                   onfocus="initTeacherSearchList('list-t2', 'ex-t2', 'search-t2', true, 'exam', document.getElementById('exam-id').value); showList('list-t2')" 
                                   onblur="hideList('list-t2')">
                            <input type="hidden" id="ex-t2">
                            <div id="list-t2" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                        </div>
                        <div class="relative teacher-search-wrapper">
                            <input type="text" id="search-t3" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 3..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-blue-500 text-sm" 
                                   oninput="filterTeachers(this, 'list-t3')" 
                                   onfocus="initTeacherSearchList('list-t3', 'ex-t3', 'search-t3', true, 'exam', document.getElementById('exam-id').value); showList('list-t3')" 
                                   onblur="hideList('list-t3')">
                            <input type="hidden" id="ex-t3">
                            <div id="list-t3" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="flex gap-3 mt-8"><button onclick="closeModal()" class="flex-1 bg-slate-100 py-4 rounded-2xl font-bold">ยกเลิก</button><button onclick="submitExam()" class="flex-1 bg-blue-600 text-white py-4 rounded-2xl font-bold">บันทึกข้อมูล</button></div>
        </div>

        <!-- Modal: แก้ไขผู้คุมสอบเฉพาะห้อง -->
        <div id="modal-schedule-proctor" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 class="text-2xl font-bold text-indigo-700 mb-2">จัดผู้คุมสอบ (แยกตามห้อง)</h3>
            <p id="sp-info" class="text-xs font-bold text-slate-500 mb-6 pb-4 border-b border-slate-100"></p>
            <input type="hidden" id="sp-id">
            
            <div class="space-y-3">
                <div class="relative teacher-search-wrapper">
                    <input type="text" id="search-sp-t1" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 1..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-indigo-500 text-sm" 
                           oninput="filterTeachers(this, 'list-sp-t1')" 
                           onfocus="initTeacherSearchList('list-sp-t1', 'sp-t1', 'search-sp-t1', true, 'schedule', document.getElementById('sp-id').value); showList('list-sp-t1')" 
                           onblur="hideList('list-sp-t1')">
                    <input type="hidden" id="sp-t1">
                    <div id="list-sp-t1" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                </div>
                <div class="relative teacher-search-wrapper">
                    <input type="text" id="search-sp-t2" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 2..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-indigo-500 text-sm" 
                           oninput="filterTeachers(this, 'list-sp-t2')" 
                           onfocus="initTeacherSearchList('list-sp-t2', 'sp-t2', 'search-sp-t2', true, 'schedule', document.getElementById('sp-id').value); showList('list-sp-t2')" 
                           onblur="hideList('list-sp-t2')">
                    <input type="hidden" id="sp-t2">
                    <div id="list-sp-t2" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                </div>
                <div class="relative teacher-search-wrapper">
                    <input type="text" id="search-sp-t3" autocomplete="off" placeholder="ค้นหาผู้คุมสอบ 3..." class="w-full border-2 p-3 rounded-2xl outline-none focus:border-indigo-500 text-sm" 
                           oninput="filterTeachers(this, 'list-sp-t3')" 
                           onfocus="initTeacherSearchList('list-sp-t3', 'sp-t3', 'search-sp-t3', true, 'schedule', document.getElementById('sp-id').value); showList('list-sp-t3')" 
                           onblur="hideList('list-sp-t3')">
                    <input type="hidden" id="sp-t3">
                    <div id="list-sp-t3" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                </div>
            </div>
            <div class="flex gap-3 mt-8">
                <button onclick="closeModal()" class="flex-1 bg-slate-100 py-3 rounded-2xl font-bold">ยกเลิก</button>
                <button onclick="submitScheduleProctors()" class="flex-1 bg-indigo-600 text-white py-3 rounded-2xl font-bold">บันทึกผู้คุมสอบ</button>
            </div>
        </div>

        <!-- Modal: ข้อมูลอาจารย์ -->
        <div id="modal-teacher" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 id="teacher-modal-title" class="text-2xl font-bold text-indigo-700 mb-6">ข้อมูลอาจารย์</h3>
            <input type="hidden" id="t-id">
            <div class="space-y-4">
                <div><label class="text-[10px] font-bold text-slate-400 ml-1">คำนำหน้า</label><input id="t-pre" placeholder="เช่น ดร. / ผศ." class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-indigo-500"></div>
                <div><label class="text-[10px] font-bold text-slate-400 ml-1">ชื่อ-นามสกุล</label><input id="t-name" placeholder="ชื่อ-นามสกุล" class="w-full border-2 p-3.5 rounded-2xl outline-none focus:border-indigo-500"></div>
                <div><label class="text-[10px] font-bold text-slate-400 ml-1">สาขาวิชา</label><select id="t-dept" class="dept-dynamic-select w-full border-2 p-3.5 rounded-2xl outline-none focus:border-indigo-500"></select></div>
            </div>
            <div class="flex gap-3 mt-8"><button onclick="closeModal()" class="flex-1 bg-slate-100 py-4 rounded-2xl font-bold">ยกเลิก</button><button onclick="submitTeacher()" class="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-bold">บันทึกข้อมูล</button></div>
        </div>
        <!-- Modal: จัดการสาขาวิชา -->
        <div id="modal-department" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 id="dept-modal-title" class="text-2xl font-bold text-teal-700 mb-6">จัดการสาขาวิชา</h3>
            <input type="hidden" id="dept-id">
            <div class="mb-8"><label class="text-[10px] font-bold text-slate-400 ml-1">ชื่อสาขาวิชา</label><input id="dept-name" placeholder="ระบุชื่อสาขาวิชา" class="w-full border-2 p-4 rounded-2xl outline-none focus:border-teal-500"></div>
            <div class="flex gap-3"><button onclick="closeModal()" class="flex-1 bg-slate-100 py-4 rounded-2xl font-bold">ยกเลิก</button><button onclick="submitDepartment()" class="flex-1 bg-teal-600 text-white py-4 rounded-2xl font-bold">บันทึกข้อมูล</button></div>
        </div>

        <!-- Modal: คัดลอกวิชาจากเทอมก่อนหน้า -->
        <div id="modal-clone-exam" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 class="text-2xl font-bold text-amber-600 mb-2">คัดลอกวิชาจากเทอมก่อน</h3>
            <p class="text-xs text-slate-500 mb-6 pb-4 border-b border-slate-100">เลือกเทอมต้นทางเพื่อคัดลอกรายวิชาทั้งหมดมายังเทอมปัจจุบัน (<b><span id="clone-target-sem"></span>/<span id="clone-target-year"></span></b>) โดยจำนวนนักศึกษาและผู้คุมสอบจะถูกตั้งค่าว่าง</p>
            <div class="flex gap-4 mb-8">
                <div class="flex-1">
                    <label class="text-[10px] font-bold text-slate-400 uppercase ml-1">ภาคเรียนต้นทาง</label>
                    <select id="clone-source-sem" class="w-full border-2 p-3 rounded-2xl outline-none focus:border-amber-500">
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                    </select>
                </div>
                <div class="flex-1">
                    <label class="text-[10px] font-bold text-slate-400 uppercase ml-1">ปีการศึกษาต้นทาง</label>
                    <input type="number" id="clone-source-year" min="2500" max="2600" class="w-full border-2 p-3 rounded-2xl outline-none focus:border-amber-500">
                </div>
            </div>
            <div class="flex gap-3">
                <button onclick="closeModal()" class="flex-1 bg-slate-100 py-4 rounded-2xl font-bold">ยกเลิก</button>
                <button onclick="submitCloneExams()" class="flex-1 bg-amber-500 text-white py-4 rounded-2xl font-bold hover:bg-amber-600">คัดลอกวิชา</button>
            </div>
        </div>

        <!-- หน้าต่าง Modal สำหรับเลือกวันที่ก่อนพิมพ์ -->
        <div id="modal-print-date-select" class="modal-inner hidden bg-white p-8 rounded-3xl w-full max-w-md shadow-2xl">
            <h3 class="text-2xl font-bold text-blue-700 mb-4">เลือกวันที่ต้องการพิมพ์</h3>
            <p class="text-sm text-slate-500 mb-4">กรุณาระบุข้อมูลการพิมพ์เอกสาร</p>

            <!-- ค้นหาอาจารย์ (สำหรับรายงานการปฏิบัติหน้าที่) -->
            <div id="teacher-selection" class="mb-4 hidden border-b border-slate-100 pb-4">
                <label class="block text-sm font-bold text-slate-700 mb-2">เลือกอาจารย์ผู้คุมสอบ:</label>
                <div class="relative">
                    <input type="text" id="search-print-teacher" autocomplete="off" placeholder="พิมพ์ค้นหาชื่ออาจารย์..." class="w-full border-2 border-slate-200 p-2.5 rounded-xl outline-none focus:border-blue-500 text-sm font-bold text-slate-600" 
                           oninput="filterPrintTeachers(this)" 
                           onfocus="initPrintTeacherList(); showList('list-print-teacher')" 
                           onblur="hideList('list-print-teacher')">
                    <input type="hidden" id="print-teacher-hidden">
                    <div id="list-print-teacher" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                </div>
            </div>
            
            <!-- ค้นหาวิชา (สำหรับหน้าซองข้อสอบ) -->
            <div id="subject-selection" class="mb-4 hidden border-b border-slate-100 pb-4">
                <label class="block text-sm font-bold text-slate-700 mb-2">เลือกวิชาที่ต้องการพิมพ์:</label>
                <div class="relative">
                    <input type="text" id="search-print-subject" autocomplete="off" placeholder="พิมพ์ค้นหารหัส หรือ ชื่อวิชา..." class="w-full border-2 border-slate-200 p-2.5 rounded-xl outline-none focus:border-blue-500 text-sm font-bold text-slate-600" 
                           oninput="filterPrintSubjects(this)" 
                           onfocus="initPrintSubjectList(); showList('list-print-subject')" 
                           onblur="hideList('list-print-subject')">
                    <input type="hidden" id="print-subject-hidden">
                    <div id="list-print-subject" class="absolute left-0 right-0 top-full bg-white border-2 border-slate-100 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 hidden mt-1"></div>
                </div>
            </div>

            <!-- เลือกประเภทการสอบ, ภาคเรียน, และปีการศึกษา -->
            <div id="exam-type-selection" class="mb-4 hidden space-y-4">
                <div id="exam-type-radios">
                    <label class="block text-sm font-bold text-slate-700 mb-2">ประเภทการสอบ:</label>
                    <div class="flex gap-4">
                        <label class="flex items-center cursor-pointer">
                            <input type="radio" name="examType" value="กลางภาค" class="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500" checked onchange="toggleDeadlineInput()">
                            <span class="ml-2 text-sm text-slate-700">กลางภาค</span>
                        </label>
                        <label class="flex items-center cursor-pointer">
                            <input type="radio" name="examType" value="ปลายภาค" class="w-4 h-4 text-blue-600 border-slate-300 focus:ring-blue-500" onchange="toggleDeadlineInput()">
                            <span class="ml-2 text-sm text-slate-700">ปลายภาค</span>
                        </label>
                    </div>
                </div>

                <div class="flex gap-4">
                    <div class="flex-1">
                        <label class="block text-sm font-bold text-slate-700 mb-1">ภาคเรียนที่:</label>
                        <input type="number" id="semester-input" value="1" min="1" max="3" class="w-full border-2 border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 text-sm">
                    </div>
                    <div class="flex-1">
                        <label class="block text-sm font-bold text-slate-700 mb-1">ปีการศึกษา:</label>
                        <input type="number" id="year-input" value="<?php echo date('Y') + 543; ?>" min="2500" max="2600" class="w-full border-2 border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 text-sm">
                    </div>
                </div>

                <div id="deadline-selection" class="hidden">
                    <label class="block text-sm font-bold text-slate-700 mb-1">วันสุดท้ายของการส่งคะแนน:</label>
                    <input type="text" id="deadline-date-input" placeholder="เช่น 20 มีนาคม 2569" class="w-full border-2 border-slate-200 rounded-xl p-2 outline-none focus:border-blue-500 text-sm">
                </div>
            </div>

            <!-- เลือกช่วงเวลาและข้อมูลผู้ลงนาม -->
            <div id="receipt-extra-options" class="mb-4 hidden border-t border-slate-100 pt-4 mt-2 space-y-4">
                <div id="time-slot-section">
                    <label class="block text-sm font-bold text-slate-700 mb-2">เลือกช่วงเวลา:</label>
                    <select id="time-slot-input" class="w-full border-2 border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 text-sm font-bold text-slate-600">
                        <option value="ALL">ทั้งหมด (เช้า, บ่าย, ค่ำ)</option>
                        <option value="MORNING">ช่วงเช้า (09:00 - 12:00)</option>
                        <option value="AFTERNOON">ช่วงบ่าย (13:00 - 16:00)</option>
                        <option value="EVENING">ช่วงค่ำ (17:00 เป็นต้นไป)</option>
                    </select>
                </div>
                <div id="signature-section">
                    <label class="block text-sm font-bold text-slate-700 mb-2">ข้อมูลผู้ลงนาม:</label>
                    <div class="space-y-2">
                        <input type="text" id="sup-name-input" placeholder="ชื่อผู้ควบคุม (เช่น นายสมชาย ใจดี)" class="w-full border-2 border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 text-sm">
                        <input type="text" id="sup-pos-input" placeholder="ตำแหน่งผู้ควบคุม (เช่น หัวหน้าสาขาวิชา)" class="w-full border-2 border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 text-sm">
                        <input type="text" id="payer-name-input" placeholder="ชื่อผู้จ่ายเงิน (เช่น นางสมศรี มีเงิน)" class="w-full border-2 border-slate-200 rounded-xl p-2.5 outline-none focus:border-blue-500 text-sm">
                    </div>
                </div>
            </div>

            <!-- พิมพ์ทั้งเทอม -->
            <label class="flex items-start gap-3 p-3 mb-2 bg-blue-50 border border-blue-100 rounded-xl cursor-pointer">
                <input type="checkbox" id="print-whole-term" onchange="toggleWholeTerm()" class="w-5 h-5 mt-0.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500">
                <span>
                    <span class="block text-sm font-bold text-blue-800">พิมพ์ทั้งเทอม (ทุกวันสอบในภาคเรียนนี้)</span>
                    <span id="print-whole-term-hint" class="block text-xs text-blue-600 mt-0.5"></span>
                </span>
            </label>

            <div id="print-date-checkboxes" class="space-y-2 mb-6 max-h-60 overflow-y-auto custom-scrollbar p-2 border border-slate-200 rounded-xl">
                <!-- Checkbox จะถูกสร้างที่นี่ -->
            </div>
            <div class="grid grid-cols-3 gap-2 mb-3">
                <button onclick="executePrintAction('print')" class="bg-blue-600 text-white py-3 rounded-2xl font-bold shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all text-sm flex items-center justify-center gap-1.5"><i data-lucide="printer" class="w-4 h-4"></i> พิมพ์</button>
                <button onclick="executePrintAction('excel')" class="bg-green-600 text-white py-3 rounded-2xl font-bold shadow-lg shadow-green-100 hover:bg-green-700 transition-all text-sm flex items-center justify-center gap-1.5"><i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Excel</button>
                <button onclick="executePrintAction('word')" class="bg-indigo-600 text-white py-3 rounded-2xl font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all text-sm flex items-center justify-center gap-1.5"><i data-lucide="file-text" class="w-4 h-4"></i> Word</button>
            </div>
            <button onclick="closeModal()" class="w-full bg-slate-100 py-3 rounded-2xl font-bold text-slate-600 hover:bg-slate-200 transition-all">ยกเลิก</button>
        </div>
    </div>

    <script>
        let appData = { rooms: [], teachers: [], exams: [], schedule: [], departments: [] };

        // ----------------------------------------
        // ระบบเทอมปัจจุบัน: กรองข้อมูลให้แสดงเฉพาะภาคเรียน/ปีการศึกษาที่เลือก
        // (ข้อมูลของทุกเทอมยังคงอยู่ในฐานข้อมูล สลับกลับไปดูเทอมเก่าได้เสมอ)
        // ----------------------------------------
        function getCurrentSemester() {
            const el = document.getElementById('global-semester');
            return el ? String(el.value) : '1';
        }
        function getCurrentYear() {
            const el = document.getElementById('global-year');
            return el ? String(el.value) : '';
        }
        function isExamInCurrentTerm(ex) {
            if (!ex) return false;
            return String(ex.semester) === getCurrentSemester()
                && String(ex.academic_year) === getCurrentYear();
        }
        function currentTermExams() {
            return (appData.exams || []).filter(isExamInCurrentTerm);
        }
        function currentTermExamIdSet() {
            return new Set(currentTermExams().map(e => String(e.id)));
        }
        // วาดเฉพาะส่วนที่ผูกกับเทอมใหม่เมื่อมีการสลับเทอม
        function onTermChange() {
            renderDraggableExams();
            renderSchedule();
            renderExams();
            renderFullReport();
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        window.addEventListener('DOMContentLoaded', () => {
            const today = new Date().toISOString().split('T')[0];
            const dateInput = document.getElementById('schedule-date');
            if (dateInput) dateInput.value = today;

            // ตั้งค่าปีการศึกษา (พ.ศ.) เริ่มต้นให้ช่องเทอมปัจจุบัน
            const thaiYear = new Date().getFullYear() + 543;
            const gy = document.getElementById('global-year');
            if (gy && !gy.value) gy.value = thaiYear;
            const csy = document.getElementById('clone-source-year');
            if (csy && !csy.value) csy.value = thaiYear - 1;

            // เมื่อเปลี่ยนภาคเรียน/ปีการศึกษา ให้กรองและแสดงข้อมูลของเทอมนั้นทันที
            const gsem = document.getElementById('global-semester');
            if (gsem) gsem.addEventListener('change', onTermChange);
            if (gy) {
                gy.addEventListener('change', onTermChange);
                gy.addEventListener('input', onTermChange);
            }
            
            // สร้างหัวตารางเวลา (09:00 - 20:00) ด้วย Javascript
            const headerContainer = document.getElementById('schedule-header-times');
            if (headerContainer) {
                for (let i = 9; i < 20; i++) {
                    const div = document.createElement('div');
                    div.className = "p-4 border-r border-slate-100 text-center font-bold text-slate-500 text-[11px] bg-slate-50";
                    div.innerText = `${i}:00 - ${i+1}:00`;
                    headerContainer.appendChild(div);
                }
            }

            loadData();
        });

        async function loadData() {
            try {
                const res = await fetch('api.php?action=get_all&t=' + new Date().getTime());
                if (res.status === 401) { window.location.href = 'login.php'; return; }
                if (!res.ok) throw new Error(`HTTP Status: ${res.status}`);
                const rawText = await res.text();
                try {
                    appData = JSON.parse(rawText);
                    if (appData.auth === false) { window.location.href = 'login.php'; return; }
                    if (appData.error) {
                        alert("พบข้อผิดพลาดจากฐานข้อมูล:\n" + appData.error);
                        return;
                    }
                    renderAll();
                } catch (parseError) {
                    console.error("JSON Error:", rawText);
                    alert("เกิดข้อผิดพลาดในการโหลดข้อมูล JSON");
                }
            } catch (e) { 
                console.error("Fetch Error:", e); 
            }
        }

        function renderAll() {
            renderDraggableExams(); 
            renderSchedule();      
            renderExams();         
            renderTeachers();      
            renderDepartments();   
            updateDeptSelects();
            renderFullReport();
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }

        function createFD(obj) { const fd = new FormData(); for(let k in obj) { if(obj[k] !== null) fd.append(k, obj[k]); } return fd; }
        
        function formatThaiDate(dateStr) {
            if (!dateStr) return '';
            const months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
            const d = new Date(dateStr);
            return `วันที่ ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`;
        }

        function handleRoomImport(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async (e) => {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                if (json.length < 2) return;
                const importedData = [];
                const headers = json[0].map(h => String(h).trim());
                let nameIdx = headers.findIndex(h => h.includes("ห้อง") || h.includes("ชื่อ"));
                let capIdx = headers.findIndex(h => h.includes("จุ") || h.includes("นักศึกษา") || h.includes("คน"));
                if (nameIdx === -1) nameIdx = 0; if (capIdx === -1) capIdx = 1;
                for (let i = 1; i < json.length; i++) { const row = json[i]; if (row[nameIdx]) { importedData.push({ name: String(row[nameIdx]).trim(), capacity: parseInt(row[capIdx]) || 0 }); } }
                if (importedData.length > 0) { if (confirm(`พบข้อมูลห้องสอบ ${importedData.length} ห้อง ยืนยันการนำเข้า?`)) { const fd = new FormData(); fd.append('data', JSON.stringify(importedData)); const res = await fetch('api.php?action=import_rooms', { method: 'POST', body: fd }); const result = await res.json(); if (result.success) { alert(`นำเข้าสำเร็จ ${result.count} ห้อง` + (result.skipped ? `\nข้ามห้องที่ชื่อซ้ำ ${result.skipped} ห้อง` : '')); loadData(); } else { alert(result.error || 'นำเข้าไม่สำเร็จ'); } } }
                event.target.value = '';
            }; reader.readAsArrayBuffer(file);
        }

        async function deleteRoom(id) { if(confirm('ลบห้องสอบนี้? ข้อมูลในตารางจะหายไป')) { await fetch('api.php?action=delete_room', {method:'POST', body:createFD({id})}); loadData(); } }
        
        function openModal(type) { const container = document.getElementById('modal-container'); container.classList.remove('hidden'); container.classList.add('flex'); document.querySelectorAll('.modal-inner').forEach(el => el.classList.add('hidden')); const modal = document.getElementById('modal-' + type); if (modal) modal.classList.remove('hidden'); }
        function closeModal() { const container = document.getElementById('modal-container'); container.classList.add('hidden'); container.classList.remove('flex'); }
        
        function openRoomModal() { document.getElementById('room-modal-title').innerText = "เพิ่มห้องสอบ"; document.getElementById('room-id').value = ''; document.getElementById('room-name').value = ''; document.getElementById('room-capacity').value = ''; openModal('room'); }
        
        function editScheduleProctors(schId) {
            const sch = appData.schedule.find(s => s.id == schId);
            if(!sch) return;
            const exam = appData.exams.find(e => e.id == sch.exam_id);
            const room = appData.rooms.find(r => r.id == sch.room_id);
            
            document.getElementById('sp-id').value = sch.id;
            document.getElementById('sp-info').innerText = `วิชา: ${exam.subject_code} | ห้อง: ${room.room_name} | วันที่: ${formatThaiDate(sch.exam_date).replace('วันที่', '')} เวลา ${sch.start_time.substring(0,5)}`;
            
            document.getElementById('sp-t1').value = sch.teacher_id || '';
            document.getElementById('sp-t2').value = sch.teacher_id2 || '';
            document.getElementById('sp-t3').value = sch.teacher_id3 || '';
            
            const t1 = appData.teachers.find(t => t.id == sch.teacher_id);
            const t2 = appData.teachers.find(t => t.id == sch.teacher_id2);
            const t3 = appData.teachers.find(t => t.id == sch.teacher_id3);
            
            document.getElementById('search-sp-t1').value = t1 ? t1.name : '';
            document.getElementById('search-sp-t2').value = t2 ? t2.name : '';
            document.getElementById('search-sp-t3').value = t3 ? t3.name : '';
            
            openModal('schedule-proctor');
        }
        
        function editRoomById(id) { const data = appData.rooms.find(r => r.id == id); if(!data) return; document.getElementById('room-modal-title').innerText = "แก้ไขข้อมูลห้องสอบ"; document.getElementById('room-id').value = data.id; document.getElementById('room-name').value = data.room_name; document.getElementById('room-capacity').value = data.capacity || 0; openModal('room'); }
        
        async function submitScheduleProctors() {
            const fd = new FormData();
            fd.append('id', document.getElementById('sp-id').value);
            fd.append('t1', document.getElementById('sp-t1').value);
            fd.append('t2', document.getElementById('sp-t2').value);
            fd.append('t3', document.getElementById('sp-t3').value);
            try {
                const res = await fetch('api.php?action=save_schedule_proctors', {method: 'POST', body: fd});
                const result = await res.json();
                if(result.success) { closeModal(); loadData(); }
                else { alert(result.error || 'เกิดข้อผิดพลาด'); }
            } catch(e) { console.error(e); alert('การเชื่อมต่อมีปัญหา'); }
        }
        
        async function submitRoom() { const fd = createFD({ id: document.getElementById('room-id').value, room_name: document.getElementById('room-name').value, capacity: document.getElementById('room-capacity').value }); const res = await fetch('api.php?action=save_room', {method: 'POST', body: fd}); if((await res.json()).success) { closeModal(); loadData(); } }

        function initTeacherSearchList(listId, hiddenId, searchId, forceShowAll = false, contextType = 'none', contextId = null) {
            const list = document.getElementById(listId);
            if (!list) return;
            const input = document.getElementById(searchId);
            const filter = forceShowAll ? '' : input.value.toLowerCase();
            
            let busyTeacherIds = new Set();
            
            if (contextType === 'schedule' && contextId) {
                const mySch = appData.schedule.find(s => s.id == contextId);
                if (mySch) {
                    const myStart = parseInt(mySch.start_time.split(':')[0]);
                    const myEnd = myStart + parseInt(mySch.duration_hours);

                    appData.schedule.forEach(otherSch => {
                        if (otherSch.id != contextId && otherSch.exam_date == mySch.exam_date) {
                            const otherStart = parseInt(otherSch.start_time.split(':')[0]);
                            const otherEnd = parseInt(otherSch.start_time.split(':')[0]) + parseInt(otherSch.duration_hours);
                            
                            if (myStart < otherEnd && myEnd > otherStart && otherSch.room_id != mySch.room_id) {
                                if (otherSch.teacher_id) busyTeacherIds.add(String(otherSch.teacher_id));
                                if (otherSch.teacher_id2) busyTeacherIds.add(String(otherSch.teacher_id2));
                                if (otherSch.teacher_id3) busyTeacherIds.add(String(otherSch.teacher_id3));
                            }
                        }
                    });
                }
            }

            let html = '<div class="search-dropdown-item text-slate-400 italic" onclick="selectTeacher(\'\', \''+hiddenId+'\', \''+searchId+'\')">-- ไม่ระบุ --</div>';
            appData.teachers.forEach(t => {
                if (t.name.toLowerCase().includes(filter)) {
                    if (busyTeacherIds.has(String(t.id))) {
                        html += `<div class="search-dropdown-item bg-slate-50 text-slate-400 cursor-not-allowed text-[11px]" title="ติดคุมสอบในเวลาที่วิชานี้จัดไว้">
                                    ${escapeHtml(t.name)} <span class="text-red-400 ml-1 font-bold">(ติดคุมสอบอื่น)</span>
                                 </div>`;
                    } else {
                        html += `<div class="search-dropdown-item" onclick="selectTeacher('${escapeHtml(t.id)}', '${hiddenId}', '${searchId}')">${escapeHtml(t.name)}</div>`;
                    }
                }
            });
            list.innerHTML = html;
        }

        function filterTeachers(input, listId) {
            let hiddenId = '', searchId = input.id;
            let contextType = 'none', contextId = null;

            if (listId.startsWith('list-t')) { 
                hiddenId = listId.replace('list-', 'ex-');
                contextType = 'exam';
                contextId = document.getElementById('exam-id').value;
            } else if (listId.startsWith('list-sp-t')) { 
                hiddenId = listId.replace('list-', ''); 
                contextType = 'schedule';
                contextId = document.getElementById('sp-id').value;
            }
            
            if(input.value === '') { document.getElementById(hiddenId).value = ''; }
            initTeacherSearchList(listId, hiddenId, searchId, false, contextType, contextId);
            showList(listId);
        }

        function selectTeacher(id, hiddenId, searchId) {
            const t = id ? appData.teachers.find(x => String(x.id) === String(id)) : null;
            document.getElementById(hiddenId).value = id;
            document.getElementById(searchId).value = t ? t.name : '';
            const list = document.getElementById(searchId.replace('search-', 'list-'));
            if(list) list.classList.add('hidden');
        }

        function showList(listId) { document.getElementById(listId).classList.remove('hidden'); }
        function hideList(listId) { setTimeout(() => { document.getElementById(listId).classList.add('hidden'); }, 200); }

        function switchTab(tab) { document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden')); document.querySelectorAll('.tab-btn').forEach(el => el.classList.remove('bg-blue-600', 'text-white', 'shadow-lg')); const active = document.getElementById('tab-' + tab); if(active) { active.classList.remove('hidden'); if(tab === 'schedule') active.classList.add('flex'); } document.getElementById('btn-' + tab).classList.add('bg-blue-600', 'text-white', 'shadow-lg'); if(tab === 'report') renderFullReport(); if(tab === 'reg') regLoadStatus(); }
        
        let currentPrintType = '';

        function openPrintDateModal(printType) {
            currentPrintType = printType;
            const termIds = currentTermExamIdSet();
            const uniqueDates = [...new Set(appData.schedule.filter(s => termIds.has(String(s.exam_id))).map(s => s.exam_date))].sort();
            
            if (uniqueDates.length === 0) {
                alert('ไม่มีข้อมูลการจัดสอบในระบบ ไม่สามารถพิมพ์ได้ครับ');
                return;
            }

            const examTypeDiv = document.getElementById('exam-type-selection');
            const examTypeRadios = document.getElementById('exam-type-radios');
            const receiptExtraDiv = document.getElementById('receipt-extra-options');
            const subjectDiv = document.getElementById('subject-selection');
            const teacherDiv = document.getElementById('teacher-selection');

            // เปิดแสดงฟิลด์ภาคเรียน และปีการศึกษา
            if (printType === 'proctorList' || printType === 'receiptTime' || printType === 'examDelivery' || printType === 'supervisionReport' || printType === 'proctorReport' || printType === 'proctorDuty') {
                examTypeDiv.classList.remove('hidden');
                document.getElementById('year-input').value = new Date().getFullYear() + 543;
                
                // ซ่อนตัวเลือก กลางภาค/ปลายภาค สำหรับ proctorDuty เพราะใช้แค่เทอมและปี
                if(printType === 'proctorDuty') {
                    examTypeRadios.classList.add('hidden');
                } else {
                    examTypeRadios.classList.remove('hidden');
                }
            } else {
                examTypeDiv.classList.add('hidden');
            }

            // จัดการช่องค้นหาวิชา (หน้าซองข้อสอบ)
            if (printType === 'proctorReport') {
                subjectDiv.classList.remove('hidden');
                document.getElementById('search-print-subject').value = '';
                document.getElementById('print-subject-hidden').value = '';
                toggleDeadlineInput(); 
            } else {
                subjectDiv.classList.add('hidden');
            }

            // จัดการช่องค้นหาอาจารย์
            if (printType === 'proctorDuty') {
                teacherDiv.classList.remove('hidden');
                document.getElementById('search-print-teacher').value = '';
                document.getElementById('print-teacher-hidden').value = '';
            } else {
                teacherDiv.classList.add('hidden');
            }

            // จัดการช่องเลือกเวลาและผู้ลงนาม
            if (printType === 'receiptTime') {
                receiptExtraDiv.classList.remove('hidden');
                document.getElementById('time-slot-section').classList.remove('hidden');
                document.getElementById('signature-section').classList.remove('hidden');
            } else if (printType === 'examDelivery' || printType === 'supervisionReport') {
                receiptExtraDiv.classList.remove('hidden');
                document.getElementById('time-slot-section').classList.remove('hidden');
                document.getElementById('signature-section').classList.add('hidden'); // ซ่อนลายเซ็น
            } else {
                if(receiptExtraDiv) receiptExtraDiv.classList.add('hidden');
            }

            const container = document.getElementById('print-date-checkboxes');
            container.innerHTML = uniqueDates.map(date => {
                const label = formatThaiDate(date);
                return `
                    <label class="flex items-center space-x-3 p-3 hover:bg-slate-50 rounded-xl cursor-pointer border border-transparent hover:border-slate-200 transition-all">
                        <input type="checkbox" value="${date}" class="print-date-cb w-5 h-5 text-blue-600 rounded border-slate-300 focus:ring-blue-500">
                        <span class="text-sm font-bold text-slate-700">${label}</span>
                    </label>
                `;
            }).join('');

            // ค่าเริ่มต้นภาคเรียน/ปี = เทอมที่เลือกอยู่ในระบบ
            document.getElementById('semester-input').value = getCurrentSemester();
            if (getCurrentYear()) document.getElementById('year-input').value = getCurrentYear();

            // รีเซ็ตตัวเลือกพิมพ์ทั้งเทอม
            const hints = {
                proctorReport: 'ถ้าไม่เลือกวิชา จะพิมพ์หน้าซองข้อสอบของทุกวิชาในเทอม',
                proctorDuty: 'ถ้าไม่เลือกอาจารย์ จะพิมพ์ของอาจารย์ผู้คุมสอบทุกคนในเทอม'
            };
            document.getElementById('print-whole-term').checked = false;
            document.getElementById('print-whole-term-hint').innerText = hints[printType] || 'เลือกทุกวันสอบให้อัตโนมัติ';
            toggleWholeTerm();

            openModal('print-date-select');
            if (window.lucide) lucide.createIcons();
        }

        function toggleWholeTerm() {
            const whole = document.getElementById('print-whole-term').checked;
            document.querySelectorAll('.print-date-cb').forEach(cb => {
                if (whole) cb.checked = true;
                cb.disabled = whole;
            });
            document.getElementById('print-date-checkboxes').classList.toggle('opacity-50', whole);
        }

        function toggleDeadlineInput() {
            if (currentPrintType === 'proctorReport') {
                const isFinal = document.querySelector('input[name="examType"]:checked').value === 'ปลายภาค';
                const dlDiv = document.getElementById('deadline-selection');
                if (isFinal) {
                    dlDiv.classList.remove('hidden');
                } else {
                    dlDiv.classList.add('hidden');
                }
            }
        }

        function initPrintSubjectList(filter = '') {
            const list = document.getElementById('list-print-subject');
            if (!list) return;
            
            const termIds = currentTermExamIdSet();
            const scheduledExamIds = [...new Set(appData.schedule.filter(s => termIds.has(String(s.exam_id))).map(s => s.exam_id))];
            const scheduledExams = appData.exams.filter(e => scheduledExamIds.includes(e.id) && isExamInCurrentTerm(e));

            let html = '';
            scheduledExams.forEach(ex => {
                const searchStr = `${ex.subject_code} ${ex.subject_name}`.toLowerCase();
                if (searchStr.includes(filter.toLowerCase())) {
                    html += `<div class="search-dropdown-item text-xs" onclick="selectPrintSubject('${escapeHtml(ex.id)}')">
                                <span class="font-bold text-blue-600">${escapeHtml(ex.subject_code)}</span> ${escapeHtml(ex.subject_name)}
                             </div>`;
                }
            });

            if (html === '') html = '<div class="p-3 text-xs text-slate-400 text-center">ไม่พบวิชาที่จัดลงตาราง</div>';
            list.innerHTML = html;
        }

        function filterPrintSubjects(input) {
            initPrintSubjectList(input.value);
        }

        function selectPrintSubject(id) {
            const ex = appData.exams.find(e => String(e.id) === String(id));
            document.getElementById('print-subject-hidden').value = id;
            document.getElementById('search-print-subject').value = ex ? `${ex.subject_code} ${ex.subject_name}` : '';
            hideList('list-print-subject');
        }

        function initPrintTeacherList(filter = '') {
            const list = document.getElementById('list-print-teacher');
            if (!list) return;
            
            const activeTeacherIds = new Set();
            const termIds = currentTermExamIdSet();
            appData.schedule.forEach(s => {
                if (!termIds.has(String(s.exam_id))) return;
                if(s.teacher_id) activeTeacherIds.add(String(s.teacher_id));
                if(s.teacher_id2) activeTeacherIds.add(String(s.teacher_id2));
                if(s.teacher_id3) activeTeacherIds.add(String(s.teacher_id3));
            });
            const activeTeachers = appData.teachers.filter(t => activeTeacherIds.has(String(t.id)));

            let html = '';
            activeTeachers.forEach(t => {
                if (t.name.toLowerCase().includes(filter.toLowerCase())) {
                    html += `<div class="search-dropdown-item text-xs" onclick="selectPrintTeacher('${escapeHtml(t.id)}')">
                                ${escapeHtml(t.name)}
                             </div>`;
                }
            });

            if (html === '') html = '<div class="p-3 text-xs text-slate-400 text-center">ไม่พบข้อมูลอาจารย์ที่จัดคุมสอบแล้ว</div>';
            list.innerHTML = html;
        }

        function filterPrintTeachers(input) {
            initPrintTeacherList(input.value);
        }

        function selectPrintTeacher(id) {
            const t = appData.teachers.find(x => String(x.id) === String(id));
            document.getElementById('print-teacher-hidden').value = id;
            document.getElementById('search-print-teacher').value = t ? t.name : '';
            hideList('list-print-teacher');
        }

        const PRINT_DOC_NAMES = {
            proctorList: 'รายชื่อคุมสอบ',
            receiptTime: 'ใบเสร็จรับเงินและลงเวลา',
            examDelivery: 'ตารางรับส่งข้อสอบ',
            supervisionReport: 'รายงานผลการคุมสอบ',
            proctorReport: 'หน้าซองข้อสอบ',
            proctorDuty: 'การปฏิบัติหน้าที่คุมสอบ'
        };

        function executePrintAction(mode = 'print') {
            const wholeTerm = document.getElementById('print-whole-term').checked;
            const semester = document.getElementById('semester-input').value || '1';
            const year = document.getElementById('year-input').value || (new Date().getFullYear() + 543);
            const fileBase = `${PRINT_DOC_NAMES[currentPrintType] || 'เอกสาร'}_ภาค${semester}-${year}` + (wholeTerm ? '_ทั้งเทอม' : '');

            const produced = runPrintJob(mode, fileBase, () => runPrintForms(wholeTerm));
            if (produced) closeModal();
        }

        function runPrintForms(wholeTerm) {
            const checkboxes = document.querySelectorAll('.print-date-cb:checked');
            const selectedDates = Array.from(checkboxes).map(cb => cb.value);

            if (selectedDates.length === 0) {
                alert('กรุณาเลือกอย่างน้อย 1 วันครับ');
                return;
            }

            const examType = document.querySelector('input[name="examType"]:checked') ? document.querySelector('input[name="examType"]:checked').value : 'กลางภาค';
            const semester = document.getElementById('semester-input').value || '1';
            const year = document.getElementById('year-input').value || (new Date().getFullYear() + 543);
            
            const timeSlot = document.getElementById('time-slot-input') ? document.getElementById('time-slot-input').value : '';
            const supName = document.getElementById('sup-name-input') ? document.getElementById('sup-name-input').value : '';
            const supPos = document.getElementById('sup-pos-input') ? document.getElementById('sup-pos-input').value : '';
            const payerName = document.getElementById('payer-name-input') ? document.getElementById('payer-name-input').value : '';

            const selectedSubjectId = document.getElementById('print-subject-hidden') ? document.getElementById('print-subject-hidden').value : '';
            const selectedTeacherId = document.getElementById('print-teacher-hidden') ? document.getElementById('print-teacher-hidden').value : '';
            const deadlineDate = document.getElementById('deadline-date-input') ? document.getElementById('deadline-date-input').value : '';

            if (currentPrintType === 'proctorList') {
                // แยก 1 วันต่อ 1 หน้า (เอกสารแต่ละวันถูกรวมเป็นไฟล์เดียวโดยขึ้นหน้าใหม่ให้อัตโนมัติ)
                [...selectedDates].sort().forEach(d => executePrintProctorList([d], examType, semester, year));
            } else if (currentPrintType === 'receiptTime') {
                // แยก 1 วันต่อ 1 ชุดเอกสาร (หัวกระดาษและวันที่ลงนามเป็นวันสอบนั้น)
                [...selectedDates].sort().forEach(d => executePrintReceiptTime([d], examType, semester, year, timeSlot, supName, supPos, payerName));
            } else if (currentPrintType === 'examDelivery') {
                executePrintExamDelivery(selectedDates, examType, semester, year, timeSlot);
            } else if (currentPrintType === 'supervisionReport') {
                // เรียกใช้ฟังก์ชันจากไฟล์ print_proctor_report.js และส่ง timeSlot ไปด้วย
                executePrintSupervisionReport(selectedDates, examType, semester, year, timeSlot);
            } else if (currentPrintType === 'proctorReport' && wholeTerm && !selectedSubjectId) {
                // ทั้งเทอม: หน้าซองข้อสอบทุกวิชาที่จัดลงตารางแล้ว (เรียงตามรหัสวิชา)
                const termIds = currentTermExamIdSet();
                const ids = new Set(appData.schedule.filter(s => termIds.has(String(s.exam_id)) && selectedDates.includes(s.exam_date)).map(s => String(s.exam_id)));
                const exams = appData.exams.filter(e => ids.has(String(e.id)))
                    .sort((a, b) => `${a.subject_code}${a.section}`.localeCompare(`${b.subject_code}${b.section}`));
                exams.forEach(ex => executePrintSubjectDetails(selectedDates, examType, semester, year, ex.id, deadlineDate));
            } else if (currentPrintType === 'proctorDuty' && wholeTerm && !selectedTeacherId) {
                // ทั้งเทอม: ทุกอาจารย์ที่มีชื่อคุมสอบในเทอมนี้
                const termIds = currentTermExamIdSet();
                const ids = new Set();
                appData.schedule.forEach(s => {
                    if (!termIds.has(String(s.exam_id))) return;
                    [s.teacher_id, s.teacher_id2, s.teacher_id3].forEach(t => { if (t) ids.add(String(t)); });
                });
                appData.teachers.filter(t => ids.has(String(t.id)))
                    .sort((a, b) => a.name.localeCompare(b.name, 'th'))
                    .forEach(t => executePrintProctorDuty(selectedDates, semester, year, t.id));
            } else if (currentPrintType === 'proctorReport') {
                if (!selectedSubjectId) {
                    alert('กรุณาเลือกวิชาที่ต้องการพิมพ์ด้วยครับ');
                    return;
                }
                // เรียกใช้ฟังก์ชันจากไฟล์ print_subject_details.js (เอกสารที่ 5 เดิม)
                executePrintSubjectDetails(selectedDates, examType, semester, year, selectedSubjectId, deadlineDate);
            } else if (currentPrintType === 'proctorDuty') {
                if (!selectedTeacherId) {
                    alert('กรุณาเลือกชื่ออาจารย์ผู้คุมสอบด้วยครับ');
                    return;
                }
                executePrintProctorDuty(selectedDates, semester, year, selectedTeacherId);
            }
        }

    </script>
</body>
</html>