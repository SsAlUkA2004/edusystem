<?php
/**
 * ตัวเชื่อมต่อระบบทะเบียน (REG Connector)
 * - action=status          : ดูสถานะการตั้งค่า
 * - action=test            : ทดสอบการเชื่อมต่อ
 * - action=fetch_courses   : ดึงรายวิชาของเทอม (?semester=1&year=2569) แปลงเป็นรูปแบบเดียวกับ import_exams
 * การบันทึกลงฐานข้อมูลใช้ api.php?action=import_exams เดิม (ข้ามวิชาซ้ำให้อัตโนมัติ)
 */
require_once 'auth.php';
require_login_api();
header('Content-Type: application/json; charset=utf-8');

$cfg = require __DIR__ . '/config/reg_config.php';
$action = $_GET['action'] ?? 'status';

function reg_out($arr) { echo json_encode($arr, JSON_UNESCAPED_UNICODE); exit; }

/** อ่านค่าฟิลด์ซ้อนด้วย path แบบ a.b.c */
function reg_get($arr, $path) {
    if ($path === '' || $path === null) return $arr;
    foreach (explode('.', $path) as $k) {
        if (!is_array($arr) || !array_key_exists($k, $arr)) return null;
        $arr = $arr[$k];
    }
    return $arr;
}

/** เรียก REG API จริง */
function reg_request($cfg, $endpointKey, $vars = []) {
    if (empty($cfg['base_url'])) throw new Exception('ยังไม่ได้ตั้งค่า base_url ใน config/reg_config.php');
    if (!function_exists('curl_init')) throw new Exception('เซิร์ฟเวอร์ไม่ได้เปิดใช้ PHP cURL');
    $path = $cfg['endpoints'][$endpointKey] ?? '';
    foreach ($vars as $k => $v) $path = str_replace('{' . $k . '}', rawurlencode($v), $path);
    $url = rtrim($cfg['base_url'], '/') . $path;

    $headers = ['Accept: application/json'];
    $a = $cfg['auth'];
    $ch = curl_init($url);
    switch ($a['type']) {
        case 'bearer':         $headers[] = 'Authorization: Bearer ' . $a['token']; break;
        case 'api_key_header': $headers[] = $a['header'] . ': ' . $a['token']; break;
        case 'basic':          curl_setopt($ch, CURLOPT_USERPWD, $a['username'] . ':' . $a['password']); break;
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => (int)$cfg['timeout'],
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_SSL_VERIFYPEER => (bool)$cfg['verify_ssl'],
    ]);
    $body = curl_exec($ch);
    $err = curl_error($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false) throw new Exception('เชื่อมต่อ REG ไม่ได้: ' . $err);
    if ($code >= 400) throw new Exception("REG ตอบกลับ HTTP $code");
    $json = json_decode($body, true);
    if ($json === null) throw new Exception('ข้อมูลจาก REG ไม่ใช่ JSON');
    return $json;
}

/** ข้อมูลตัวอย่างระหว่างรอ API จริง (รูปแบบเดียวกับ field_map เริ่มต้น) */
function reg_mock_courses() {
    return ['data' => [
        ['course_code' => 'MOCK101', 'course_name' => '[ตัวอย่าง] การเขียนโปรแกรมเบื้องต้น', 'section' => '01', 'credit' => 3, 'department_name' => '', 'enrolled' => 45],
        ['course_code' => 'MOCK101', 'course_name' => '[ตัวอย่าง] การเขียนโปรแกรมเบื้องต้น', 'section' => '02', 'credit' => 3, 'department_name' => '', 'enrolled' => 38],
        ['course_code' => 'MOCK205', 'course_name' => '[ตัวอย่าง] โครงสร้างข้อมูล', 'section' => '01', 'credit' => 3, 'department_name' => '', 'enrolled' => 60],
        ['course_code' => 'MOCK310', 'course_name' => '[ตัวอย่าง] ฐานข้อมูล', 'section' => '01', 'credit' => 3, 'department_name' => '', 'enrolled' => 52],
    ]];
}

/** แปลงข้อมูล REG -> รูปแบบที่ import_exams รับ */
function reg_normalize($cfg, $json) {
    $list = reg_get($json, $cfg['list_path']);
    if (!is_array($list)) throw new Exception("ไม่พบรายการรายวิชาที่ list_path = '{$cfg['list_path']}'");
    $m = $cfg['field_map'];
    $rows = [];
    foreach ($list as $item) {
        $code = trim((string)reg_get($item, $m['code']));
        $name = trim((string)reg_get($item, $m['name']));
        if ($code === '' || $name === '') continue;
        $sec = trim((string)reg_get($item, $m['section']));
        $rows[] = [
            'code' => $code,
            'name' => $name,
            'section' => $sec === '' ? '01' : str_pad($sec, 2, '0', STR_PAD_LEFT),
            'credits' => (int)(reg_get($item, $m['credits']) ?? 3) ?: 3,
            'department' => trim((string)reg_get($item, $m['department'])),
            'student_count' => (int)reg_get($item, $m['student_count']),
        ];
    }
    return $rows;
}

try {
    $mode = $cfg['mode'];
    if ($action === 'status') {
        reg_out(['success' => true, 'mode' => $mode, 'configured' => !empty($cfg['base_url'])]);
    }
    if ($mode === 'off') reg_out(['success' => false, 'error' => 'การเชื่อมต่อ REG ถูกปิดใช้งาน']);

    if ($action === 'test') {
        if ($mode === 'mock') reg_out(['success' => true, 'message' => 'โหมดทดสอบ (mock) พร้อมใช้งาน — ยังไม่ได้เชื่อมต่อ REG จริง']);
        reg_request($cfg, 'ping');
        reg_out(['success' => true, 'message' => 'เชื่อมต่อ REG สำเร็จ']);
    }

    if ($action === 'fetch_courses') {
        $sem = (int)($_GET['semester'] ?? 1);
        $yr  = (int)($_GET['year'] ?? ((int)date('Y') + 543));
        $json = $mode === 'mock' ? reg_mock_courses() : reg_request($cfg, 'courses', ['semester' => $sem, 'year' => $yr]);
        reg_out(['success' => true, 'mode' => $mode, 'rows' => reg_normalize($cfg, $json)]);
    }

    reg_out(['success' => false, 'error' => 'ไม่รู้จัก action']);
} catch (Exception $e) {
    error_log('REG connector error: ' . $e->getMessage());
    reg_out(['success' => false, 'error' => $e->getMessage()]);
}
