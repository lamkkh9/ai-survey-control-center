-- Schema tham khảo PostgreSQL cho API hiện tại.
-- Runtime mặc định vẫn dùng SQLite trong app/database.py; khi triển khai PostgreSQL
-- cần chạy migration tương đương thay vì gọi create_all() trên production.

CREATE TYPE device_status_enum AS ENUM ('ACTIVE', 'IDLE', 'OFFLINE');
CREATE TYPE account_status_enum AS ENUM ('LIVE', 'LIMIT', 'DIE');
CREATE TYPE video_status_enum AS ENUM ('PROCESSING', 'COMPLETED');

-- 1. Bảng Devices
CREATE TABLE devices (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(100) UNIQUE NOT NULL,
    device_name VARCHAR(150) NOT NULL,
    status device_status_enum DEFAULT 'IDLE',
    battery INT DEFAULT 100 CHECK (battery >= 0 AND battery <= 100),
    ip_address VARCHAR(45),
    last_active_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Bảng Settings
CREATE TABLE settings (
    id SERIAL PRIMARY KEY,
    setting_name VARCHAR(100) NOT NULL,
    open_link_delay INT NOT NULL CHECK (open_link_delay > 0),
    video_load_delay INT NOT NULL CHECK (video_load_delay > 0),
    watch_time_min INT NOT NULL CHECK (watch_time_min > 0),
    watch_time_max INT NOT NULL CHECK (watch_time_max >= watch_time_min),
    views_before_rest INT NOT NULL CHECK (views_before_rest > 0),
    rest_time_minutes INT NOT NULL CHECK (rest_time_minutes > 0),
    max_views_per_video INT NOT NULL CHECK (max_views_per_video > 0)
);

-- 3. Bảng TikTok Accounts
CREATE TABLE tiktok_accounts (
    id SERIAL PRIMARY KEY,
    username VARCHAR(100) NOT NULL,
    password VARCHAR(255) NOT NULL,
    status account_status_enum DEFAULT 'LIVE',
    device_id INT REFERENCES devices(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Bảng accounts đang được dashboard/API sử dụng (khác với bảng tiktok_accounts
-- tương thích cũ ở trên).
CREATE TABLE accounts (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) UNIQUE NOT NULL,
    password TEXT,
    two_fa TEXT,
    assigned_device VARCHAR(255),
    status VARCHAR(50) DEFAULT 'LIVE',
    last_active TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Bảng Videos
CREATE TABLE videos (
    id SERIAL PRIMARY KEY,
    video_id VARCHAR(100) NOT NULL,
    url TEXT NOT NULL,
    target_views INT NOT NULL CHECK (target_views > 0),
    current_views INT DEFAULT 0 CHECK (current_views >= 0),
    setting_id INT REFERENCES settings(id) ON DELETE SET NULL,
    status video_status_enum DEFAULT 'PROCESSING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- 5. Bảng Daily Views Log
CREATE TABLE daily_views_log (
    id SERIAL PRIMARY KEY,
    log_date DATE UNIQUE NOT NULL DEFAULT CURRENT_DATE,
    total_views INT DEFAULT 0 CHECK (total_views >= 0)
);

-- Khởi tạo Index tối ưu cho các trường thường xuyên truy vấn
CREATE INDEX idx_devices_device_id ON devices(device_id);
CREATE INDEX idx_devices_status ON devices(status);
CREATE INDEX idx_accounts_device_id ON tiktok_accounts(device_id);
CREATE INDEX idx_accounts_status ON tiktok_accounts(status);
CREATE INDEX idx_active_accounts_username ON accounts(username);
CREATE INDEX idx_active_accounts_status ON accounts(status);
CREATE INDEX idx_videos_status ON videos(status);
CREATE INDEX idx_daily_views_date ON daily_views_log(log_date);

CREATE TABLE view_logs (
    id SERIAL PRIMARY KEY,
    video_id VARCHAR(100) NOT NULL,
    views INT NOT NULL DEFAULT 0 CHECK (views >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_view_logs_video_time ON view_logs(video_id, created_at);

CREATE TABLE scenarios (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    document TEXT NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
