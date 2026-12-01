// ----------------------------------------
// ตัวกลางการส่งออกเอกสาร: พิมพ์ / ดาวน์โหลด Excel (.xlsx) / ดาวน์โหลด Word (.docx)
// ----------------------------------------
// ฟังก์ชันพิมพ์ทุกไฟล์ (print_*.js) เรียก openPrintOutput() แทน window.open()
// - ถ้าไม่ได้อยู่ใน runPrintJob() จะเปิดหน้าต่างพิมพ์ตามปกติ
// - ถ้าอยู่ใน runPrintJob() จะเก็บ HTML ไว้ก่อน แล้วรวมเอกสารทั้งหมด (เช่น พิมพ์ทุกวิชา/ทุกอาจารย์ทั้งเทอม)
//   เป็นไฟล์เดียว จากนั้นส่งออกตามโหมดที่เลือก

let _printJob = null;

function openPrintOutput() {
    if (!_printJob) return window.open('', '_blank');
    const job = _printJob;
    let buf = '';
    return {
        document: {
            open() {},
            write(h) { buf += h; },
            close() { job.docs.push(buf); buf = ''; }
        },
        print() {},
        close() {}
    };
}

/**
 * รันฟังก์ชันพิมพ์ (หนึ่งครั้งหรือหลายครั้ง) แล้วส่งออกผลลัพธ์รวม
 * @param {'print'|'excel'|'word'} mode
 * @param {string} fileBase ชื่อไฟล์ (ไม่รวมนามสกุล)
 * @param {Function} fn ฟังก์ชันที่เรียก executePrint... ข้างใน
 */
function runPrintJob(mode, fileBase, fn) {
    _printJob = { docs: [] };
    let docs;
    try {
        fn();
    } finally {
        docs = _printJob.docs;
        _printJob = null;
    }
    if (docs.length === 0) return false;

    const merged = mergePrintDocs(docs);
    if (mode === 'excel') exportDocsToExcel(merged, fileBase);
    else if (mode === 'word') exportDocsToWord(merged, fileBase);
    else openMergedPrintWindow(merged);
    return true;
}

/** แยก head (style) และ body ของแต่ละเอกสาร */
function mergePrintDocs(docs) {
    const parser = new DOMParser();
    const styles = [];
    const bodies = [];
    let title = '';
    let landscape = false;
    docs.forEach(html => {
        const d = parser.parseFromString(html, 'text/html');
        if (!title) title = d.title;
        d.querySelectorAll('style').forEach(s => {
            if (!styles.includes(s.textContent)) styles.push(s.textContent);
            if (/@page[^}]*landscape/i.test(s.textContent)) landscape = true;
        });
        d.querySelectorAll('script').forEach(s => s.remove());
        bodies.push(d.body.innerHTML);
    });
    return { title, styles, bodies, landscape };
}

/** CSS ที่หน้าพิมพ์ใส่ทับทุกเอกสาร (ใช้ร่วมกับไฟล์ print_*.js ที่ต้องวัดความสูงก่อนแบ่งหน้า) */
function printOverrideCss() {
    return `/* ให้หน้าพิมพ์เหมือนไฟล์ Word: ตัวอักษร 16pt, ระยะบรรทัด 1 (single), ไม่มีระยะก่อน/หลังย่อหน้า, ไม่มีพื้นหลัง */
        body, body * { font-size: ${WORD_FONT_PT}pt !important; line-height: normal !important; font-family: ${WORD_FONT_FAMILY} !important; }
        p, div { margin-top: 0 !important; margin-bottom: 0 !important; }
        th, td { background: none !important; }`;
}

function openMergedPrintWindow(m) {
    const w = window.open('', '_blank');
    if (!w) { alert('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้'); return; }
    const html = `<!DOCTYPE html><html lang="th"><head><meta charset="UTF-8"><title>${escapeHtml(m.title)}</title>
        <style>${m.styles.join('\n')}
        ${printOverrideCss()}</style></head>
        <body onload="setTimeout(function(){ window.print(); window.close(); }, 500);">
        ${m.bodies.join('<div style="page-break-before: always;"></div>')}
        </body></html>`;
    w.document.open(); w.document.write(html); w.document.close();
}

function downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function safeFileName(name) {
    return String(name).replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');
}

// ---------- Word (.docx) ----------
// Word จัดหน้า HTML ไม่เหมือนเบราว์เซอร์ (ไม่รองรับ flex, แปลง div เป็นตาราง, ใส่ระยะห่างเอง)
// จึงจัดหน้าเอกสารในกรอบซ่อนขนาด A4 ก่อน แล้ววัดตำแหน่งจริงของแต่ละบรรทัด
// และแปลงเป็นย่อหน้า Word ที่กำหนดระยะห่าง/ระยะบรรทัดแบบตายตัว -> หน้าตาตรงกับหน้าพิมพ์
const PX_TO_PT = 0.75;
const WORD_FONT_PT = 16; // ขนาดตัวอักษรทั้งเอกสาร Word (ระยะบรรทัด 1, ระยะก่อน/หลังย่อหน้า 0)
// เครื่องส่วนใหญ่มี TH Sarabun New แทน TH SarabunPSK: ถ้าไม่ระบุไว้ เบราว์เซอร์จะใช้ Tahoma (ตัวหนาหนามาก)
const WORD_FONT_FAMILY = "'TH SarabunPSK', 'TH Sarabun New', 'Sarabun', Tahoma, sans-serif";

function exportDocsToWord(m, fileBase) {
    if (typeof htmlDocx === 'undefined') { alert('ไม่สามารถโหลดตัวสร้างไฟล์ Word ได้ (ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต)'); return; }
    const css = m.styles.join('\n');
    const pageBreak = '<br clear="all" style="page-break-before: always; mso-break-type: section-break;">';
    // Word ไม่อ่านขนาดรูปจาก CSS ต้องระบุ width/height เป็น attribute (ไม่งั้นรูปจะเต็มหน้า)
    const bodies = m.bodies.map(b => b
        .replace(/<img(?![^>]*\swidth=)/gi, '<img width="90"')
        .replace(/<img(?![^>]*\sheight=)/gi, '<img height="90"'));

    let marginTw = 720;
    const converted = bodies.map((b, i) => {
        // เอกสารที่เขียน inline style สำหรับ Word ไว้แล้ว (data-word-raw) ใช้ตรง ๆ ไม่ต้องแปลง
        if (/data-word-raw/.test(b)) {
            if (i === 0) marginTw = 567; // 10 มม. เท่าขอบหน้าพิมพ์ (ตารางกว้างพอดีเหมือนหน้าพิมพ์)
            return b;
        }
        const r = layoutBodyForWord(b, css, m.landscape);
        if (i === 0) marginTw = r.marginTw;
        return r.html;
    });

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
        <style>${css.replace(/@page\s*{[^}]*}/gi, '').replace(/background(-color)?\s*:[^;}]*;?/gi, '')}
        body, body * { font-family: ${WORD_FONT_FAMILY} !important; }
        body { padding: 0 !important; margin: 0 !important; }
        p, div, td, th, span { font-size: ${WORD_FONT_PT}pt; line-height: 100%; }
        p, div { margin: 0; }
        table { border-collapse: collapse; }
        </style></head>
        <body>${converted.join(pageBreak)}</body></html>`;
    const blob = htmlDocx.asBlob(html, {
        orientation: m.landscape ? 'landscape' : 'portrait',
        margins: { top: marginTw, right: marginTw, bottom: marginTw, left: marginTw }
    });
    downloadBlob(blob, safeFileName(fileBase) + '.docx');
}

function layoutBodyForWord(bodyHtml, css, landscape) {
    const iframe = document.createElement('iframe');
    iframe.style.cssText = `position:absolute;left:-10000px;top:0;border:0;visibility:hidden;width:${landscape ? 297 : 210}mm;height:2000px;`;
    document.body.appendChild(iframe);
    try {
        const d = iframe.contentDocument;
        d.open();
        d.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><style>${css}</style></head><body>${bodyHtml}</body></html>`);
        d.close();
        const win = iframe.contentWindow;
        const gcs = el => win.getComputedStyle(el);
        const BLOCK_TAGS = /^(DIV|P|H[1-6]|UL|OL|LI|SECTION|HEADER|FOOTER|TABLE|CENTER)$/;
        const isBlock = n => n.nodeType === 1 && (BLOCK_TAGS.test(n.tagName) || ['block', 'flex', 'grid', 'table', 'list-item'].includes(gcs(n).display));
        const isBreak = cs => cs.breakBefore === 'page' || cs.pageBreakBefore === 'always';

        // 1) เก็บรายการบรรทัด/บล็อกตามลำดับในเอกสาร
        const items = [];
        const walk = (el, brk) => {
            const cs = gcs(el);
            if (cs.display === 'none') return;
            brk = brk || isBreak(cs);
            if (el.tagName === 'TABLE') { items.push({ kind: 'table', el, rect: el.getBoundingClientRect(), brk }); return; }
            const blockKids = [...el.children].filter(isBlock);
            if ((cs.display === 'flex' || cs.display === 'grid') && !cs.flexDirection.startsWith('column') && blockKids.length > 1) {
                items.push({ kind: 'row', el, rect: el.getBoundingClientRect(), brk }); return;
            }
            if (blockKids.length === 0) {
                if (el.textContent.trim() || el.querySelector('img')) items.push({ kind: 'p', el, nodes: [...el.childNodes], rect: el.getBoundingClientRect(), brk });
                return;
            }
            // บล็อกที่มีทั้งข้อความ/รูปและบล็อกลูกปนกัน: รวมส่วนที่เป็น inline ติดกันเป็น 1 ย่อหน้า
            let run = [];
            const flush = () => {
                if (run.some(n => n.nodeType === 1 || n.textContent.trim())) {
                    const r = d.createRange(); r.setStartBefore(run[0]); r.setEndAfter(run[run.length - 1]);
                    const rr = r.getBoundingClientRect();
                    items.push({ kind: 'p', el, nodes: run, rect: { top: rr.top, bottom: rr.bottom }, brk });
                    brk = false;
                }
                run = [];
            };
            el.childNodes.forEach(n => {
                if (isBlock(n)) { flush(); walk(n, brk); brk = false; }
                else if (n.nodeType === 1 || n.nodeType === 3) run.push(n);
            });
            flush();
        };
        walk(d.body, false);
        if (items.length === 0) return { html: '', marginTw: 720 };

        // ขอบซ้าย/ขวาของพื้นที่เนื้อหา (ใช้เป็นระยะขอบกระดาษใน Word)
        const boxes = items.map(it => {
            const r = it.el.getBoundingClientRect(), cs = gcs(it.el);
            return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight) };
        });
        const baseLeft = Math.min(...boxes.map(b => b.left));
        const baseRight = Math.max(...boxes.map(b => b.right));
        const marginTw = Math.max(360, Math.min(1440, Math.round(baseLeft * 15))); // 1px = 15 twips

        const pt = v => (Math.max(0, v) * PX_TO_PT).toFixed(1);
        const align = a => (a === 'center' || a === '-webkit-center') ? 'center'
            : (a === 'right' || a === 'end' || a === '-webkit-right') ? 'right'
            : (a === 'justify' ? 'justify' : 'left');
        const fontCss = cs => {
            return `font-size:${WORD_FONT_PT}pt;line-height:100%;font-weight:${cs.fontWeight};`;
        };
        const nodesHtml = nodes => nodes.map(n => n.nodeType === 3 ? escapeHtml(n.textContent) : n.outerHTML).join('');

        // 2) สร้าง HTML สำหรับ Word พร้อมระยะห่างที่วัดได้จริง
        let out = '';
        items.forEach((it, i) => {
            const brkCss = it.brk ? 'page-break-before:always;' : '';
            const ml = pt(boxes[i].left - baseLeft), mr = pt(baseRight - boxes[i].right);
            if (it.kind === 'p') {
                const cs = gcs(it.el);
                out += `<p style="margin:0 ${mr}pt 0 ${ml}pt;text-align:${align(cs.textAlign)};${fontCss(cs)}${brkCss}">${nodesHtml(it.nodes)}</p>`;
            } else {
                if (brkCss) out += `<p style="margin:0;font-size:1pt;line-height:100%;${brkCss}">&nbsp;</p>`;
                if (it.kind === 'table') {
                    out += inlineTableForWord(it.el, gcs, pt, align);
                } else {
                    const rowW = it.rect.width || 1;
                    const cells = [...it.el.children].filter(c => gcs(c).display !== 'none').map(c => {
                        const cs = gcs(c);
                        const w = (c.getBoundingClientRect().width / rowW * 100).toFixed(1);
                        return `<td style="width:${w}%;vertical-align:top;border:none;padding:0;text-align:${align(cs.textAlign)};${fontCss(cs)}">${c.innerHTML}</td>`;
                    }).join('');
                    out += `<table style="width:100%;border-collapse:collapse;margin-left:${ml}pt;"><tr>${cells}</tr></table>`;
                }
            }
        });
        return { html: out, marginTw };
    } finally {
        iframe.remove();
    }
}

// Word อ่าน CSS แบบ class ในตารางได้ไม่ครบ (เส้นขอบซ้อน, padding/ฟอนต์เพี้ยน, เส้นของช่อง rowspan ขาด)
// จึงคัดลอกค่าที่เบราว์เซอร์คำนวณจริงของทุกช่องมาเป็น inline style ให้ Word แสดงเหมือนหน้าพิมพ์
function inlineTableForWord(table, gcs, pt, align) {
    const clone = table.cloneNode(true);
    const src = [table, ...table.querySelectorAll('*')];
    const dst = [clone, ...clone.querySelectorAll('*')];
    const tableW = table.getBoundingClientRect().width || 1;
    const fontCss = cs => {
        return `font-size:${WORD_FONT_PT}pt;line-height:100%;font-weight:${cs.fontWeight};font-style:${cs.fontStyle};color:${cs.color};`;
    };
    const border = (cs, side) => {
        const w = parseFloat(cs[`border${side}Width`]), s = cs[`border${side}Style`];
        return (!w || s === 'none' || s === 'hidden') ? 'none' : `${Math.max(0.5, w * PX_TO_PT).toFixed(1)}pt ${s} ${cs[`border${side}Color`]}`;
    };

    src.forEach((el, i) => {
        const out = dst[i];
        const cs = gcs(el);
        if (cs.display === 'none') { out.remove(); return; }
        if (el.tagName === 'TABLE') {
            out.setAttribute('cellspacing', '0');
            out.setAttribute('cellpadding', '0');
            out.setAttribute('border', '0');
            out.setAttribute('width', '100%');
            out.style.cssText = 'width:100%;border-collapse:collapse;mso-table-lspace:0;mso-table-rspace:0;';
        } else if (el.tagName === 'TD' || el.tagName === 'TH') {
            const w = (el.getBoundingClientRect().width / tableW * 100).toFixed(1);
            out.setAttribute('width', `${w}%`);
            if (cs.whiteSpace === 'nowrap') out.setAttribute('nowrap', '');
            out.setAttribute('valign', cs.verticalAlign === 'top' ? 'top' : cs.verticalAlign === 'bottom' ? 'bottom' : 'middle');
            out.style.cssText = `width:${w}%;` +
                ['Top', 'Right', 'Bottom', 'Left'].map(s => `border-${s.toLowerCase()}:${border(cs, s)};`).join('') +
                `padding:${pt(parseFloat(cs.paddingTop))}pt ${pt(parseFloat(cs.paddingRight))}pt ${pt(parseFloat(cs.paddingBottom))}pt ${pt(parseFloat(cs.paddingLeft))}pt;` +
                `text-align:${align(cs.textAlign)};vertical-align:${out.getAttribute('valign')};` +
                fontCss(cs);
        } else if (el.tagName !== 'TR' && el.tagName !== 'THEAD' && el.tagName !== 'TBODY' && el.tagName !== 'TFOOT' && el.tagName !== 'BR') {
            // ข้อความในช่อง (div/span/p): ระยะห่างและฟอนต์ตามจริง
            const block = cs.display !== 'inline';
            out.style.cssText = fontCss(cs) + (block
                ? `margin:0;text-align:${align(cs.textAlign)};`
                : '');
        }
        out.removeAttribute('class');
    });
    // Word ใส่ shading ให้ <th> เอง จึงเปลี่ยนเป็น <td> (ตัวหนา/จัดกลางถูกใส่ไว้ inline แล้ว)
    return clone.outerHTML.replace(/<th(\s|>)/gi, '<td$1').replace(/<\/th>/gi, '</td>');
}

// ---------- Excel (.xlsx) ----------
function exportDocsToExcel(m, fileBase) {
    if (typeof XLSX === 'undefined') { alert('ไม่สามารถโหลดตัวสร้างไฟล์ Excel ได้'); return; }
    const wb = XLSX.utils.book_new();
    // ต้องแนบเข้า DOM ชั่วคราวเพื่อให้ innerText แยกบรรทัดได้ถูกต้อง
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;left:-99999px;top:0;width:1200px;';
    document.body.appendChild(holder);
    try {
        m.bodies.forEach((body, i) => {
            holder.innerHTML = body;
            const ws = htmlToSheet(holder);
            let name = m.bodies.length === 1 ? 'ข้อมูล' : `หน้า ${i + 1}`;
            XLSX.utils.book_append_sheet(wb, ws, name.substring(0, 31));
        });
    } finally {
        holder.remove();
    }
    XLSX.writeFile(wb, safeFileName(fileBase) + '.xlsx');
}

/** แปลงเนื้อหา HTML เป็น worksheet: ตารางคงโครงสร้างเดิม (รวม merge cell), ข้อความอื่นเป็นแถวละ 1 บรรทัด */
function htmlToSheet(root) {
    const ws = XLSX.utils.aoa_to_sheet([[]]);
    let row = 0;
    let maxCol = 0;

    const addText = (text) => {
        String(text || '').split('\n').map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean).forEach(line => {
            XLSX.utils.sheet_add_aoa(ws, [[line]], { origin: row });
            row++;
        });
    };

    const walk = (node) => {
        node.childNodes.forEach(child => {
            if (child.nodeType === Node.TEXT_NODE) { addText(child.textContent); return; }
            if (child.nodeType !== Node.ELEMENT_NODE) return;
            const tag = child.tagName;
            if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'IMG') return;
            if (tag === 'TABLE') {
                XLSX.utils.sheet_add_dom(ws, child, { origin: row });
                const range = XLSX.utils.decode_range(ws['!ref']);
                row = range.e.r + 2; // เว้น 1 แถวหลังตาราง
                maxCol = Math.max(maxCol, range.e.c);
            } else if (child.querySelector('table')) {
                walk(child);
            } else {
                addText(child.innerText);
            }
        });
    };
    walk(root);

    ws['!cols'] = Array.from({ length: maxCol + 1 }, () => ({ wch: 22 }));
    return ws;
}
