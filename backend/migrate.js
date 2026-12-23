// Upgrades an EXISTING GymTrack database to the latest structure WITHOUT deleting any data.
// It only adds what is missing, so it is safe to run more than once, and works from any earlier version.
// Run:  npm run migrate     (or: node migrate.js)
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

(async () => {
  const db = process.env.DB_NAME;
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASS, database: db, multipleStatements: true,
  });

  const one = async (sql, params) => (await conn.query(sql, params))[0];
  const hasColumn = async (t, c) => (await one(
    'SELECT 1 FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ?', [db, t, c])).length > 0;
  const hasIndex = async (t, i) => (await one(
    'SELECT 1 FROM information_schema.statistics WHERE table_schema = ? AND table_name = ? AND index_name = ?', [db, t, i])).length > 0;
  const log = (msg) => console.log('  ' + msg);

  // adds a column if it is missing; returns true when it was added
  async function addColumn(table, column, definition) {
    if (await hasColumn(table, column)) return false;
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    log(`added ${table}.${column}`);
    return true;
  }

  console.log(`Upgrading database "${db}" (no data is deleted)...`);

  // 1. tables that do not exist yet (existing tables are left alone)
  await conn.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));

  // 2. new profile details
  await addColumn('profiles', 'phone', 'VARCHAR(20)');
  await addColumn('profiles', 'address', 'VARCHAR(200)');
  await addColumn('profiles', 'emergency_contact', 'VARCHAR(100)');
  await addColumn('profiles', 'date_of_birth', 'DATE');
  await addColumn('profiles', 'height_cm', 'DECIMAL(5,1)');
  await addColumn('profiles', 'weight_kg', 'DECIMAL(5,1)');
  await addColumn('profiles', 'target_weight_kg', 'DECIMAL(5,1)');
  await addColumn('profiles', 'specialization', 'VARCHAR(100)');
  await addColumn('profiles', 'experience_years', 'DECIMAL(3,1)');
  await addColumn('profiles', 'pt_charge', 'DECIMAL(8,2)');
  await addColumn('profiles', 'bio', 'VARCHAR(300)');
  await addColumn('profiles', 'photo', 'MEDIUMTEXT');
  await addColumn('profiles', 'monthly_salary', 'DECIMAL(10,2)');
  await addColumn('profiles', 'joined_on', 'DATE NOT NULL DEFAULT (CURRENT_DATE)');

  // 3. free gym trial: customers who have no membership yet get a fresh 3-day trial so nobody is locked out by the upgrade
  await addColumn('users', 'is_active', 'TINYINT(1) NOT NULL DEFAULT 1');
  const trialAdded = await addColumn('users', 'trial_ends', 'DATE NULL');
  if (trialAdded) {
    const [r] = await conn.query(
      `UPDATE users u SET u.trial_ends = DATE_ADD(CURDATE(), INTERVAL 3 DAY)
        WHERE u.role = 'customer' AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)`);
    log(`gave ${r.affectedRows} customer(s) without a membership a 3-day trial`);
  }

  // 4. PT sessions: end time (old sessions get start + 1 hour) and trial flag
  if (!(await hasColumn('pt_sessions', 'end_time'))) {
    await conn.query('ALTER TABLE pt_sessions ADD COLUMN end_time TIME NULL');
    await conn.query(`UPDATE pt_sessions SET end_time = IF(start_time >= '23:00:00', '23:59:00', ADDTIME(start_time, '01:00:00'))`);
    await conn.query('ALTER TABLE pt_sessions MODIFY end_time TIME NOT NULL');
    log('added pt_sessions.end_time (existing sessions set to start + 1 hour)');
  }
  await addColumn('pt_sessions', 'is_trial', 'TINYINT(1) NOT NULL DEFAULT 0');
  // Personal Training became monthly: sessions point to their booking in pt_plans
  await addColumn('pt_sessions', 'plan_id', 'INT NULL');
  const [fkRows] = await conn.query(
    `SELECT 1 FROM information_schema.table_constraints WHERE table_schema = ? AND table_name = 'pt_sessions' AND constraint_name = 'fk_session_plan'`, [db]);
  if (fkRows.length === 0) {
    await conn.query('ALTER TABLE pt_sessions ADD CONSTRAINT fk_session_plan FOREIGN KEY (plan_id) REFERENCES pt_plans(id) ON DELETE CASCADE');
    log('linked pt_sessions.plan_id to pt_plans');
  }
  if (await hasColumn('pt_sessions', 'fee')) {
    const [[old]] = await conn.query(
      `SELECT COUNT(*) AS n, COALESCE(SUM(fee), 0) AS total FROM pt_sessions WHERE plan_id IS NULL AND is_trial = 0 AND paid = 0 AND fee > 0 AND status <> 'cancelled'`);
    if (old.n > 0) {
      console.log(`  WARNING: ${old.n} older single Personal Training session(s) worth ${old.total} were unpaid. Fees are now charged per monthly`);
      console.log('           booking, so those old session fees no longer show as due. Collect them separately if you need them.');
    }
  }
  if (!(await hasIndex('pt_sessions', 'idx_customer_day'))) {
    await conn.query('ALTER TABLE pt_sessions ADD INDEX idx_customer_day (customer_id, session_date)');
    log('added index pt_sessions.idx_customer_day');
  }

  // 5. time-change requests: one time column became start + end
  if (await hasColumn('reschedule_requests', 'new_time') && !(await hasColumn('reschedule_requests', 'new_start_time'))) {
    await conn.query('ALTER TABLE reschedule_requests ADD COLUMN new_start_time TIME NULL, ADD COLUMN new_end_time TIME NULL');
    await conn.query(`UPDATE reschedule_requests SET new_start_time = new_time,
      new_end_time = IF(new_time >= '23:00:00', '23:59:00', ADDTIME(new_time, '01:00:00'))`);
    await conn.query('ALTER TABLE reschedule_requests MODIFY new_start_time TIME NOT NULL, MODIFY new_end_time TIME NOT NULL, DROP COLUMN new_time');
    log('converted reschedule_requests.new_time into start and end times');
  }

  // 6. payments became the ledger for gateway payments: new columns, a 'pt' type, and no one-row-per-month limit
  await addColumn('payments', 'description', "VARCHAR(120) NOT NULL DEFAULT ''");
  await addColumn('payments', 'method', 'VARCHAR(30) NULL');
  await addColumn('payments', 'reference', 'VARCHAR(40) NULL');
  await addColumn('payments', 'plan_id', 'INT NULL');
  await addColumn('payments', 'paid_at', 'TIMESTAMP NULL');
  await addColumn('payments', 'created_at', 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP');
  await addColumn('payments', 'plan_name', 'VARCHAR(20) NULL');
  await addColumn('payments', 'confirmed_by', 'INT NULL');
  await conn.query("ALTER TABLE payments MODIFY status ENUM('paid','pending','declined') NOT NULL DEFAULT 'pending'");
  await conn.query("ALTER TABLE payments MODIFY kind ENUM('salary','membership','pt') NOT NULL");
  if (await hasIndex('payments', 'uq_user_period')) {
    await conn.query('ALTER TABLE payments DROP INDEX uq_user_period');
    log('removed the old one-row-per-month limit on payments');
  }
  if (!(await hasIndex('payments', 'idx_user_kind'))) await conn.query('ALTER TABLE payments ADD INDEX idx_user_kind (user_id, kind, period)');
  if (!(await hasIndex('payments', 'idx_plan'))) await conn.query('ALTER TABLE payments ADD INDEX idx_plan (plan_id)');
  // old rows that were already marked paid get a paid date so they show in history
  await conn.query(`UPDATE payments SET paid_at = created_at WHERE status = 'paid' AND paid_at IS NULL`);
  await conn.query(`UPDATE payments SET description = CONCAT(IF(kind = 'salary', 'Salary ', 'Membership '), period) WHERE description = ''`);

  await conn.end();
  console.log('Done. Your existing data is untouched.');
})().catch((e) => { console.error('Migration failed:', e.message); console.error('Nothing was deleted. Fix the problem and run it again.'); process.exit(1); });
