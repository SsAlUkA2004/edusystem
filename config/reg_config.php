<?php
/**
 * ตั้งค่าการเชื่อมต่อระบบทะเบียน (REG) ของมหาวิทยาลัย
 * ------------------------------------------------------------
 * ตอนนี้ยังไม่ได้รับ API จากมหาวิทยาลัย จึงตั้ง mode = 'mock' (ข้อมูลตัวอย่าง)
 * เมื่อได้รับ API แล้ว ให้แก้เฉพาะไฟล์นี้:
 *   1) เปลี่ยน mode เป็น 'live'
 *   2) ใส่ base_url / auth ตามที่ฝ่ายทะเบียนให้มา
 *   3) แก้ endpoints และ field_map ให้ตรงกับชื่อฟิลด์จริงใน JSON ที่ API ส่งกลับ
 * ห้ามนำไฟล์นี้ (ที่มี key จริง) ขึ้น git หรือแชร์ต่อ
 */
return [
    // 'mock' = ใช้ข้อมูลตัวอย่าง, 'live' = เรียก API จริง, 'off' = ปิดใช้งาน
    'mode' => 'mock',

    'base_url' => '',            // เช่น https://reg.example.ac.th/api/v1
    'timeout'  => 20,            // วินาที
    'verify_ssl' => true,

    // รูปแบบการยืนยันตัวตน: 'none' | 'bearer' | 'api_key_header' | 'basic'
    'auth' => [
        'type'     => 'none',
        'token'    => '',        // ใช้กับ bearer / api_key_header
        'header'   => 'X-API-Key', // ชื่อ header เมื่อ type = api_key_header
        'username' => '',        // ใช้กับ basic
        'password' => '',
    ],

    // path ของ endpoint (ต่อท้าย base_url) — {semester} และ {year} จะถูกแทนค่าอัตโนมัติ
    'endpoints' => [
        'courses' => '/courses?semester={semester}&year={year}',
        'ping'    => '/ping',
    ],

    // ถ้าข้อมูลรายวิชาอยู่ใน key ย่อยของ JSON เช่น {"data": {"items": [...]}} ให้ใส่ 'data.items'
    'list_path' => 'data',

    // จับคู่ฟิลด์: ฝั่งซ้าย = ฟิลด์ในระบบเรา, ฝั่งขวา = ชื่อฟิลด์ใน JSON ของ REG (ใช้ . สำหรับฟิลด์ซ้อน)
    'field_map' => [
        'code'          => 'course_code',
        'name'          => 'course_name',
        'section'       => 'section',
        'credits'       => 'credit',
        'department'    => 'department_name',
        'student_count' => 'enrolled',
    ],
];
