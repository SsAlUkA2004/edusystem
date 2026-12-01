<?php
require_once 'auth.php';

if (!AUTH_ENABLED) { header('Location: index.php'); exit; }
if (is_logged_in()) { header('Location: index.php'); exit; }

$error = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    check_origin();
    $u = $_POST['username'] ?? '';
    $p = $_POST['password'] ?? '';
    if (attempt_login($u, $p)) {
        header('Location: index.php');
        exit;
    }
    $error = (using_default_password() && !is_local_request())
        ? 'ระบบยังใช้รหัสผ่านเริ่มต้น จึงเข้าสู่ระบบได้เฉพาะจากเครื่องเซิร์ฟเวอร์ กรุณาเปลี่ยนรหัสผ่านใน auth.php'
        : 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
}

$usingDefault = using_default_password();
?>
<!DOCTYPE html>
<html lang="th">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>เข้าสู่ระบบ - ระบบจัดตารางสอบ</title>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-100 min-h-screen flex items-center justify-center p-4 font-sans">
    <div class="bg-white w-full max-w-sm rounded-3xl shadow-xl border border-slate-200 p-8">
        <h1 class="text-2xl font-black text-blue-700 mb-1 text-center">ระบบจัดตารางสอบ</h1>
        <p class="text-sm text-slate-400 text-center mb-6">กรุณาเข้าสู่ระบบเพื่อใช้งาน</p>

        <?php if ($error): ?>
            <div class="bg-red-50 text-red-600 text-sm font-bold rounded-xl p-3 mb-4 border border-red-100 text-center">
                <?php echo htmlspecialchars($error, ENT_QUOTES, 'UTF-8'); ?>
            </div>
        <?php endif; ?>

        <?php if ($usingDefault): ?>
            <div class="bg-amber-50 text-amber-700 text-xs rounded-xl p-3 mb-4 border border-amber-200">
                ⚠️ ยังใช้รหัสผ่านเริ่มต้น (admin / admin123) โปรดเปลี่ยนใน <b>auth.php</b> ก่อนใช้งานจริง
            </div>
        <?php endif; ?>

        <form method="POST" class="space-y-4">
            <div>
                <label class="text-[10px] font-bold text-slate-400 uppercase ml-1">ชื่อผู้ใช้</label>
                <input name="username" autocomplete="username" required
                       class="w-full border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-blue-500">
            </div>
            <div>
                <label class="text-[10px] font-bold text-slate-400 uppercase ml-1">รหัสผ่าน</label>
                <input name="password" type="password" autocomplete="current-password" required
                       class="w-full border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-blue-500">
            </div>
            <button type="submit" class="w-full bg-blue-600 text-white py-3.5 rounded-2xl font-bold shadow-lg shadow-blue-100 hover:bg-blue-700 transition-all">
                เข้าสู่ระบบ
            </button>
        </form>
    </div>
</body>
</html>
