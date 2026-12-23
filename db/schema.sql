-- GymTrack tables. backend/seed.js creates the database and runs this file.
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(100) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('owner','receptionist','trainer','customer','cleaner') NOT NULL DEFAULT 'customer',
  is_active TINYINT(1) NOT NULL DEFAULT 1,   -- 0 = deactivated: cannot log in, hidden from booking lists, all records are kept
  trial_ends DATE NULL      -- customers: free gym trial runs until this date; without a membership they are locked after it
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id INT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20),
  address VARCHAR(200),
  emergency_contact VARCHAR(100),
  date_of_birth DATE,
  height_cm DECIMAL(5,1),            -- customers
  weight_kg DECIMAL(5,1),            -- customers
  target_weight_kg DECIMAL(5,1),     -- customers
  specialization VARCHAR(100),       -- trainers
  experience_years DECIMAL(3,1),     -- trainers
  pt_charge DECIMAL(8,2),            -- trainers: Personal Training price per month
  bio VARCHAR(300),                  -- trainers: short intro shown to customers
  photo MEDIUMTEXT,                  -- profile picture as a small JPEG data URL (resized in the browser)
  monthly_salary DECIMAL(10,2),      -- staff: monthly compensation (only the owner sets it)
  joined_on DATE NOT NULL DEFAULT (CURRENT_DATE),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- One current membership per customer.
CREATE TABLE IF NOT EXISTS memberships (
  user_id INT PRIMARY KEY,
  plan_name ENUM('Monthly','Quarterly','Half-yearly','Yearly') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Every money movement. user_id is the customer (membership, pt) or the staff member (salary).
-- Customers pay through the payment gateway; the owner pays salaries through it.
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  kind ENUM('salary','membership','pt') NOT NULL,
  period CHAR(7) NOT NULL,                       -- e.g. 2026-10
  description VARCHAR(120) NOT NULL DEFAULT '',
  amount DECIMAL(10,2) NOT NULL,
  status ENUM('paid','pending','declined') NOT NULL DEFAULT 'pending',   -- cash payments stay pending until the front desk confirms
  method VARCHAR(30) NULL,                       -- UPI, Card, Netbanking, Cash, Bank transfer
  reference VARCHAR(40) NULL,                    -- gateway transaction id
  plan_id INT NULL,                              -- the Personal Training booking a 'pt' payment is for
  plan_name VARCHAR(20) NULL,                    -- membership payments: the plan, so a cash payment can start it once confirmed
  confirmed_by INT NULL,                         -- owner or receptionist who confirmed or declined a cash payment
  paid_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_kind (user_id, kind, period),
  INDEX idx_plan (plan_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (confirmed_by) REFERENCES users(id) ON DELETE SET NULL
);

-- A Personal Training booking is monthly: one trainer, one daily time slot, a start date and the weekdays chosen.
-- It runs for one month from the start date, and one row per day is created in pt_sessions.
CREATE TABLE IF NOT EXISTS pt_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer_id INT NOT NULL,
  trainer_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  weekdays VARCHAR(20) NOT NULL,                 -- ISO weekdays, e.g. '1,2,3,4,5,6' (1 = Monday ... 7 = Sunday)
  fee DECIMAL(10,2) NOT NULL DEFAULT 0,          -- the trainer's monthly charge when it was booked
  paid TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('active','cancelled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_plan_customer (customer_id, status),
  INDEX idx_plan_trainer (trainer_id, status),
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS pt_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  trainer_id INT NOT NULL,
  customer_id INT NOT NULL,
  plan_id INT NULL,                              -- the monthly booking this session belongs to (NULL for free trial sessions)
  session_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_trial TINYINT(1) NOT NULL DEFAULT 0,        -- part of the customer's free 2-day trial
  status ENUM('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
  FOREIGN KEY (trainer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES pt_plans(id) ON DELETE CASCADE,
  INDEX idx_trainer_day (trainer_id, session_date),
  INDEX idx_customer_day (customer_id, session_date)
);

-- Trainer asks to move a PT session; the customer approves or declines.
CREATE TABLE IF NOT EXISTS reschedule_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  new_date DATE NOT NULL,
  new_start_time TIME NOT NULL,
  new_end_time TIME NOT NULL,
  message VARCHAR(200) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES pt_sessions(id) ON DELETE CASCADE
);

-- Staff leave. Receptionist/owner approve trainer and cleaner leave; owner approves receptionist leave.
CREATE TABLE IF NOT EXISTS leave_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  message VARCHAR(300) NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  decided_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Help & Support tickets. Everyone except the owner can raise one; owner and receptionist answer and resolve.
-- owner_only tickets (salary issues, anything raised by the receptionist, or marked by the person) are hidden from the receptionist.
CREATE TABLE IF NOT EXISTS tickets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  created_by INT NOT NULL,
  type ENUM('equipment','staff','payment','salary','other') NOT NULL,
  subject VARCHAR(120) NOT NULL,
  status ENUM('open','in_progress','resolved') NOT NULL DEFAULT 'open',
  owner_only TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_creator (created_by),
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);

-- The conversation on a ticket. The first message is the description the person wrote.
CREATE TABLE IF NOT EXISTS ticket_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_id INT NOT NULL,
  author_id INT NULL,
  body VARCHAR(1000) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ticket (ticket_id),
  FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
  FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
);

-- Gym inventory. "Available" = quantity minus units on open maintenance tasks.
CREATE TABLE IF NOT EXISTS equipment (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  category ENUM('Machine','Bar','Plates','Rope','Weights','Bench','Accessory') NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  notes VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS maintenance_tasks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  equipment_id INT NOT NULL,
  units INT UNSIGNED NOT NULL DEFAULT 1,
  issue VARCHAR(200) NOT NULL,
  status ENUM('open','done') NOT NULL DEFAULT 'open',
  reported_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  FOREIGN KEY (equipment_id) REFERENCES equipment(id) ON DELETE CASCADE,
  FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL
);

-- New equipment to buy. When marked received, the stock is added to equipment.
CREATE TABLE IF NOT EXISTS equipment_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category ENUM('Machine','Bar','Plates','Rope','Weights','Bench','Accessory') NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  note VARCHAR(200),
  status ENUM('requested','ordered','received') NOT NULL DEFAULT 'requested',
  requested_by INT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL
);
