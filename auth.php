<?php
/**
 * auth.php — ระบบยืนยันตัวตน (Session) + ป้องกัน CSRF
 * ------------------------------------------------------------------
 * วิธีตั้งค่ารหัสผ่าน (สำคัญมาก ทำก่อนใช้งานจริง):
 *   1. เปลี่ยน ADMIN_USERNAME ตามต้องการ
 *   2. สร้าง hash รหัสผ่านใหม่ด้วยคำสั่ง PHP:
 *        php -r "echo password_hash('รหัสผ่านที่ต้องการ', PASSWORD_DEFAULT), PHP_EOL;"
 *      แล้วนำค่าที่ได้มาใส่ใน ADMIN_PASSWORD_HASH
 *   3. ค่าเริ่มต้นด้านล่างคือรหัส "admin123" — ห้ามใช้ค่านี้บนเครื่องจริงเด็ดขาด
 *
 * ถ้าระบบนี้อยู่หลังการป้องกันอื่นแล้ว (เช่น VPN/อินทราเน็ตปิด) และไม่ต้องการ
 * หน้าล็อกอิน ให้ตั้ง AUTH_ENABLED เป็น false
 */

define('AUTH_ENABLED', true);
define('ADMIN_USERNAME', 'admin');
// hash ของรหัส "admin123" — โปรดเปลี่ยนก่อนใช้งานจริง
define('ADMIN_PASSWORD_HASH', '$2b$10$9qwkSSWe9Zpp/ryzEnp.5uwhW7mNDYm1QhoDeVhv6lPzmGJwweSHy');

// เริ่ม session อย่างปลอดภัย
if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        // ถ้าใช้ HTTPS ให้เปิดบรรทัดนี้: 'secure' => true,
    ]);
    session_start();
}

/** ผู้ใช้ล็อกอินอยู่หรือไม่ */
function is_logged_in() {
    return !empty($_SESSION['logged_in']);
}

/** ตรวจสอบ username/password ที่ส่งเข้ามา */
/** ยังใช้รหัสผ่านเริ่มต้น admin123 อยู่หรือไม่ */
function using_default_password() {
    return password_verify('admin123', ADMIN_PASSWORD_HASH);
}

/** คำขอมาจากเครื่องเซิร์ฟเวอร์เอง (localhost) หรือไม่ */
function is_local_request() {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    return in_array($ip, ['127.0.0.1', '::1'], true);
}

function attempt_login($username, $password) {
    // รหัสผ่านเริ่มต้นใช้ได้เฉพาะจากเครื่องเซิร์ฟเวอร์เอง จนกว่าจะเปลี่ยน hash ใน auth.php
    if (using_default_password() && !is_local_request()) return false;
    if ($username === ADMIN_USERNAME && password_verify($password, ADMIN_PASSWORD_HASH)) {
        session_regenerate_id(true); // กัน session fixation
        $_SESSION['logged_in'] = true;
        $_SESSION['username']  = $username;
        return true;
    }
    return false;
}

function logout() {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

/** สำหรับหน้าเว็บ (index.php): ถ้ายังไม่ล็อกอินให้ส่งไปหน้า login */
function require_login_html() {
    if (!AUTH_ENABLED) return;
    if (!is_logged_in()) {
        header('Location: login.php');
        exit;
    }
}

/** สำหรับ API (api.php): ถ้ายังไม่ล็อกอินให้ตอบ 401 เป็น JSON */
function require_login_api() {
    if (!AUTH_ENABLED) return;
    if (!is_logged_in()) {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'กรุณาเข้าสู่ระบบใหม่ (เซสชันหมดอายุ)', 'auth' => false]);
        exit;
    }
}

/**
 * ป้องกัน CSRF ด้วยการตรวจ Origin/Referer สำหรับคำขอที่เปลี่ยนแปลงข้อมูล (POST)
 * - ถ้ามี Origin/Referer ต้องตรงกับโฮสต์ของเซิร์ฟเวอร์
 * - ใช้ร่วมกับ SameSite=Lax ของ cookie เป็นการป้องกันสองชั้น
 */
function check_origin() {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') return;

    $host = $_SERVER['HTTP_HOST'] ?? '';
    $source = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');

    // ถ้าไม่มี Origin/Referer เลย (บางการตั้งค่าตัดทิ้ง) ให้ผ่าน เพราะมี session+SameSite คุมอยู่
    if ($source === '') return;

    $srcHost = parse_url($source, PHP_URL_HOST);
    if ($srcHost === null || strcasecmp($srcHost, parse_url('http://' . $host, PHP_URL_HOST)) !== 0) {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'คำขอถูกปฏิเสธ (ตรวจพบ cross-site request)']);
        exit;
    }
}
