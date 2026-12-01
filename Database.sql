CREATE DATABASE IF NOT EXISTS Education_Examination_Systems;
USE Education_Examination_Systems;

-- 1. ตารางข้อมูลอาจารย์
CREATE TABLE IF NOT EXISTS teachers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    prefix VARCHAR(20),
    name VARCHAR(255),
    department VARCHAR(100)
);

-- 2. ตารางห้องสอบ (มี capacity สำหรับความจุห้อง)
CREATE TABLE IF NOT EXISTS rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    room_name VARCHAR(50),
    capacity INT DEFAULT 0
);

-- 3. ตารางข้อมูลวิชาที่สอบ
CREATE TABLE IF NOT EXISTS exams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    subject_code VARCHAR(20),
    subject_name VARCHAR(255),
    section VARCHAR(10),
    credits INT,
    department VARCHAR(100),
    teacher_id INT,
    teacher_id2 INT NULL,
    teacher_id3 INT NULL,
    student_count INT DEFAULT 0, -- เพิ่มคอลัมน์นี้สำหรับเก็บจำนวนนักศึกษาที่ลงทะเบียน
    FOREIGN KEY (teacher_id) REFERENCES teachers(id)
);

-- 4. ตารางการจัดตารางสอบ
CREATE TABLE IF NOT EXISTS schedule (
    id INT AUTO_INCREMENT PRIMARY KEY,
    exam_id INT,
    room_id INT,
    start_time TIME,
    duration_hours INT,
    exam_date DATE,
    FOREIGN KEY (exam_id) REFERENCES exams(id),
    FOREIGN KEY (room_id) REFERENCES rooms(id)
);

-- 5. ตารางสาขาวิชา
CREATE TABLE IF NOT EXISTS departments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dept_name VARCHAR(255) NOT NULL
);

-- สร้าง Index เพื่อความเร็วในการค้นหา
CREATE INDEX IF NOT EXISTS idx_exam_date ON schedule(exam_date);