<?php
/**
 * การเชื่อมต่อฐานข้อมูล (Database Connection)
 */
require_once 'auth.php';
require_login_api();   // ต้องล็อกอินก่อนเรียกใช้ API ทุกกรณี
check_origin();        // ป้องกัน CSRF สำหรับคำขอแบบ POST

require_once 'config/db.php';

try {
    if (!$conn) {
        die("Database connection failed.");
    }
    $conn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $conn->exec("set names utf8mb4");

    // ตรวจสอบคอลัมน์ต่างๆ
    try { $conn->query("SELECT exam_date FROM schedule LIMIT 1"); } 
    catch (Exception $e) { $conn->exec("ALTER TABLE schedule ADD COLUMN exam_date DATE NOT NULL"); }

    try { $conn->query("SELECT capacity FROM rooms LIMIT 1"); } 
    catch (Exception $e) { $conn->exec("ALTER TABLE rooms ADD COLUMN capacity INT DEFAULT 0"); }

    try { $conn->query("SELECT student_count FROM exams LIMIT 1"); } 
    catch (Exception $e) { $conn->exec("ALTER TABLE exams ADD COLUMN student_count INT DEFAULT 0"); }

    try { $conn->query("SELECT student_count FROM schedule LIMIT 1"); } 
    catch (Exception $e) { $conn->exec("ALTER TABLE schedule ADD COLUMN student_count INT DEFAULT 0"); }

    // เพิ่มคอลัมน์ภาคเรียน/ปีการศึกษา ให้ตาราง exams (รองรับการแยกเทอมและการคัดลอกข้ามเทอม)
    $defaultThaiYear = (int)date('Y') + 543;
    try { $conn->query("SELECT semester FROM exams LIMIT 1"); }
    catch (Exception $e) { $conn->exec("ALTER TABLE exams ADD COLUMN semester INT DEFAULT 1"); }
    try { $conn->query("SELECT academic_year FROM exams LIMIT 1"); }
    catch (Exception $e) { $conn->exec("ALTER TABLE exams ADD COLUMN academic_year INT DEFAULT $defaultThaiYear"); }

    // อัปเกรดโครงสร้าง: เพิ่มคอลัมน์เก็บชื่อผู้คุมสอบแยกลงไปในระดับ "การจัดตาราง (schedule)"
    try { $conn->query("SELECT teacher_id FROM schedule LIMIT 1"); } 
    catch (Exception $e) { 
        $conn->exec("ALTER TABLE schedule ADD COLUMN teacher_id INT NULL, ADD COLUMN teacher_id2 INT NULL, ADD COLUMN teacher_id3 INT NULL"); 
    }

    $conn->exec("CREATE TABLE IF NOT EXISTS departments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        dept_name VARCHAR(255) NOT NULL
    )");

} catch (Exception $e) {
    // log รายละเอียดไว้ฝั่งเซิร์ฟเวอร์ แต่ส่งข้อความกลางๆ กลับไปยัง Frontend
    error_log("DB init error: " . $e->getMessage());
    header('Content-Type: application/json');
    echo json_encode(['error' => "ระบบฐานข้อมูลขัดข้อง กรุณาลองใหม่ภายหลังหรือติดต่อผู้ดูแลระบบ"]);
    exit;
}

/**
 * Helpers สำหรับตรวจเวลา/ความจุ/ผู้คุมสอบ
 */
// ผังตารางสอบแสดงช่วง 09:00 - 20:00
define('GRID_START_HOUR', 9);
define('GRID_END_HOUR', 20);

function hour_of($time) { return (int)date('H', strtotime($time)); }

// จำนวนนักศึกษาสูงสุดที่นั่งในห้องพร้อมกัน ในช่วง [$start_h, $end_h) ไม่นับแถว $exclude_id
function room_peak_usage($conn, $room_id, $date, $start_h, $end_h, $exclude_id = null) {
    $stmt = $conn->prepare("SELECT id, start_time, duration_hours, student_count FROM schedule WHERE room_id = ? AND exam_date = ?");
    $stmt->execute([$room_id, $date]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $max = 0;
    for ($h = $start_h; $h < $end_h; $h++) {
        $used = 0;
        foreach ($rows as $r) {
            if ($exclude_id !== null && $r['id'] == $exclude_id) continue;
            $s = hour_of($r['start_time']); $e = $s + (int)$r['duration_hours'];
            if ($h >= $s && $h < $e) $used += (int)$r['student_count'];
        }
        if ($used > $max) $max = $used;
    }
    return $max;
}

// คืนชื่ออาจารย์ถ้าติดคุมสอบห้องอื่นที่เวลาซ้อนกัน มิฉะนั้นคืน null
function teacher_conflict($conn, $teacher_id, $date, $room_id, $start_h, $end_h, $exclude_id = null) {
    if (!$teacher_id) return null;
    $stmt = $conn->prepare("SELECT id, room_id, start_time, duration_hours FROM schedule WHERE exam_date = ? AND (teacher_id = ? OR teacher_id2 = ? OR teacher_id3 = ?)");
    $stmt->execute([$date, $teacher_id, $teacher_id, $teacher_id]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $s) {
        if ($exclude_id !== null && $s['id'] == $exclude_id) continue;
        $s_h = hour_of($s['start_time']); $e_h = $s_h + (int)$s['duration_hours'];
        if ($start_h < $e_h && $end_h > $s_h && $s['room_id'] != $room_id) {
            $t = $conn->prepare("SELECT name FROM teachers WHERE id = ?");
            $t->execute([$teacher_id]);
            return $t->fetchColumn() ?: "#$teacher_id";
        }
    }
    return null;
}

// ผู้คุมสอบของวิชาอื่นที่ใช้ห้องเดียวกันในเวลาซ้อนกัน (ห้องรวม) ถ้ามี
function shared_room_proctors($conn, $room_id, $date, $start_h, $end_h, $exclude_id = null) {
    $stmt = $conn->prepare("SELECT id, start_time, duration_hours, teacher_id, teacher_id2, teacher_id3 FROM schedule WHERE room_id = ? AND exam_date = ?");
    $stmt->execute([$room_id, $date]);
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $sch) {
        if ($exclude_id !== null && $sch['id'] == $exclude_id) continue;
        $s_h = hour_of($sch['start_time']); $e_h = $s_h + (int)$sch['duration_hours'];
        if ($start_h < $e_h && $end_h > $s_h) return [$sch['teacher_id'], $sch['teacher_id2'], $sch['teacher_id3']];
    }
    return null;
}

/**
 * API Logic
 */
if (isset($_GET['action'])) {
    header('Content-Type: application/json');
    $action = $_GET['action'];

    try {
        if ($action == 'get_all') {
            header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");
            header("Cache-Control: post-check=0, pre-check=0", false);
            header("Pragma: no-cache");

            $rooms = $conn->query("SELECT * FROM rooms")->fetchAll(PDO::FETCH_ASSOC);
            $teachers = $conn->query("SELECT * FROM teachers")->fetchAll(PDO::FETCH_ASSOC);
            $exams = $conn->query("SELECT * FROM exams")->fetchAll(PDO::FETCH_ASSOC);
            $schedule = $conn->query("SELECT * FROM schedule ORDER BY exam_date ASC, start_time ASC")->fetchAll(PDO::FETCH_ASSOC);
            $departments = $conn->query("SELECT * FROM departments ORDER BY dept_name ASC")->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['rooms' => $rooms?:[], 'teachers' => $teachers?:[], 'exams' => $exams?:[], 'schedule' => $schedule?:[], 'departments' => $departments?:[]]);
            exit;
        }

        if ($action == 'drop_schedule') {
            $exam_id = $_POST['exam_id'];
            $room_id = $_POST['room_id'];
            $start = $_POST['start_time'];
            $date = $_POST['exam_date'];
            // ค่าเริ่มต้น 3 ชม. แต่ไม่ให้เกินขอบผัง (20:00)
            $start_h_req = hour_of($start);
            if ($start_h_req < GRID_START_HOUR || $start_h_req >= GRID_END_HOUR) {
                echo json_encode(['success' => false, 'error' => 'เวลาเริ่มสอบอยู่นอกช่วง 09:00 - 20:00']); exit;
            }
            $duration = min(3, GRID_END_HOUR - $start_h_req);

            $conn->beginTransaction();
            try {
                $stmt = $conn->prepare("SELECT capacity FROM rooms WHERE id = ?");
                $stmt->execute([$room_id]);
                $capacity = (int)$stmt->fetchColumn();

                $stmt = $conn->prepare("SELECT student_count, teacher_id, teacher_id2, teacher_id3 FROM exams WHERE id = ?");
                $stmt->execute([$exam_id]);
                $ex_row = $stmt->fetch(PDO::FETCH_ASSOC);
                if (!$ex_row) { throw new Exception("ไม่พบข้อมูลวิชาที่ต้องการจัดสอบ"); }
                $total_students = (int)$ex_row['student_count'];

                $stmt = $conn->prepare("SELECT SUM(student_count) FROM schedule WHERE exam_id = ?");
                $stmt->execute([$exam_id]);
                $scheduled_already = (int)$stmt->fetchColumn();

                $exam_remaining = $total_students - $scheduled_already;

                if ($exam_remaining <= 0) {
                    throw new Exception("วิชานี้จัดตารางครบจำนวนนักศึกษาแล้ว");
                }

                $req_start_h = $start_h_req;
                $req_end_h = $req_start_h + $duration;

                // นับทุกเทอม เพราะห้องจริงเป็นห้องเดียวกัน (ผังแสดงยอดรวมนี้เช่นกัน)
                $max_usage = room_peak_usage($conn, $room_id, $date, $req_start_h, $req_end_h);
                $available_seat = $capacity - $max_usage;

                if ($available_seat <= 0) {
                    throw new Exception("ห้องสอบเต็มในช่วงเวลานี้ (ความจุ: $capacity, ใช้ไป: $max_usage)");
                }

                $amount_to_schedule = min($available_seat, $exam_remaining);

                $shared = shared_room_proctors($conn, $room_id, $date, $req_start_h, $req_end_h);
                if ($shared) {
                    [$t1, $t2, $t3] = $shared;
                } else {
                    $t1 = $ex_row['teacher_id'];
                    $t2 = $ex_row['teacher_id2'];
                    $t3 = $ex_row['teacher_id3'];
                    if (teacher_conflict($conn, $t1, $date, $room_id, $req_start_h, $req_end_h)) $t1 = null;
                    if (teacher_conflict($conn, $t2, $date, $room_id, $req_start_h, $req_end_h)) $t2 = null;
                    if (teacher_conflict($conn, $t3, $date, $room_id, $req_start_h, $req_end_h)) $t3 = null;
                }

                $stmt = $conn->prepare("INSERT INTO schedule (exam_id, room_id, start_time, exam_date, duration_hours, student_count, teacher_id, teacher_id2, teacher_id3) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
                $stmt->execute([$exam_id, $room_id, $start, $date, $duration, $amount_to_schedule, $t1, $t2, $t3]);
                
                $new_id = $conn->lastInsertId();

                $conn->commit();
                echo json_encode(['success' => true, 'scheduled' => $amount_to_schedule, 'remaining' => $exam_remaining - $amount_to_schedule, 'new_id' => $new_id]);

            } catch (PDOException $e) {
                $conn->rollBack();
                error_log("drop_schedule DB error: " . $e->getMessage());
                echo json_encode(['success' => false, 'error' => 'เกิดข้อผิดพลาดกับฐานข้อมูล กรุณาลองใหม่']);
            } catch (Exception $e) {
                $conn->rollBack();
                echo json_encode(['success' => false, 'error' => $e->getMessage()]);
            }
            exit;
        }

        // ย้ายการ์ดไปห้อง/เวลาใหม่: ตรวจปลายทางก่อน แล้ว UPDATE แถวเดิม (ไม่ลบทิ้ง) ถ้าไม่ผ่านข้อมูลเดิมยังอยู่ครบ
        if ($action == 'move_schedule') {
            $id = $_POST['id'];
            $room_id = $_POST['room_id'];
            $start = $_POST['start_time'];
            $date = $_POST['exam_date'];

            $conn->beginTransaction();
            try {
                $stmt = $conn->prepare("SELECT * FROM schedule WHERE id = ?");
                $stmt->execute([$id]);
                $cur = $stmt->fetch(PDO::FETCH_ASSOC);
                if (!$cur) { throw new Exception("ไม่พบรายการที่ต้องการย้าย"); }

                $start_h = hour_of($start);
                $duration = (int)$cur['duration_hours'];
                if ($start_h < GRID_START_HOUR || $start_h + $duration > GRID_END_HOUR) {
                    throw new Exception("ย้ายไม่ได้: เวลาสอบ $duration ชม. จะเกินช่วง 09:00 - 20:00");
                }
                $end_h = $start_h + $duration;

                $stmt = $conn->prepare("SELECT capacity FROM rooms WHERE id = ?");
                $stmt->execute([$room_id]);
                $capacity = (int)$stmt->fetchColumn();
                $usage = room_peak_usage($conn, $room_id, $date, $start_h, $end_h, $id);
                $need = (int)$cur['student_count'];
                if ($usage + $need > $capacity) {
                    throw new Exception("ย้ายไม่ได้: ห้องปลายทางที่นั่งไม่พอ (ความจุ: $capacity, ใช้ไป: $usage, ต้องการ: $need)");
                }

                $shared = shared_room_proctors($conn, $room_id, $date, $start_h, $end_h, $id);
                if ($shared) {
                    [$t1, $t2, $t3] = $shared;
                } else {
                    $t1 = $cur['teacher_id']; $t2 = $cur['teacher_id2']; $t3 = $cur['teacher_id3'];
                    if (teacher_conflict($conn, $t1, $date, $room_id, $start_h, $end_h, $id)) $t1 = null;
                    if (teacher_conflict($conn, $t2, $date, $room_id, $start_h, $end_h, $id)) $t2 = null;
                    if (teacher_conflict($conn, $t3, $date, $room_id, $start_h, $end_h, $id)) $t3 = null;
                }

                $stmt = $conn->prepare("UPDATE schedule SET room_id=?, start_time=?, exam_date=?, teacher_id=?, teacher_id2=?, teacher_id3=? WHERE id=?");
                $stmt->execute([$room_id, $start, $date, $t1, $t2, $t3, $id]);
                $conn->commit();
                echo json_encode(['success' => true, 'new_id' => $id]);
            } catch (PDOException $e) {
                $conn->rollBack();
                error_log("move_schedule DB error: " . $e->getMessage());
                echo json_encode(['success' => false, 'error' => 'เกิดข้อผิดพลาดกับฐานข้อมูล กรุณาลองใหม่']);
            } catch (Exception $e) {
                $conn->rollBack();
                echo json_encode(['success' => false, 'error' => $e->getMessage()]);
            }
            exit;
        }

        if ($action == 'save_schedule_proctors') {
            $id = $_POST['id'];
            $t1 = !empty($_POST['t1']) ? $_POST['t1'] : null;
            $t2 = !empty($_POST['t2']) ? $_POST['t2'] : null;
            $t3 = !empty($_POST['t3']) ? $_POST['t3'] : null;

            $proctors = array_values(array_filter([$t1, $t2, $t3]));
            if (count($proctors) !== count(array_unique($proctors))) {
                echo json_encode(['success' => false, 'error' => 'บันทึกไม่ได้: เลือกอาจารย์คนเดียวกันซ้ำมากกว่า 1 ช่อง']); exit;
            }

            $stmt = $conn->prepare("SELECT exam_date, start_time, duration_hours, room_id FROM schedule WHERE id = ?");
            $stmt->execute([$id]);
            $curr = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$curr) {
                echo json_encode(['success' => false, 'error' => 'ไม่พบรายการนี้ในตาราง อาจถูกลบไปแล้ว']); exit;
            }
            $s_h = hour_of($curr['start_time']);
            $e_h = $s_h + (int)$curr['duration_hours'];

            // ห้องรวม: ใช้ผู้คุมชุดเดียวกันกับทุกวิชาในห้องนี้ที่เวลาซ้อนกัน (ไม่ใช่แค่ที่เริ่มเวลาเดียวกัน)
            $stmt = $conn->prepare("SELECT id, start_time, duration_hours FROM schedule WHERE room_id = ? AND exam_date = ?");
            $stmt->execute([$curr['room_id'], $curr['exam_date']]);
            $ids = [];
            $win_s = $s_h; $win_e = $e_h;
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $r) {
                $rs = hour_of($r['start_time']); $re = $rs + (int)$r['duration_hours'];
                if ($r['id'] == $id || ($s_h < $re && $e_h > $rs)) {
                    $ids[] = $r['id'];
                    $win_s = min($win_s, $rs); $win_e = max($win_e, $re);
                }
            }

            // ตรวจชนเวลาตลอดช่วงของทุกแถวที่จะถูกตั้งผู้คุม (ไม่ใช่แค่แถวที่แก้)
            foreach ($proctors as $p_id) {
                $t_name = teacher_conflict($conn, $p_id, $curr['exam_date'], $curr['room_id'], $win_s, $win_e, $id);
                if ($t_name) {
                    echo json_encode(['success' => false, 'error' => "บันทึกไม่ได้: อาจารย์ {$t_name} ติดคุมสอบอื่นในช่วงเวลานี้แล้ว"]);
                    exit;
                }
            }
            $upd = $conn->prepare("UPDATE schedule SET teacher_id=?, teacher_id2=?, teacher_id3=? WHERE id=?");
            $conn->beginTransaction();
            foreach ($ids as $sid) { $upd->execute([$t1, $t2, $t3, $sid]); }
            $conn->commit();
            echo json_encode(['success' => true]);
            exit;
        }

        if ($action == 'remove_schedule') {
            $id = $_POST['id'];
            $stmt = $conn->prepare("DELETE FROM schedule WHERE id = ?");
            echo json_encode(['success' => $stmt->execute([$id])]);
            exit;
        }
        
        if ($action == 'delete_schedule_by_date') {
            $date = $_POST['exam_date'];
            $stmt = $conn->prepare("DELETE FROM schedule WHERE exam_date = ?");
            echo json_encode(['success' => $stmt->execute([$date])]);
            exit;
        }

        if ($action == 'save_room') {
            $id = !empty($_POST['id']) ? $_POST['id'] : null;
            $name = $_POST['room_name'] ?? '';
            $capacity = (int)($_POST['capacity'] ?? 0);
            if ($id) { $stmt = $conn->prepare("UPDATE rooms SET room_name=?, capacity=? WHERE id=?"); $success = $stmt->execute([$name, $capacity, $id]); } 
            else { $stmt = $conn->prepare("INSERT INTO rooms (room_name, capacity) VALUES (?, ?)"); $success = $stmt->execute([$name, $capacity]); }
            echo json_encode(['success' => $success]); exit;
        }

        if ($action == 'import_rooms') {
            $data = json_decode($_POST['data'] ?? '[]', true) ?: [];
            // ข้ามห้องที่มีชื่อซ้ำ (ทั้งที่อยู่ในฐานข้อมูลแล้วและซ้ำกันเองในไฟล์)
            $seen = [];
            foreach ($conn->query("SELECT room_name FROM rooms")->fetchAll(PDO::FETCH_COLUMN) as $n) { $seen[mb_strtolower(trim($n))] = true; }
            $stmt = $conn->prepare("INSERT INTO rooms (room_name, capacity) VALUES (?, ?)");
            $count = 0; $skipped = 0;
            $conn->beginTransaction();
            foreach ($data as $row) {
                $name = trim($row['name'] ?? '');
                if ($name === '') continue;
                $key = mb_strtolower($name);
                if (isset($seen[$key])) { $skipped++; continue; }
                $seen[$key] = true;
                $stmt->execute([$name, (int)($row['capacity'] ?? 0)]); $count++;
            }
            $conn->commit();
            echo json_encode(['success' => true, 'count' => $count, 'skipped' => $skipped]); exit;
        }

        if ($action == 'import_exams') {
            $data = json_decode($_POST['data'] ?? '[]', true) ?: [];
            $sem = (int)($_POST['semester'] ?? 1);
            $yr  = (int)($_POST['academic_year'] ?? ((int)date('Y') + 543));
            // ข้ามวิชาซ้ำ: รหัสวิชา + ตอน ในเทอมเดียวกัน
            $seen = [];
            $sel = $conn->prepare("SELECT subject_code, section FROM exams WHERE semester = ? AND academic_year = ?");
            $sel->execute([$sem, $yr]);
            foreach ($sel->fetchAll(PDO::FETCH_ASSOC) as $r) { $seen[trim($r['subject_code']) . '|' . trim($r['section'])] = true; }
            $stmt = $conn->prepare("INSERT INTO exams (subject_code, subject_name, section, department, credits, student_count, semester, academic_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $count = 0; $skipped = 0;
            $conn->beginTransaction();
            foreach ($data as $row) {
                if (empty($row['code']) || empty($row['name'])) continue;
                $code = preg_replace('/^[\'"]+/', '', trim($row['code']));
                $sec = trim($row['section'] ?? '01');
                $key = $code . '|' . $sec;
                if (isset($seen[$key])) { $skipped++; continue; }
                $seen[$key] = true;
                $stmt->execute([$code, trim($row['name']), $sec, trim($row['department'] ?? ''), (int)($row['credits'] ?? 3), (int)($row['student_count'] ?? 0), $sem, $yr]);
                $count++;
            }
            $conn->commit();
            echo json_encode(['success' => true, 'count' => $count, 'skipped' => $skipped]); exit;
        }

        if ($action == 'save_exam') {
            $id = !empty($_POST['id']) ? $_POST['id'] : null;
            $code = $_POST['code'] ?? ''; $name = $_POST['name'] ?? ''; $sec = $_POST['section'] ?? '';
            $cred = (int)($_POST['credits'] ?? 0); $dept = $_POST['department'] ?? '';
            $std_count = (int)($_POST['student_count'] ?? 0);
            $sem = (int)($_POST['semester'] ?? 1);
            $yr  = (int)($_POST['academic_year'] ?? ((int)date('Y') + 543));
            $t1 = (!empty($_POST['t1']) && $_POST['t1'] !== "") ? $_POST['t1'] : null;
            $t2 = (!empty($_POST['t2']) && $_POST['t2'] !== "") ? $_POST['t2'] : null;
            $t3 = (!empty($_POST['t3']) && $_POST['t3'] !== "") ? $_POST['t3'] : null;

            $tlist = array_values(array_filter([$t1, $t2, $t3]));
            if (count($tlist) !== count(array_unique($tlist))) {
                echo json_encode(['success' => false, 'error' => 'บันทึกไม่ได้: เลือกอาจารย์คนเดียวกันซ้ำมากกว่า 1 ช่อง']); exit;
            }

            if ($id) {
                // ห้ามตั้งจำนวนนักศึกษาต่ำกว่าที่จัดลงห้องไปแล้ว
                $chk = $conn->prepare("SELECT COALESCE(SUM(student_count),0) FROM schedule WHERE exam_id = ?");
                $chk->execute([$id]);
                $scheduled = (int)$chk->fetchColumn();
                if ($std_count < $scheduled) {
                    echo json_encode(['success' => false, 'error' => "บันทึกไม่ได้: จัดนักศึกษาลงห้องไปแล้ว $scheduled คน มากกว่าจำนวนที่กรอก ($std_count) กรุณานำวิชาออกจากผังบางห้องก่อน"]); exit;
                }
                $stmt = $conn->prepare("UPDATE exams SET subject_code=?, subject_name=?, section=?, credits=?, department=?, student_count=?, semester=?, academic_year=?, teacher_id=?, teacher_id2=?, teacher_id3=? WHERE id=?");
                $success = $stmt->execute([$code, $name, $sec, $cred, $dept, $std_count, $sem, $yr, $t1, $t2, $t3, $id]);
            } else {
                $stmt = $conn->prepare("INSERT INTO exams (subject_code, subject_name, section, credits, department, student_count, semester, academic_year, teacher_id, teacher_id2, teacher_id3) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
                $success = $stmt->execute([$code, $name, $sec, $cred, $dept, $std_count, $sem, $yr, $t1, $t2, $t3]);
            }
            echo json_encode(['success' => $success]); exit;
        }

        if ($action == 'clone_exams') {
            $ssem = (int)($_POST['source_sem'] ?? 0);
            $syr  = (int)($_POST['source_year'] ?? 0);
            $tsem = (int)($_POST['target_sem'] ?? 0);
            $tyr  = (int)($_POST['target_year'] ?? 0);

            if ($ssem === $tsem && $syr === $tyr) {
                echo json_encode(['success' => false, 'error' => 'ไม่สามารถคัดลอกจากเทอมเดียวกันได้']);
                exit;
            }

            $sel = $conn->prepare("SELECT subject_code, subject_name, section, credits, department FROM exams WHERE semester = ? AND academic_year = ?");
            $sel->execute([$ssem, $syr]);
            $rows = $sel->fetchAll(PDO::FETCH_ASSOC);

            // คัดลอกโดยรีเซ็ตจำนวนนักศึกษาและผู้คุมสอบให้ว่าง
            $ins = $conn->prepare("INSERT INTO exams (subject_code, subject_name, section, credits, department, student_count, semester, academic_year, teacher_id, teacher_id2, teacher_id3) VALUES (?,?,?,?,?,0,?,?,NULL,NULL,NULL)");
            $count = 0;
            foreach ($rows as $r) {
                $ins->execute([$r['subject_code'], $r['subject_name'], $r['section'], $r['credits'], $r['department'], $tsem, $tyr]);
                $count++;
            }
            echo json_encode(['success' => true, 'count' => $count]); exit;
        }

        if ($action == 'save_teacher') {
            $id = !empty($_POST['id']) ? $_POST['id'] : null;
            $pre = $_POST['prefix']; $name = $_POST['name']; $dept = $_POST['department'];
            if ($id) { $stmt = $conn->prepare("UPDATE teachers SET prefix=?, name=?, department=? WHERE id=?"); $success = $stmt->execute([$pre, $name, $dept, $id]); } 
            else { $stmt = $conn->prepare("INSERT INTO teachers (prefix, name, department) VALUES (?,?,?)"); $success = $stmt->execute([$pre, $name, $dept]); }
            echo json_encode(['success' => $success]); exit;
        }

        if ($action == 'save_department') {
            $id = !empty($_POST['id']) ? $_POST['id'] : null; $name = $_POST['dept_name'];
            if ($id) { $stmt = $conn->prepare("UPDATE departments SET dept_name=? WHERE id=?"); $success = $stmt->execute([$name, $id]); } 
            else { $stmt = $conn->prepare("INSERT INTO departments (dept_name) VALUES (?)"); $success = $stmt->execute([$name]); }
            echo json_encode(['success' => $success]); exit;
        }

        if ($action == 'delete_room') { $id = $_POST['id']; $stmt1 = $conn->prepare("DELETE FROM schedule WHERE room_id = ?"); $stmt1->execute([$id]); $stmt2 = $conn->prepare("DELETE FROM rooms WHERE id = ?"); echo json_encode(['success' => $stmt2->execute([$id])]); exit; }
        if ($action == 'delete_teacher') {
            // ล้างชื่ออาจารย์ออกจากตาราง/วิชาก่อน เพื่อไม่ให้มี id ค้าง
            $id = $_POST['id'];
            $conn->beginTransaction();
            foreach (['schedule', 'exams'] as $tbl) {
                foreach (['teacher_id', 'teacher_id2', 'teacher_id3'] as $col) {
                    $conn->prepare("UPDATE $tbl SET $col = NULL WHERE $col = ?")->execute([$id]);
                }
            }
            $conn->prepare("DELETE FROM teachers WHERE id = ?")->execute([$id]);
            $conn->commit();
            echo json_encode(['success' => true]); exit;
        }
        if ($action == 'delete_department') { $id = $_POST['id']; $stmt = $conn->prepare("DELETE FROM departments WHERE id = ?"); echo json_encode(['success' => $stmt->execute([$id])]); exit; }
        if ($action == 'delete_exam') { $id = $_POST['id']; $stmt1 = $conn->prepare("DELETE FROM schedule WHERE exam_id = ?"); $stmt1->execute([$id]); $stmt2 = $conn->prepare("DELETE FROM exams WHERE id = ?"); echo json_encode(['success' => $stmt2->execute([$id])]); exit; }

        if ($action == 'update_duration') {
            $id = $_POST['id']; $delta = (int)$_POST['delta'];
            $conn->beginTransaction();
            try {
                $stmt = $conn->prepare("SELECT * FROM schedule WHERE id = ?"); 
                $stmt->execute([$id]); 
                $current = $stmt->fetch(PDO::FETCH_ASSOC);
                
                if (!$current) { throw new Exception("ไม่พบรายการนี้ในตาราง"); }
                $new_duration = max(1, $current['duration_hours'] + $delta);

                if ($delta > 0) {
                    $req_start_h = hour_of($current['start_time']);
                    $req_end_h = $req_start_h + $new_duration;

                    if ($req_end_h > GRID_END_HOUR) {
                        throw new Exception("เพิ่มเวลาไม่ได้: จะเกินเวลา 20:00");
                    }

                    // ชั่วโมงที่ต่อออกไปต้องมีที่นั่งพอ
                    $stmtR = $conn->prepare("SELECT capacity FROM rooms WHERE id = ?");
                    $stmtR->execute([$current['room_id']]);
                    $capacity = (int)$stmtR->fetchColumn();
                    $old_end_h = $req_start_h + (int)$current['duration_hours'];
                    $usage = room_peak_usage($conn, $current['room_id'], $current['exam_date'], $old_end_h, $req_end_h, $id);
                    if ($usage + (int)$current['student_count'] > $capacity) {
                        throw new Exception("เพิ่มเวลาไม่ได้: ห้องที่นั่งไม่พอในช่วงที่ต่อเวลา (ความจุ: $capacity, ใช้ไป: $usage)");
                    }

                    foreach (array_filter([$current['teacher_id'], $current['teacher_id2'], $current['teacher_id3']]) as $p_id) {
                        $t_name = teacher_conflict($conn, $p_id, $current['exam_date'], $current['room_id'], $req_start_h, $req_end_h, $id);
                        if ($t_name) throw new Exception("เพิ่มเวลาไม่ได้: อาจารย์ {$t_name} ติดคุมสอบอื่นในช่วงเวลานั้น");
                    }
                }

                $stmt = $conn->prepare("UPDATE schedule SET duration_hours = ? WHERE id = ?"); 
                $stmt->execute([$new_duration, $id]);
                $conn->commit();
                echo json_encode(['success' => true]); 
            } catch (PDOException $e) {
                $conn->rollBack();
                error_log("update_duration DB error: " . $e->getMessage());
                echo json_encode(['success' => false, 'error' => 'เกิดข้อผิดพลาดกับฐานข้อมูล กรุณาลองใหม่']);
            } catch (Exception $e) {
                $conn->rollBack();
                echo json_encode(['success' => false, 'error' => $e->getMessage()]);
            }
            exit;
        }

    } catch (PDOException $e) {
        error_log("API DB error [" . ($action ?? '?') . "]: " . $e->getMessage());
        echo json_encode(['success' => false, 'error' => 'เกิดข้อผิดพลาดกับฐานข้อมูล กรุณาลองใหม่']);
        exit;
    } catch (Exception $e) {
        // ข้อความที่แอปตั้งใจ throw เอง (เช่น เงื่อนไขทางธุรกิจ) แสดงให้ผู้ใช้เห็นได้
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        exit;
    }
}
?>