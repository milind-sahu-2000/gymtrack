require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomBytes } = require('crypto');

const ROLES = ['owner', 'receptionist', 'trainer', 'customer', 'cleaner'];
const PLANS = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
const LEAVE_ROLES = ['receptionist', 'trainer', 'cleaner'];   // roles that can apply for leave
const CATEGORIES = ['Machine', 'Bar', 'Plates', 'Rope', 'Weights', 'Bench', 'Accessory'];
const MAX_SESSION_MINUTES = 180;
const STAFF_ROLES = ['receptionist', 'trainer', 'cleaner'];
const PLAN_PRICES = { Monthly: 1500, Quarterly: 4000, 'Half-yearly': 7500, Yearly: 12000 };   // rupees; change here
const PLAN_MONTHS = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };
// Printed at the top of receipts. Set GYM_NAME, GYM_ADDRESS and GYM_PHONE in .env.
const GYM = { name: process.env.GYM_NAME || 'GymTrack', address: process.env.GYM_ADDRESS || '', phone: process.env.GYM_PHONE || '' };
const TRIAL_DAYS = 3;   // free gym trial for a customer without a membership

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '300kb' }));   // profile pictures arrive as small data URLs

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 5,
  dateStrings: true,     // DATE/TIME come back as plain strings, no timezone surprises
  decimalNumbers: true,  // DECIMAL columns come back as numbers
});

const serverError = (res, err) => { console.error(err); res.status(500).json({ error: 'Server error' }); };
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

// ---------- small validators ----------
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const validTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isPast = async (date) => {
  const [[r]] = await pool.query('SELECT (CAST(? AS DATE) < CURDATE()) AS past', [date]);
  return !!r.past;
};

const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const nextDay = (s) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
const cleanText = (v, max) => (typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null);

// ---------- Authentication: is the token valid? ----------
async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(header.slice(7), process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
  // The account must still exist and be active, and a customer whose free gym trial ended (with no membership) is locked out.
  // Checking on every request means a deactivation works at once, even for someone who is already logged in.
  try {
    const [[u]] = await pool.query(`SELECT u.is_active, ${LOCKED_EXPR} AS locked FROM users u WHERE u.id = ?`, [req.user.id]);
    if (!u) return res.status(401).json({ error: 'Account not found' });
    if (!u.is_active) return res.status(401).json({ error: 'This account has been deactivated. Please contact the owner.' });
    if (u.locked) return res.status(401).json({ error: 'Your free trial has ended. Please visit the front desk.' });
  } catch (err) { return serverError(res, err); }
  next();
}

// ---------- Authorization: does the user have one of the allowed roles? ----------
function requireRole(...roles) {
  return (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: 'Access denied' });
}

// ---------- Profile fields ----------
// Which columns exist for which role, and how to validate them.
const FIELD_RULES = {
  full_name:         { type: 'text', max: 100, required: true },
  phone:             { type: 'text', max: 20 },
  address:           { type: 'text', max: 200 },
  emergency_contact: { type: 'text', max: 100 },
  date_of_birth:     { type: 'date' },
  height_cm:         { type: 'num', max: 300,    roles: ['customer'] },
  weight_kg:         { type: 'num', max: 500,    roles: ['customer'] },
  target_weight_kg:  { type: 'num', max: 500,    roles: ['customer'] },
  specialization:    { type: 'text', max: 100,   roles: ['trainer'] },
  experience_years:  { type: 'num', max: 80,     roles: ['trainer'] },
  pt_charge:         { type: 'num', max: 100000, roles: ['trainer'], managedOnly: true },
  bio:               { type: 'text', max: 300,    roles: ['trainer'] },
  monthly_salary:    { type: 'num', max: 10000000, roles: STAFF_ROLES, managedOnly: true },   // only the owner may set it (see /people/:id)
};

// Returns { values } with only the fields allowed for this role, or { error }.
// self = the person editing their own profile (cannot change managedOnly fields like the Personal Training charge).
function cleanProfile(role, body, self) {
  const values = {};
  for (const [field, rule] of Object.entries(FIELD_RULES)) {
    if (!(field in body)) continue;
    if (rule.roles && !rule.roles.includes(role)) continue;
    if (self && rule.managedOnly) continue;
    let v = body[field];
    if (v === '' || v == null) {
      if (rule.required) return { error: 'Full name is required' };
      values[field] = null;
      continue;
    }
    if (rule.type === 'text') {
      if (typeof v !== 'string' || v.trim().length > rule.max) return { error: `${field} is too long` };
      values[field] = v.trim();
    } else if (rule.type === 'date') {
      if (!validDate(v)) return { error: 'Date of birth must be a valid date' };
      values[field] = v;
    } else {
      v = Number(v);
      if (!Number.isFinite(v) || v < 0 || v > rule.max) return { error: `${field} must be a number up to ${rule.max}` };
      values[field] = v;
    }
  }
  return { values };
}

async function updateProfile(userId, values) {
  const cols = Object.keys(values);              // keys come from FIELD_RULES only, never from the request
  if (!cols.length) return;
  await pool.query(`UPDATE profiles SET ${cols.map((c) => c + ' = ?').join(', ')} WHERE user_id = ?`,
    [...cols.map((c) => values[c]), userId]);
}

// A profile picture is a small JPEG data URL made by the browser. null removes it.
const cleanPhoto = (v) => v === null ? { value: null }
  : (typeof v === 'string' && v.length <= 150000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v))
    ? { value: v } : { error: 'Please upload a JPEG or PNG image (it is resized automatically)' };

// ---------- Payment gateway (SIMULATED) ----------
// No real money moves. chargeGateway() stands in for a real gateway such as Razorpay or Stripe: it just returns a transaction id.
// To go live, replace it with creating a gateway order and verifying the gateway's payment signature on the server.
const CUSTOMER_METHODS = ['UPI', 'Card', 'Netbanking', 'Cash'];   // Cash stays pending until the front desk confirms it
const SALARY_METHODS = ['Bank transfer', 'UPI', 'Cash'];   // the owner is the one paying, so a cash salary is recorded as paid right away
const chargeGateway = (method, allowed) =>
  (allowed.includes(method) ? (method === 'Cash' ? 'CS' : 'GT') + randomBytes(5).toString('hex').toUpperCase() : null);
const dbToday = async () => { const [[r]] = await pool.query('SELECT CURDATE() AS d'); return r.d; };
const addMonthsLessDay = (start, months) => {   // last day of a plan that starts on `start`
  const [y, m, d] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + months, d - 1)).toISOString().slice(0, 10);
};
class HttpError extends Error { constructor(code, message) { super(message); this.code = code; } }

// A customer is locked when they have no membership and their free gym trial is over (trial_ends has passed).
// Their account stays in the database so the front desk can restart the trial or add a membership.
const LOCKED_EXPR = `(u.role = 'customer' AND NOT EXISTS (SELECT 1 FROM memberships mm WHERE mm.user_id = u.id)
   AND (u.trial_ends IS NULL OR u.trial_ends <= CURDATE()))`;
const isLocked = async (userId) => {
  const [[r]] = await pool.query(`SELECT ${LOCKED_EXPR} AS locked FROM users u WHERE u.id = ?`, [userId]);
  return !!(r && r.locked);
};
// Days left on the free trial, or null when the customer has a membership.
const trialDaysLeft = async (userId) => {
  const [[r]] = await pool.query(
    `SELECT GREATEST(COALESCE(DATEDIFF(u.trial_ends, CURDATE()), 0), 0) AS d,
            EXISTS (SELECT 1 FROM memberships mm WHERE mm.user_id = u.id) AS has_membership
       FROM users u WHERE u.id = ?`, [userId]);
  return r && !r.has_membership ? Number(r.d) : null;
};

const getMembership = async (userId) => {
  const [rows] = await pool.query(
    `SELECT plan_name, start_date, end_date,
            (end_date >= CURDATE()) AS active, GREATEST(DATEDIFF(end_date, CURDATE()), 0) AS days_left
       FROM memberships WHERE user_id = ?`, [userId]);
  return rows[0] ? { ...rows[0], active: !!rows[0].active } : null;
};

// ---------- Login ----------
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return bad(res, 'Email and password required');

    const [rows] = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.role, p.full_name, p.photo, u.is_active, ${LOCKED_EXPR} AS locked
         FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.email = ?`,
      [String(email).trim().toLowerCase()]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return bad(res, 'Invalid credentials', 401);
    if (!user.is_active) return bad(res, 'This account has been deactivated. Please contact the owner.', 403);
    if (user.locked) return bad(res, 'Your free trial has ended. Please visit the front desk to buy a membership.', 403);

    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, role: user.role, email: user.email, name: user.full_name, photo: user.photo });
  } catch (err) { serverError(res, err); }
});

// ---------- Any logged-in user: own profile and pay ----------
app.get('/me', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.email, u.role, p.* FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`, [req.user.id]);
    if (!rows[0]) return bad(res, 'Profile not found', 404);
    res.json(rows[0]);
  } catch (err) { serverError(res, err); }
});

app.put('/me', auth, async (req, res) => {
  try {
    const { values, error } = cleanProfile(req.user.role, req.body || {}, true);
    if (error) return bad(res, error);
    await updateProfile(req.user.id, values);
    res.json({ message: 'Profile updated' });
  } catch (err) { serverError(res, err); }
});

app.put('/me/photo', auth, async (req, res) => {
  try {
    const { value, error } = cleanPhoto(req.body?.photo);
    if (error) return bad(res, error);
    await pool.query('UPDATE profiles SET photo = ? WHERE user_id = ?', [value, req.user.id]);
    res.json({ message: 'Photo updated' });
  } catch (err) { serverError(res, err); }
});

// change your own password. The current one must be given. (A wrong current password is a 400, not a 401, so the app does not log you out.)
app.post('/me/password', auth, async (req, res) => {
  try {
    const { current_password, new_password } = req.body || {};
    if (typeof current_password !== 'string' || !current_password) return bad(res, 'Enter your current password');
    if (typeof new_password !== 'string' || new_password.length < 8 || new_password.length > 72) return bad(res, 'The new password must be 8 to 72 characters');
    if (new_password === current_password) return bad(res, 'Choose a password that is different from the current one');
    const [[u]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!u || !(await bcrypt.compare(current_password, u.password_hash))) return bad(res, 'Your current password is not correct');
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(new_password, 10), req.user.id]);
    res.json({ message: 'Password changed' });
  } catch (err) { serverError(res, err); }
});

app.get('/me/membership', auth, requireRole('customer'), async (req, res) => {
  try { res.json({ membership: await getMembership(req.user.id), trial_days_left: await trialDaysLeft(req.user.id) }); } catch (err) { serverError(res, err); }
});

// ---------- Personal Training sessions ----------
const SESSION_SQL = `
  SELECT s.id, s.plan_id, s.session_date, s.start_time, s.end_time, s.is_trial, s.status,
         (TIMESTAMP(s.session_date, s.start_time) > NOW()) AS upcoming,
         tp.full_name AS trainer_name, cp.full_name AS customer_name
    FROM pt_sessions s
    JOIN profiles tp ON tp.user_id = s.trainer_id
    JOIN profiles cp ON cp.user_id = s.customer_id`;

// Is this Personal Training slot allowed? Returns null if fine, or [httpCode, message].
// Rules: valid times, not in the past, trainer not on approved leave, and neither the trainer
// nor the customer already has a scheduled session that overlaps [start, end).
async function slotProblem({ trainerId, customerId, date, start, end, exceptSessionId = 0 }) {
  if (!validDate(date) || !validTime(start) || !validTime(end)) return [400, 'Valid date, start time and end time required'];
  const minutes = toMinutes(end) - toMinutes(start);
  if (minutes <= 0) return [400, 'End time must be after the start time'];
  if (minutes > MAX_SESSION_MINUTES) return [400, 'A Personal Training session can be at most 3 hours'];
  if (await isPast(date)) return [400, 'Pick today or a later date'];
  const [[now]] = await pool.query('SELECT (TIMESTAMP(?, ?) <= NOW()) AS past', [date, start]);
  if (now.past) return [400, 'Pick a time in the future'];

  const [leave] = await pool.query(
    `SELECT id FROM leave_requests WHERE user_id = ? AND status = 'approved'
        AND CAST(? AS DATE) BETWEEN start_date AND end_date LIMIT 1`, [trainerId, date]);
  if (leave.length) return [409, 'The trainer is on leave that day'];

  for (const [col, who, id] of [['trainer_id', 'The trainer', trainerId], ['customer_id', 'The customer', customerId]]) {
    const [clash] = await pool.query(
      `SELECT id FROM pt_sessions WHERE ${col} = ? AND session_date = ? AND status = 'scheduled'
          AND start_time < ? AND end_time > ? AND id <> ? LIMIT 1`, [id, date, end, start, exceptSessionId]);
    if (clash.length) return [409, `${who} already has a Personal Training session that overlaps this time`];
  }
  return null;
}

const validTrainerAndCustomer = async (trainerId, customerId) => {
  if (!Number.isInteger(trainerId) || !Number.isInteger(customerId)) return false;
  const [people] = await pool.query('SELECT id, role FROM users WHERE id IN (?, ?) AND is_active = 1', [trainerId, customerId]);
  return people.some((p) => p.id === trainerId && p.role === 'trainer') && people.some((p) => p.id === customerId && p.role === 'customer');
};

// The customer's free 2-day trial: the same slot on the chosen day and the next. One trial per customer.
// Returns [httpCode, errorMessage|null].
async function bookTrial({ trainerId, customerId, date, start, end }) {
  if (!(await validTrainerAndCustomer(trainerId, customerId))) return [400, 'Pick a valid trainer and customer'];
  if (await isLocked(customerId)) return [409, "This customer's free gym trial has ended. Save a membership or restart the trial first."];
  const [used] = await pool.query('SELECT id FROM pt_sessions WHERE customer_id = ? AND is_trial = 1 LIMIT 1', [customerId]);
  if (used.length) return [409, 'You have already used your free trial'];
  const dates = validDate(date) ? [date, nextDay(date)] : [date];
  for (const [i, d] of dates.entries()) {
    const problem = await slotProblem({ trainerId, customerId, date: d, start, end });
    if (problem) return [problem[0], `${problem[1]} (trial day ${i + 1})`];
  }
  await pool.query('INSERT INTO pt_sessions (trainer_id, customer_id, session_date, start_time, end_time, is_trial) VALUES ?',
    [dates.map((d) => [trainerId, customerId, d, start, end, 1])]);
  return [201, null];
}

// ---------- Personal Training is booked by the month ----------
// One booking = trainer + daily time slot + start date + chosen weekdays. It runs for one month from the start date,
// and one session is created for each chosen weekday in that month.
const planDates = (start, end, days) => {
  const out = [];
  for (let d = new Date(start + 'T00:00:00Z'); d <= new Date(end + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1))
    if (days.includes(d.getUTCDay() || 7)) out.push(d.toISOString().slice(0, 10));   // 1 = Monday ... 7 = Sunday
  return out;
};

// Days when the trainer is on approved leave are skipped; any other clash with an existing session rejects the booking.
// Returns [httpCode, errorMessage|null, summary].
async function createPlan({ trainerId, customerId, startDate, start, end, weekdays }) {
  if (!(await validTrainerAndCustomer(trainerId, customerId))) return [400, 'Pick a valid trainer and customer'];
  if (!validDate(startDate) || !validTime(start) || !validTime(end)) return [400, 'Valid start date, start time and end time required'];
  const days = Array.isArray(weekdays) ? [...new Set(weekdays.map(Number))].filter((n) => n >= 1 && n <= 7).sort() : [];
  if (!days.length) return [400, 'Pick at least one day of the week'];
  const minutes = toMinutes(end) - toMinutes(start);
  if (minutes <= 0) return [400, 'End time must be after the start time'];
  if (minutes > MAX_SESSION_MINUTES) return [400, 'A Personal Training session can be at most 3 hours'];
  if (await isLocked(customerId)) return [409, "This customer's free gym trial has ended. Save a membership or restart the trial first."];
  if (await isPast(startDate)) return [400, 'Pick today or a later start date'];

  const endDate = addMonthsLessDay(startDate, 1);
  const [leaves] = await pool.query(
    `SELECT start_date, end_date FROM leave_requests WHERE user_id = ? AND status = 'approved' AND end_date >= ? AND start_date <= ?`,
    [trainerId, startDate, endDate]);
  const onLeave = (d) => leaves.some((l) => l.start_date <= d && d <= l.end_date);
  const [[today]] = await pool.query('SELECT CURDATE() AS d, (TIMESTAMP(CURDATE(), ?) <= NOW()) AS passed', [start]);

  const dates = [];
  let skipped = 0;
  for (const d of planDates(startDate, endDate, days)) {
    if (onLeave(d)) { skipped += 1; continue; }
    if (d === today.d && today.passed) continue;   // today's slot has already started
    dates.push(d);
  }
  if (!dates.length) return [409, 'No sessions could be booked: the trainer is on leave on all of those days'];

  const [clashes] = await pool.query(
    `SELECT session_date, trainer_id FROM pt_sessions WHERE status = 'scheduled' AND session_date BETWEEN ? AND ?
        AND start_time < ? AND end_time > ? AND (trainer_id = ? OR customer_id = ?)`, [startDate, endDate, end, start, trainerId, customerId]);
  const hit = clashes.find((c) => dates.includes(c.session_date));
  if (hit) return [409, `${hit.trainer_id === trainerId ? 'The trainer' : 'The customer'} already has a session at that time on ${hit.session_date}. Pick another time.`];

  const [[tp]] = await pool.query('SELECT pt_charge FROM profiles WHERE user_id = ?', [trainerId]);
  const fee = Number((tp && tp.pt_charge) || 0);   // the trainer's monthly charge
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [plan] = await conn.query(
      `INSERT INTO pt_plans (customer_id, trainer_id, start_date, end_date, start_time, end_time, weekdays, fee) VALUES (?,?,?,?,?,?,?,?)`,
      [customerId, trainerId, startDate, endDate, start, end, days.join(','), fee]);
    await conn.query('INSERT INTO pt_sessions (trainer_id, customer_id, plan_id, session_date, start_time, end_time) VALUES ?',
      [dates.map((d) => [trainerId, customerId, plan.insertId, d, start, end])]);
    await conn.commit();
    return [201, null, { sessions: dates.length, skipped, end_date: endDate, fee }];
  } catch (err) {
    if (conn) await conn.rollback();
    throw err;
  } finally {
    if (conn) conn.release();
  }
}

const planMessage = (r, byStaff) =>
  `Booked ${r.sessions} session${r.sessions === 1 ? '' : 's'} until ${r.end_date}.` +
  (r.skipped ? ` ${r.skipped} day${r.skipped === 1 ? ' was' : 's were'} skipped because the trainer is on leave.` : '') +
  (r.fee > 0 ? (byStaff ? ` Monthly fee: ₹${r.fee}.` : ` Pay the monthly fee of ₹${r.fee} on the Payments page.`) : '');

// trainer: counts + monthly Personal Training charge for the dashboard
app.get('/trainer/summary', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [[r]] = await pool.query(
      `SELECT SUM(status <> 'cancelled') AS total,
              SUM(status = 'completed') AS completed,
              SUM(status = 'scheduled' AND session_date = CURDATE()) AS today,
              SUM(status = 'scheduled' AND session_date >= CURDATE()) AS upcoming
         FROM pt_sessions WHERE trainer_id = ?`, [req.user.id]);
    const [[p]] = await pool.query('SELECT pt_charge FROM profiles WHERE user_id = ?', [req.user.id]);
    res.json({ total: Number(r.total || 0), completed: Number(r.completed || 0),
               today: Number(r.today || 0), upcoming: Number(r.upcoming || 0), pt_charge: p ? p.pt_charge : null });
  } catch (err) { serverError(res, err); }
});

app.get('/trainer/today', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${SESSION_SQL} WHERE s.trainer_id = ? AND s.session_date = CURDATE() ORDER BY s.start_time`, [req.user.id]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.get('/trainer/upcoming', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `${SESSION_SQL} WHERE s.trainer_id = ? AND s.status = 'scheduled' AND s.session_date >= CURDATE()
        ORDER BY s.session_date, s.start_time LIMIT 30`, [req.user.id]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.patch('/trainer/sessions/:id/complete', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [r] = await pool.query(
      `UPDATE pt_sessions SET status = 'completed' WHERE id = ? AND trainer_id = ? AND status = 'scheduled'`,
      [Number(req.params.id), req.user.id]);
    if (!r.affectedRows) return bad(res, 'Session not found', 404);
    res.json({ message: 'Session completed' });
  } catch (err) { serverError(res, err); }
});

// trainer: ask to move a session (customer must approve)
app.post('/trainer/sessions/:id/reschedule', auth, requireRole('trainer'), async (req, res) => {
  try {
    const { new_date, new_start_time, new_end_time } = req.body || {};
    const message = cleanText(req.body?.message, 200);
    if (!message) return bad(res, 'Add a short reason (up to 200 characters)');
    const sid = Number(req.params.id);
    const [[s]] = await pool.query(
      `SELECT id, customer_id FROM pt_sessions WHERE id = ? AND trainer_id = ? AND status = 'scheduled'`, [sid, req.user.id]);
    if (!s) return bad(res, 'Session not found', 404);
    const [open] = await pool.query(`SELECT id FROM reschedule_requests WHERE session_id = ? AND status = 'pending'`, [sid]);
    if (open.length) return bad(res, 'This session already has a pending request', 409);
    const problem = await slotProblem({ trainerId: req.user.id, customerId: s.customer_id, date: new_date,
      start: new_start_time, end: new_end_time, exceptSessionId: sid });
    if (problem) return bad(res, problem[1], problem[0]);
    await pool.query('INSERT INTO reschedule_requests (session_id, new_date, new_start_time, new_end_time, message) VALUES (?,?,?,?,?)',
      [sid, new_date, new_start_time, new_end_time, message]);
    res.status(201).json({ message: 'Request sent to the customer' });
  } catch (err) { serverError(res, err); }
});

app.get('/trainer/requests', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.id, r.new_date, r.new_start_time, r.new_end_time, r.message, r.status, s.session_date, s.start_time, s.end_time, cp.full_name AS customer_name
         FROM reschedule_requests r
         JOIN pt_sessions s ON s.id = r.session_id
         JOIN profiles cp ON cp.user_id = s.customer_id
        WHERE s.trainer_id = ? ORDER BY r.status = 'pending' DESC, r.id DESC LIMIT 20`, [req.user.id]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// trainer: the customers who have booked sessions with this trainer (read-only; no contact, membership or payment details)
app.get('/trainer/clients', auth, requireRole('trainer'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.user_id AS id, p.full_name, p.photo, p.height_cm, p.weight_kg, p.target_weight_kg,
              a.total_sessions, a.completed, a.upcoming, a.next_session
         FROM (SELECT customer_id, SUM(status <> 'cancelled') AS total_sessions, SUM(status = 'completed') AS completed,
                      SUM(status = 'scheduled' AND session_date >= CURDATE()) AS upcoming,
                      MIN(CASE WHEN status = 'scheduled' AND session_date >= CURDATE() THEN CONCAT(session_date, ' ', start_time) END) AS next_session
                 FROM pt_sessions WHERE trainer_id = ? GROUP BY customer_id) a
         JOIN profiles p ON p.user_id = a.customer_id JOIN users cu ON cu.id = a.customer_id AND cu.is_active = 1 ORDER BY p.full_name`, [req.user.id]);
    res.json(rows.map((r) => ({ ...r, total_sessions: Number(r.total_sessions || 0), completed: Number(r.completed || 0), upcoming: Number(r.upcoming || 0) })));
  } catch (err) { serverError(res, err); }
});

// customer: own sessions, trainers, booking, and time-change requests
// customer: monthly Personal Training bookings and sessions (also used by the front desk for a chosen customer)
async function trainingFor(customerId) {
  const [plans] = await pool.query(
    `SELECT pl.id, pl.start_date, pl.end_date, pl.start_time, pl.end_time, pl.weekdays, pl.fee, pl.paid, pl.status,
            tp.full_name AS trainer_name,
            (SELECT COUNT(*) FROM pt_sessions s WHERE s.plan_id = pl.id AND s.status <> 'cancelled') AS total_sessions,
            (SELECT COUNT(*) FROM pt_sessions s WHERE s.plan_id = pl.id AND s.status = 'scheduled' AND TIMESTAMP(s.session_date, s.start_time) > NOW()) AS upcoming_sessions
       FROM pt_plans pl JOIN profiles tp ON tp.user_id = pl.trainer_id
      WHERE pl.customer_id = ? ORDER BY pl.status = 'cancelled', pl.start_date DESC`, [customerId]);
  const [sessions] = await pool.query(
    `${SESSION_SQL} WHERE s.customer_id = ? AND s.session_date >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)
      ORDER BY s.session_date, s.start_time LIMIT 300`, [customerId]);
  return {
    plans: plans.map((p) => ({ ...p, paid: !!p.paid, total_sessions: Number(p.total_sessions), upcoming_sessions: Number(p.upcoming_sessions) })),
    sessions: sessions.map((x) => ({ ...x, upcoming: !!x.upcoming })),
  };
}

app.get('/customer/training', auth, requireRole('customer'), async (req, res) => {
  try { res.json(await trainingFor(req.user.id)); } catch (err) { serverError(res, err); }
});

// customer: book Personal Training for a month
app.post('/customer/plans', auth, requireRole('customer'), async (req, res) => {
  try {
    const b = req.body || {};
    const [code, error, info] = await createPlan({ trainerId: Number(b.trainer_id), customerId: req.user.id, startDate: b.start_date,
      start: b.start_time, end: b.end_time, weekdays: b.weekdays });
    if (error) return bad(res, error, code);
    res.status(201).json({ message: planMessage(info, false) });
  } catch (err) { serverError(res, err); }
});

// customer: the free 2-day trial (the monthly booking above is the paid option)
app.post('/customer/sessions', auth, requireRole('customer'), async (req, res) => {
  try {
    if (req.body?.trial !== true) return bad(res, 'Book Personal Training for a month, or use the free trial');
    const { session_date, start_time, end_time } = req.body || {};
    const [code, error] = await bookTrial({ trainerId: Number(req.body?.trainer_id), customerId: req.user.id,
      date: session_date, start: start_time, end: end_time });
    if (error) return bad(res, error, code);
    res.status(201).json({ message: 'Free 2-day trial booked' });
  } catch (err) { serverError(res, err); }
});

// can this customer still use the free 2-day trial? (one per customer)
app.get('/customer/trial', auth, requireRole('customer'), async (req, res) => {
  try {
    const [used] = await pool.query('SELECT id FROM pt_sessions WHERE customer_id = ? AND is_trial = 1 LIMIT 1', [req.user.id]);
    res.json({ available: used.length === 0 });
  } catch (err) { serverError(res, err); }
});

app.get('/customer/requests', auth, requireRole('customer'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.id, r.new_date, r.new_start_time, r.new_end_time, r.message, r.status, s.session_date, s.start_time, s.end_time, tp.full_name AS trainer_name
         FROM reschedule_requests r
         JOIN pt_sessions s ON s.id = r.session_id
         JOIN profiles tp ON tp.user_id = s.trainer_id
        WHERE s.customer_id = ? ORDER BY r.status = 'pending' DESC, r.id DESC LIMIT 20`, [req.user.id]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.post('/customer/requests/:id/respond', auth, requireRole('customer'), async (req, res) => {
  const approve = req.body?.approve === true;
  try {
    const [[r]] = await pool.query(
      `SELECT r.id, r.session_id, r.new_date, r.new_start_time, r.new_end_time, s.trainer_id
         FROM reschedule_requests r JOIN pt_sessions s ON s.id = r.session_id
        WHERE r.id = ? AND s.customer_id = ? AND r.status = 'pending'`, [Number(req.params.id), req.user.id]);
    if (!r) return bad(res, 'Request not found', 404);

    if (!approve) {
      await pool.query(`UPDATE reschedule_requests SET status = 'rejected' WHERE id = ?`, [r.id]);
      return res.json({ message: 'Request declined' });
    }
    const problem = await slotProblem({ trainerId: r.trainer_id, customerId: req.user.id, date: r.new_date,
      start: r.new_start_time.slice(0, 5), end: r.new_end_time.slice(0, 5), exceptSessionId: r.session_id });
    if (problem) return bad(res, problem[1], problem[0]);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('UPDATE pt_sessions SET session_date = ?, start_time = ?, end_time = ? WHERE id = ?',
        [r.new_date, r.new_start_time, r.new_end_time, r.session_id]);
      await conn.query(`UPDATE reschedule_requests SET status = 'approved' WHERE id = ?`, [r.id]);
      await conn.commit();
    } catch (e) { if (conn) await conn.rollback(); throw e; } finally { if (conn) conn.release(); }
    res.json({ message: 'Session moved' });
  } catch (err) { serverError(res, err); }
});

// trainers list (name, charge) for booking dropdowns
app.get('/trainers', auth, requireRole('customer', 'owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, p.full_name, p.pt_charge, p.specialization, p.experience_years, p.bio, p.joined_on, p.photo
         FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'trainer' AND u.is_active = 1 ORDER BY p.full_name`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// ---------- Front desk (owner + receptionist) ----------
app.get('/sessions/today', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(`${SESSION_SQL} WHERE s.session_date = CURDATE() ORDER BY s.start_time`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.get('/people', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const role = req.query.role;
    if (!['trainer', 'customer'].includes(role)) return bad(res, 'role must be trainer or customer');
    const [rows] = await pool.query(
      `SELECT u.id, p.full_name FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.role = ? AND u.is_active = 1 AND NOT ${LOCKED_EXPR} ORDER BY p.full_name`, [role]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// front desk: book Personal Training for a month for a customer
app.post('/plans', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const b = req.body || {};
    const [code, error, info] = await createPlan({ trainerId: Number(b.trainer_id), customerId: Number(b.customer_id), startDate: b.start_date,
      start: b.start_time, end: b.end_time, weekdays: b.weekdays });
    if (error) return bad(res, error, code);
    res.status(201).json({ message: planMessage(info, true) });
  } catch (err) { serverError(res, err); }
});

// ---------- Cancel or move Personal Training (customer: their own; owner and receptionist: anyone's) ----------
const rejectOpenRequests = (sessionId) =>
  pool.query(`UPDATE reschedule_requests SET status = 'rejected' WHERE session_id = ? AND status = 'pending'`, [sessionId]);

// loads an upcoming, still scheduled session this person may change; sends the error and returns null otherwise
async function loadEditableSession(req, res) {
  const [[s]] = await pool.query(
    `SELECT id, trainer_id, customer_id, status, (TIMESTAMP(session_date, start_time) > NOW()) AS upcoming FROM pt_sessions WHERE id = ?`,
    [Number(req.params.id)]);
  if (!s || (req.user.role === 'customer' && s.customer_id !== req.user.id)) { bad(res, 'Session not found', 404); return null; }
  if (s.status !== 'scheduled' || !s.upcoming) { bad(res, 'Only upcoming sessions can be changed', 409); return null; }
  return s;
}

app.post('/sessions/:id/cancel', auth, requireRole('customer', 'owner', 'receptionist'), async (req, res) => {
  try {
    const s = await loadEditableSession(req, res);
    if (!s) return;
    await pool.query(`UPDATE pt_sessions SET status = 'cancelled' WHERE id = ?`, [s.id]);
    await rejectOpenRequests(s.id);
    res.json({ message: 'Session cancelled' });
  } catch (err) { serverError(res, err); }
});

app.post('/sessions/:id/move', auth, requireRole('customer', 'owner', 'receptionist'), async (req, res) => {
  try {
    const s = await loadEditableSession(req, res);
    if (!s) return;
    const { new_date, new_start_time, new_end_time } = req.body || {};
    const problem = await slotProblem({ trainerId: s.trainer_id, customerId: s.customer_id, date: new_date,
      start: new_start_time, end: new_end_time, exceptSessionId: s.id });
    if (problem) return bad(res, problem[1], problem[0]);
    await pool.query('UPDATE pt_sessions SET session_date = ?, start_time = ?, end_time = ? WHERE id = ?', [new_date, new_start_time, new_end_time, s.id]);
    await rejectOpenRequests(s.id);
    res.json({ message: 'Session moved' });
  } catch (err) { serverError(res, err); }
});

// cancel a whole monthly booking: its upcoming sessions are cancelled, an unpaid fee is no longer due
app.post('/plans/:id/cancel', auth, requireRole('customer', 'owner', 'receptionist'), async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[plan]] = await conn.query('SELECT id, customer_id, status, paid FROM pt_plans WHERE id = ? FOR UPDATE', [Number(req.params.id)]);
    if (!plan || (req.user.role === 'customer' && plan.customer_id !== req.user.id)) throw new HttpError(404, 'Booking not found');
    if (plan.status !== 'active') throw new HttpError(409, 'This booking is already cancelled');
    await conn.query(`UPDATE pt_plans SET status = 'cancelled' WHERE id = ?`, [plan.id]);
    await conn.query(
      `UPDATE reschedule_requests r JOIN pt_sessions s ON s.id = r.session_id SET r.status = 'rejected'
        WHERE s.plan_id = ? AND r.status = 'pending' AND s.status = 'scheduled' AND TIMESTAMP(s.session_date, s.start_time) > NOW()`, [plan.id]);
    const [done] = await conn.query(
      `UPDATE pt_sessions SET status = 'cancelled' WHERE plan_id = ? AND status = 'scheduled' AND TIMESTAMP(session_date, start_time) > NOW()`, [plan.id]);
    await conn.query(`UPDATE payments SET status = 'declined' WHERE plan_id = ? AND status = 'pending'`, [plan.id]);
    await conn.commit();
    res.json({ message: `Booking cancelled (${done.affectedRows} upcoming session${done.affectedRows === 1 ? '' : 's'}). ` +
      (plan.paid ? 'The fee was already paid, so ask the front desk about a refund.' : 'Nothing is due for it.') });
  } catch (err) { if (conn) await conn.rollback(); sendPayError(res, err); } finally { if (conn) conn.release(); }
});

// front desk: one customer's bookings and sessions
app.get('/people/:id/training', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    if (person.role !== 'customer') return bad(res, 'Only customers have Personal Training');
    res.json(await trainingFor(person.id));
  } catch (err) { serverError(res, err); }
});

// directory: everyone the viewer is allowed to manage (receptionist never sees the owner)
app.get('/directory', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.email, u.role, u.is_active, p.full_name, p.phone, p.photo, p.specialization, p.experience_years, p.pt_charge,
            (m.user_id IS NOT NULL) AS has_membership,
            COALESCE(GREATEST(DATEDIFF(u.trial_ends, CURDATE()), 0), 0) AS trial_days_left
         FROM users u LEFT JOIN profiles p ON p.user_id = u.id LEFT JOIN memberships m ON m.user_id = u.id
        ${req.user.role === 'receptionist' ? "WHERE u.role NOT IN ('owner', 'receptionist')" : ''}
        ORDER BY FIELD(u.role, 'owner', 'receptionist', 'trainer', 'cleaner', 'customer'), p.full_name`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// loads the person in :id, or sends the error and returns null
async function loadPerson(req, res) {
  const [rows] = await pool.query(
    `SELECT u.id, u.email, u.role, u.is_active, p.* FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`, [Number(req.params.id)]);
  const person = rows[0];
  if (!person) { bad(res, 'Person not found', 404); return null; }
  // the receptionist manages customers, trainers and cleaners; the owner and front desk staff are managed by the owner
  if (req.user.role === 'receptionist' && ['owner', 'receptionist'].includes(person.role) && person.id !== req.user.id) { bad(res, 'Access denied', 403); return null; }
  return person;
}

app.get('/people/:id', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    if (req.user.role !== 'owner') delete person.monthly_salary;   // salary is visible to the owner only
    if (person.role === 'customer') {
      person.membership = await getMembership(person.id);
      person.trial_days_left = await trialDaysLeft(person.id);
    }
    res.json(person);
  } catch (err) { serverError(res, err); }
});

app.put('/people/:id', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    const { values, error } = cleanProfile(person.role, req.body || {}, false);
    if (error) return bad(res, error);
    if (req.user.role !== 'owner') delete values.monthly_salary;
    await updateProfile(person.id, values);
    res.json({ message: 'Profile updated' });
  } catch (err) { serverError(res, err); }
});

// give a customer without a membership another free trial period
app.post('/people/:id/restart-trial', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    if (person.role !== 'customer') return bad(res, 'Only customers have a free trial');
    if (await getMembership(person.id)) return bad(res, 'They already have a membership', 409);
    await pool.query('UPDATE users SET trial_ends = DATE_ADD(CURDATE(), INTERVAL ? DAY) WHERE id = ?', [TRIAL_DAYS, person.id]);
    res.json({ message: `Free trial restarted for ${TRIAL_DAYS} days` });
  } catch (err) { serverError(res, err); }
});

app.put('/people/:id/photo', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    const { value, error } = cleanPhoto(req.body?.photo);
    if (error) return bad(res, error);
    await pool.query('UPDATE profiles SET photo = ? WHERE user_id = ?', [value, person.id]);
    res.json({ message: 'Photo updated' });
  } catch (err) { serverError(res, err); }
});

app.put('/people/:id/membership', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const person = await loadPerson(req, res);
    if (!person) return;
    if (person.role !== 'customer') return bad(res, 'Only customers have a membership');
    const { plan_name, start_date, end_date } = req.body || {};
    if (!PLANS.includes(plan_name) || !validDate(start_date) || !validDate(end_date) || end_date < start_date)
      return bad(res, 'Pick a plan and valid dates (end on or after start)');
    await pool.query(
      `INSERT INTO memberships (user_id, plan_name, start_date, end_date) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE plan_name = VALUES(plan_name), start_date = VALUES(start_date), end_date = VALUES(end_date)`,
      [person.id, plan_name, start_date, end_date]);
    res.json({ message: 'Membership saved' });
  } catch (err) { serverError(res, err); }
});

// ---------- Owner only: record or correct a staff member's pay for a month (no gateway) ----------
app.get('/owner/people/:id/payments', auth, requireRole('owner'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, kind, period, amount, status FROM payments WHERE user_id = ? AND kind = 'salary' ORDER BY period DESC`, [Number(req.params.id)]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.put('/owner/payments', auth, requireRole('owner'), async (req, res) => {
  try {
    const { period, status } = req.body || {};
    const userId = Number(req.body?.user_id);
    const amount = Number(req.body?.amount);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '') || !Number.isFinite(amount) || amount < 0 || amount > 10000000 ||
        !['paid', 'pending'].includes(status)) return bad(res, 'Valid month, amount and status required');
    const [[u]] = await pool.query('SELECT role FROM users WHERE id = ?', [userId]);
    if (!u) return bad(res, 'Person not found', 404);
    if (!STAFF_ROLES.includes(u.role)) return bad(res, 'Only staff have salary records');
    const [[row]] = await pool.query(`SELECT id, status FROM payments WHERE user_id = ? AND kind = 'salary' AND period = ?`, [userId, period]);
    if (row) {
      await pool.query(
        `UPDATE payments SET amount = ?, status = ?,
           method = IF(? = 'paid', COALESCE(method, 'Recorded manually'), method),
           paid_at = IF(? = 'paid', COALESCE(paid_at, NOW()), NULL) WHERE id = ?`, [amount, status, status, status, row.id]);
    } else {
      await pool.query(
        `INSERT INTO payments (user_id, kind, period, description, amount, status, method, paid_at)
         VALUES (?, 'salary', ?, ?, ?, ?, IF(? = 'paid', 'Recorded manually', NULL), IF(? = 'paid', NOW(), NULL))`,
        [userId, period, `Salary ${period}`, amount, status, status, status]);
    }
    res.json({ message: 'Pay saved' });
  } catch (err) { serverError(res, err); }
});

// ---------- Payments pages ----------
const PAY_COLS = 'id, kind, description, period, amount, status, method, reference, paid_at, created_at';

// customer: membership plans, Personal Training fees still to pay, and payment history
app.get('/payments/customer', auth, requireRole('customer'), async (req, res) => {
  try {
    const me = req.user.id;
    const [dues] = await pool.query(
      `SELECT pl.id, pl.start_date, pl.end_date, pl.start_time, pl.end_time, pl.fee, tp.full_name AS trainer_name
         FROM pt_plans pl JOIN profiles tp ON tp.user_id = pl.trainer_id
        WHERE pl.customer_id = ? AND pl.status = 'active' AND pl.paid = 0 AND pl.fee > 0
          AND NOT EXISTS (SELECT 1 FROM payments pp WHERE pp.plan_id = pl.id AND pp.status = 'pending')
        ORDER BY pl.start_date`, [me]);
    const [history] = await pool.query(
      `SELECT ${PAY_COLS} FROM payments WHERE user_id = ? ORDER BY COALESCE(paid_at, created_at) DESC, id DESC LIMIT 100`, [me]);
    const [[t]] = await pool.query(`SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE user_id = ? AND status = 'paid'`, [me]);
    res.json({
      plans: PLANS.map((name) => ({ name, price: PLAN_PRICES[name], months: PLAN_MONTHS[name] })),
      membership: await getMembership(me), trial_days_left: await trialDaysLeft(me),
      plan_dues: dues, history, total_paid: Number(t.paid),
    });
  } catch (err) { serverError(res, err); }
});

// start a membership, or extend an active one (also used when the front desk confirms a cash payment)
async function applyMembership(conn, userId, planName) {
  const [[d]] = await conn.query('SELECT CURDATE() AS d');
  const [rows] = await conn.query('SELECT start_date, end_date, (end_date >= CURDATE()) AS active FROM memberships WHERE user_id = ?', [userId]);
  const current = rows[0];
  const extending = current && current.active;
  const start = extending ? current.start_date : d.d;
  const end = addMonthsLessDay(extending ? nextDay(current.end_date) : d.d, PLAN_MONTHS[planName]);
  await conn.query(
    `INSERT INTO memberships (user_id, plan_name, start_date, end_date) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE plan_name = VALUES(plan_name), start_date = VALUES(start_date), end_date = VALUES(end_date)`,
    [userId, planName, start, end]);
  return { end };
}

const sendPayError = (res, err) => (err instanceof HttpError ? bad(res, err.message, err.code) : serverError(res, err));

// customer: buy or renew a membership. Online methods activate it at once; Cash waits for the front desk to confirm.
app.post('/payments/customer/membership', auth, requireRole('customer'), async (req, res) => {
  const { plan_name, method } = req.body || {};
  if (!PLANS.includes(plan_name)) return bad(res, 'Pick a plan');
  const reference = chargeGateway(method, CUSTOMER_METHODS);
  if (!reference) return bad(res, 'Choose a payment method');
  const cash = method === 'Cash';
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    if (cash) {
      const [open] = await conn.query(
        `SELECT id FROM payments WHERE user_id = ? AND kind = 'membership' AND status = 'pending' AND method = 'Cash' LIMIT 1`, [req.user.id]);
      if (open.length) throw new HttpError(409, 'You already have a membership cash payment waiting for the front desk');
    }
    const end = cash ? null : (await applyMembership(conn, req.user.id, plan_name)).end;
    await conn.query(
      `INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, plan_name, paid_at)
       VALUES (?, 'membership', DATE_FORMAT(CURDATE(), '%Y-%m'), ?, ?, ?, ?, ?, ?, IF(?, NULL, NOW()))`,
      [req.user.id, `${plan_name} membership`, PLAN_PRICES[plan_name], cash ? 'pending' : 'paid', method, reference, plan_name, cash ? 1 : 0]);
    await conn.commit();
    res.status(201).json(cash
      ? { reference, amount: PLAN_PRICES[plan_name], pending: true, message: 'Pay the cash at the front desk and quote this code. Your membership starts once they confirm.' }
      : { reference, amount: PLAN_PRICES[plan_name], message: `Membership active until ${end}` });
  } catch (err) { if (conn) await conn.rollback(); sendPayError(res, err); } finally { if (conn) conn.release(); }
});

// customer: pay the monthly fee of one or more Personal Training bookings (Cash waits for the front desk to confirm)
app.post('/payments/customer/pt', auth, requireRole('customer'), async (req, res) => {
  const method = req.body?.method;
  const ids = Array.isArray(req.body?.plan_ids) ? [...new Set(req.body.plan_ids.map(Number))] : [];
  if (!ids.length || ids.length > 20 || ids.some((n) => !Number.isInteger(n))) return bad(res, 'Pick the bookings to pay for');
  const reference = chargeGateway(method, CUSTOMER_METHODS);
  if (!reference) return bad(res, 'Choose a payment method');
  const cash = method === 'Cash';
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [plans] = await conn.query(
      `SELECT pl.id, pl.fee, pl.start_date, pl.end_date, tp.full_name AS trainer_name
         FROM pt_plans pl JOIN profiles tp ON tp.user_id = pl.trainer_id
        WHERE pl.id IN (?) AND pl.customer_id = ? AND pl.status = 'active' AND pl.paid = 0 AND pl.fee > 0
          AND NOT EXISTS (SELECT 1 FROM payments pp WHERE pp.plan_id = pl.id AND pp.status = 'pending')
        FOR UPDATE`, [ids, req.user.id]);
    if (plans.length !== ids.length) throw new HttpError(409, 'Some of those bookings are already paid, waiting for confirmation, or cancelled');
    if (!cash) await conn.query('UPDATE pt_plans SET paid = 1 WHERE id IN (?)', [ids]);
    for (const p of plans) {
      await conn.query(
        `INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, plan_id, paid_at)
         VALUES (?, 'pt', DATE_FORMAT(CURDATE(), '%Y-%m'), ?, ?, ?, ?, ?, ?, IF(?, NULL, NOW()))`,
        [req.user.id, `Personal Training with ${p.trainer_name}, ${p.start_date} to ${p.end_date}`, p.fee, cash ? 'pending' : 'paid', method, reference, p.id, cash ? 1 : 0]);
    }
    await conn.commit();
    const total = plans.reduce((n, p) => n + Number(p.fee), 0);
    res.status(201).json(cash
      ? { reference, amount: total, pending: true, message: 'Pay the cash at the front desk and quote this code. The booking is marked paid once they confirm.' }
      : { reference, amount: total, message: `${plans.length} Personal Training booking${plans.length > 1 ? 's' : ''} paid` });
  } catch (err) { if (conn) await conn.rollback(); sendPayError(res, err); } finally { if (conn) conn.release(); }
});

// customer: cancel a cash request that has not been confirmed yet
app.post('/payments/customer/cash/:reference/cancel', auth, requireRole('customer'), async (req, res) => {
  try {
    const [r] = await pool.query(
      `UPDATE payments SET status = 'declined' WHERE reference = ? AND user_id = ? AND method = 'Cash' AND status = 'pending'`,
      [req.params.reference, req.user.id]);
    if (!r.affectedRows) return bad(res, 'Request not found', 404);
    res.json({ message: 'Cash request cancelled' });
  } catch (err) { serverError(res, err); }
});

// owner + receptionist: cash payments waiting for "yes, we got the money" (grouped by the code the customer was given)
app.get('/payments/cash/pending', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT pay.reference, pay.kind, p.full_name, MIN(pay.created_at) AS created_at, SUM(pay.amount) AS amount,
              COUNT(*) AS items, MAX(pay.description) AS description
         FROM payments pay JOIN profiles p ON p.user_id = pay.user_id
        WHERE pay.status = 'pending' AND pay.method = 'Cash' AND pay.kind IN ('membership', 'pt')
        GROUP BY pay.reference, pay.kind, p.full_name ORDER BY created_at`);
    res.json(rows.map((r) => ({
      reference: r.reference, kind: r.kind, full_name: r.full_name, created_at: r.created_at, amount: Number(r.amount),
      description: r.description,
    })));
  } catch (err) { serverError(res, err); }
});

// confirm (money received) or decline a cash payment. Confirming starts the membership or marks the sessions paid.
const handleCash = (confirm) => async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [rows] = await conn.query(
      `SELECT id, user_id, kind, plan_name, plan_id FROM payments
        WHERE reference = ? AND status = 'pending' AND method = 'Cash' AND kind IN ('membership', 'pt') FOR UPDATE`, [req.params.reference]);
    if (!rows.length) throw new HttpError(404, 'Payment not found or already handled');
    if (confirm) {
      for (const r of rows) {
        if (r.kind === 'membership' && PLANS.includes(r.plan_name)) await applyMembership(conn, r.user_id, r.plan_name);
        else if (r.kind === 'pt' && r.plan_id) await conn.query('UPDATE pt_plans SET paid = 1 WHERE id = ?', [r.plan_id]);
      }
    }
    await conn.query(
      `UPDATE payments SET status = ?, paid_at = IF(?, NOW(), NULL), confirmed_by = ? WHERE reference = ? AND status = 'pending' AND method = 'Cash'`,
      [confirm ? 'paid' : 'declined', confirm ? 1 : 0, req.user.id, req.params.reference]);
    await conn.commit();
    res.json({ message: confirm ? 'Cash payment confirmed' : 'Cash payment declined' });
  } catch (err) { if (conn) await conn.rollback(); sendPayError(res, err); } finally { if (conn) conn.release(); }
};
app.post('/payments/cash/:reference/confirm', auth, requireRole('owner', 'receptionist'), handleCash(true));
app.post('/payments/cash/:reference/decline', auth, requireRole('owner', 'receptionist'), handleCash(false));

// staff (receptionist, trainer, cleaner): compensation, salary history; trainers also see Personal Training money received
app.get('/payments/staff', auth, requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const me = req.user.id;
    const [[person]] = await pool.query(
      `SELECT p.full_name, u.role, u.email, p.joined_on, p.monthly_salary FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`, [me]);
    const [history] = await pool.query(
      `SELECT ${PAY_COLS} FROM payments WHERE user_id = ? AND kind = 'salary' ORDER BY period DESC`, [me]);
    const out = { person, history, pt: null };
    if (req.user.role === 'trainer') {
      const [items] = await pool.query(
        `SELECT pay.id, pay.amount, pay.method, pay.reference, pay.paid_at, pl.start_date, pl.end_date, pl.start_time, pl.end_time, cp.full_name AS customer_name
           FROM payments pay JOIN pt_plans pl ON pl.id = pay.plan_id JOIN profiles cp ON cp.user_id = pl.customer_id
          WHERE pay.kind = 'pt' AND pay.status = 'paid' AND pl.trainer_id = ? ORDER BY pay.paid_at DESC, pay.id DESC LIMIT 100`, [me]);
      const [[pending]] = await pool.query(
        `SELECT COALESCE(SUM(fee), 0) AS due, COUNT(*) AS n FROM pt_plans
          WHERE trainer_id = ? AND status = 'active' AND paid = 0 AND fee > 0`, [me]);
      out.pt = { items, received_total: items.reduce((n, i) => n + Number(i.amount), 0), pending_total: Number(pending.due), pending_count: Number(pending.n) };
    }
    res.json(out);
  } catch (err) { serverError(res, err); }
});

// owner: who has paid, who has not, and every transaction
app.get('/payments/owner/overview', auth, requireRole('owner'), async (req, res) => {
  try {
    const [customers] = await pool.query(
      `SELECT u.id, p.full_name, m.plan_name, m.end_date, (m.end_date >= CURDATE()) AS active,
              (SELECT COALESCE(SUM(pl.fee), 0) FROM pt_plans pl WHERE pl.customer_id = u.id AND pl.status = 'active' AND pl.paid = 0 AND pl.fee > 0) AS pt_due,
              (SELECT COUNT(*) FROM pt_plans pl WHERE pl.customer_id = u.id AND pl.status = 'active' AND pl.paid = 0 AND pl.fee > 0) AS pt_due_count,
              (SELECT MAX(pay.paid_at) FROM payments pay WHERE pay.user_id = u.id AND pay.status = 'paid' AND pay.kind IN ('membership', 'pt')) AS last_paid
         FROM users u JOIN profiles p ON p.user_id = u.id LEFT JOIN memberships m ON m.user_id = u.id
        WHERE u.role = 'customer' AND u.is_active = 1 ORDER BY p.full_name`);
    const [transactions] = await pool.query(
      `SELECT pay.id, pay.kind, pay.description, pay.amount, pay.status, pay.method, pay.reference, pay.paid_at, pay.created_at, p.full_name, u.role
         FROM payments pay JOIN users u ON u.id = pay.user_id JOIN profiles p ON p.user_id = u.id
        ORDER BY COALESCE(pay.paid_at, pay.created_at) DESC, pay.id DESC LIMIT 60`);
    const [[st]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN kind IN ('membership', 'pt') THEN amount END), 0) AS received,
              COALESCE(SUM(CASE WHEN kind = 'salary' THEN amount END), 0) AS salaries
         FROM payments WHERE status = 'paid' AND DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`);
    const [[due]] = await pool.query(
      `SELECT COALESCE(SUM(fee), 0) AS due FROM pt_plans WHERE status = 'active' AND paid = 0 AND fee > 0`);
    res.json({
      customers: customers.map((c) => ({ ...c, active: !!c.active, pt_due: Number(c.pt_due), pt_due_count: Number(c.pt_due_count) })),
      transactions,
      stats: { received_this_month: Number(st.received), salaries_this_month: Number(st.salaries), pt_due: Number(due.due) },
    });
  } catch (err) { serverError(res, err); }
});

// owner: payroll for one month (salary comes from the profile unless a pay row already exists for that month)
app.get('/payments/owner/payroll', auth, requireRole('owner'), async (req, res) => {
  try {
    const period = req.query.period;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return bad(res, 'Pick a valid month');
    const [rows] = await pool.query(
      `SELECT u.id, p.full_name, u.role, p.monthly_salary, pay.amount, pay.status, pay.method, pay.reference, pay.paid_at
         FROM users u JOIN profiles p ON p.user_id = u.id
         LEFT JOIN payments pay ON pay.user_id = u.id AND pay.kind = 'salary' AND pay.period = ?
        WHERE u.role IN (?) AND (u.is_active = 1 OR pay.status IS NOT NULL) ORDER BY FIELD(u.role, 'receptionist', 'trainer', 'cleaner'), p.full_name`, [period, STAFF_ROLES]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// owner: pay one staff member's salary through the gateway
app.post('/payments/owner/salary', auth, requireRole('owner'), async (req, res) => {
  try {
    const { period, method } = req.body || {};
    const userId = Number(req.body?.user_id);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return bad(res, 'Pick a valid month');
    const [[u]] = await pool.query(`SELECT u.role, p.monthly_salary FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.id = ?`, [userId]);
    if (!u || !STAFF_ROLES.includes(u.role)) return bad(res, 'Pick a staff member');
    const [[row]] = await pool.query(`SELECT id, amount, status FROM payments WHERE user_id = ? AND kind = 'salary' AND period = ?`, [userId, period]);
    if (row && row.status === 'paid') return bad(res, 'That month is already paid', 409);
    const amount = row ? Number(row.amount) : Number(u.monthly_salary || 0);
    if (!(amount > 0)) return bad(res, "Set this person's monthly salary on their profile first");
    const reference = chargeGateway(method, SALARY_METHODS);
    if (!reference) return bad(res, 'Choose a payment method');
    if (row) {
      await pool.query(`UPDATE payments SET status = 'paid', method = ?, reference = ?, paid_at = NOW() WHERE id = ?`, [method, reference, row.id]);
    } else {
      await pool.query(
        `INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, paid_at)
         VALUES (?, 'salary', ?, ?, ?, 'paid', ?, ?, NOW())`, [userId, period, `Salary ${period}`, amount, method, reference]);
    }
    res.json({ reference, amount, message: 'Salary paid' });
  } catch (err) { serverError(res, err); }
});

// ---------- Leave ----------
app.post('/leave', auth, requireRole(...LEAVE_ROLES), async (req, res) => {
  try {
    const { start_date, end_date, message } = req.body || {};
    if (!validDate(start_date) || !validDate(end_date) || end_date < start_date) return bad(res, 'Pick valid dates (end on or after start)');
    if (typeof message !== 'string' || !message.trim() || message.trim().length > 300) return bad(res, 'Add a message (up to 300 characters)');
    if (await isPast(start_date)) return bad(res, 'Leave must start today or later');
    await pool.query('INSERT INTO leave_requests (user_id, start_date, end_date, message) VALUES (?,?,?,?)',
      [req.user.id, start_date, end_date, message.trim()]);
    res.status(201).json({ message: 'Leave request sent' });
  } catch (err) { serverError(res, err); }
});

app.get('/leave/mine', auth, requireRole(...LEAVE_ROLES), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, start_date, end_date, message, status FROM leave_requests WHERE user_id = ? ORDER BY id DESC LIMIT 20`, [req.user.id]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// who can decide whose leave: owner -> receptionist, trainer, cleaner; receptionist -> trainer, cleaner
const decidable = (approverRole) => (approverRole === 'owner' ? ['receptionist', 'trainer', 'cleaner'] : ['trainer', 'cleaner']);

app.get('/leave/requests', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT l.id, l.start_date, l.end_date, l.message, l.status, p.full_name, u.role
         FROM leave_requests l JOIN users u ON u.id = l.user_id JOIN profiles p ON p.user_id = u.id
        WHERE u.role IN (?) ORDER BY l.status = 'pending' DESC, l.id DESC LIMIT 30`, [decidable(req.user.role)]);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.post('/leave/:id/decide', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const approve = req.body?.approve === true;
    const [[l]] = await pool.query(
      `SELECT l.id, l.user_id, l.start_date, l.end_date, u.role FROM leave_requests l JOIN users u ON u.id = l.user_id
        WHERE l.id = ? AND l.status = 'pending'`, [Number(req.params.id)]);
    if (!l) return bad(res, 'Request not found', 404);
    if (!decidable(req.user.role).includes(l.role)) return bad(res, 'You cannot decide this request', 403);
    await pool.query('UPDATE leave_requests SET status = ?, decided_by = ? WHERE id = ?',
      [approve ? 'approved' : 'rejected', req.user.id, l.id]);

    let message = approve ? 'Leave approved. The trainer can no longer be booked on those days.' : 'Leave declined';
    if (approve && l.role === 'trainer') {
      const [[c]] = await pool.query(
        `SELECT COUNT(*) AS n FROM pt_sessions WHERE trainer_id = ? AND status = 'scheduled' AND session_date BETWEEN ? AND ?`,
        [l.user_id, l.start_date, l.end_date]);
      if (c.n > 0) message = `Leave approved. Note: ${c.n} Personal Training session(s) already fall in these dates and need a new time.`;
      else message = 'Leave approved. The trainer can no longer be booked on those days.';
    }
    res.json({ message });
  } catch (err) { serverError(res, err); }
});

// ---------- Help & Support ----------
const TICKET_TYPES = ['equipment', 'staff', 'payment', 'salary', 'other'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved'];
// Who may see a ticket: the owner (all), the person who raised it, and the receptionist unless it is owner-only.
const canSeeTicket = (t, u) => u.role === 'owner' || t.created_by === u.id || (u.role === 'receptionist' && !t.owner_only);
// Who may answer and resolve it: the owner, and the receptionist for tickets they can see that they did not raise themselves.
const canHandleTicket = (t, u) => u.role === 'owner' || (u.role === 'receptionist' && !t.owner_only && t.created_by !== u.id);

const loadTicket = async (id) => {
  const [[t]] = await pool.query(
    `SELECT t.*, p.full_name AS creator_name, cu.role AS creator_role
       FROM tickets t JOIN users cu ON cu.id = t.created_by JOIN profiles p ON p.user_id = t.created_by WHERE t.id = ?`, [id]);
  return t || null;
};

// the owner's safe contact details, shown to everyone on the Help & Support page (no address, birthday or emergency contact)
app.get('/owner-card', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.full_name, u.email, p.phone, p.photo FROM users u JOIN profiles p ON p.user_id = u.id WHERE u.role = 'owner' AND u.is_active = 1 ORDER BY u.id`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.get('/tickets', auth, async (req, res) => {
  try {
    const u = req.user;
    const where = u.role === 'owner' ? '' : u.role === 'receptionist' ? 'WHERE (t.owner_only = 0 OR t.created_by = ?)' : 'WHERE t.created_by = ?';
    const [rows] = await pool.query(
      `SELECT t.id, t.type, t.subject, t.status, t.owner_only, t.created_at, t.updated_at, (t.created_by = ?) AS is_mine,
              p.full_name AS creator_name, cu.role AS creator_role,
              (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) AS messages
         FROM tickets t JOIN users cu ON cu.id = t.created_by JOIN profiles p ON p.user_id = t.created_by
         ${where} ORDER BY t.status = 'resolved', t.updated_at DESC LIMIT 200`,
      u.role === 'owner' ? [u.id] : [u.id, u.id]);
    res.json(rows.map((r) => ({ ...r, is_mine: !!r.is_mine, owner_only: !!r.owner_only, messages: Number(r.messages) })));
  } catch (err) { serverError(res, err); }
});

app.post('/tickets', auth, requireRole('receptionist', 'trainer', 'customer', 'cleaner'), async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const { type } = req.body || {};
    const subject = cleanText(req.body?.subject, 120);
    const body = cleanText(req.body?.body, 1000);
    if (!TICKET_TYPES.includes(type) || !subject || !body) return bad(res, 'Pick a type and write a subject and a message');
    if (type === 'salary' && !STAFF_ROLES.includes(req.user.role)) return bad(res, 'Salary tickets are for staff only');
    const ownerOnly = type === 'salary' || req.user.role === 'receptionist' || req.body?.owner_only === true;
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO tickets (created_by, type, subject, owner_only) VALUES (?,?,?,?)',
      [req.user.id, type, subject, ownerOnly ? 1 : 0]);
    await conn.query('INSERT INTO ticket_messages (ticket_id, author_id, body) VALUES (?,?,?)', [r.insertId, req.user.id, body]);
    await conn.commit();
    res.status(201).json({ id: r.insertId, message: 'Ticket raised. You will get a reply here.' });
  } catch (err) { if (conn) await conn.rollback(); serverError(res, err); } finally { if (conn) conn.release(); }
});

app.get('/tickets/:id', auth, async (req, res) => {
  try {
    const t = await loadTicket(Number(req.params.id));
    if (!t || !canSeeTicket(t, req.user)) return bad(res, 'Ticket not found', 404);
    const [messages] = await pool.query(
      `SELECT m.id, m.body, m.created_at, m.author_id, p.full_name, u.role
         FROM ticket_messages m LEFT JOIN users u ON u.id = m.author_id LEFT JOIN profiles p ON p.user_id = m.author_id
        WHERE m.ticket_id = ? ORDER BY m.id`, [t.id]);
    res.json({
      ticket: { id: t.id, type: t.type, subject: t.subject, status: t.status, owner_only: !!t.owner_only, created_by: t.created_by,
                creator_name: t.creator_name, creator_role: t.creator_role, created_at: t.created_at,
                is_mine: t.created_by === req.user.id, can_handle: canHandleTicket(t, req.user) },
      messages,
    });
  } catch (err) { serverError(res, err); }
});

// reply: the person who raised it, or an owner/receptionist who can handle it. A reply from the person reopens a resolved ticket;
// the first reply from the front desk moves an open ticket to in progress.
app.post('/tickets/:id/messages', auth, async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const t = await loadTicket(Number(req.params.id));
    if (!t || !canSeeTicket(t, req.user)) return bad(res, 'Ticket not found', 404);
    const body = cleanText(req.body?.body, 1000);
    if (!body) return bad(res, 'Write a message (up to 1000 characters)');
    const creator = t.created_by === req.user.id;
    const handler = canHandleTicket(t, req.user);
    if (!creator && !handler) return bad(res, 'You cannot reply to this ticket', 403);
    if (t.status === 'resolved' && !creator) return bad(res, 'This ticket is resolved. Reopen it first to reply', 409);
    const status = creator && t.status === 'resolved' ? 'open' : handler && t.status === 'open' ? 'in_progress' : t.status;
    await conn.beginTransaction();
    await conn.query('INSERT INTO ticket_messages (ticket_id, author_id, body) VALUES (?,?,?)', [t.id, req.user.id, body]);
    await conn.query('UPDATE tickets SET status = ?, updated_at = NOW() WHERE id = ?', [status, t.id]);
    await conn.commit();
    res.status(201).json({ message: 'Reply sent' });
  } catch (err) { if (conn) await conn.rollback(); serverError(res, err); } finally { if (conn) conn.release(); }
});

// owner/receptionist set any status; the person who raised it can only reopen a resolved ticket
app.patch('/tickets/:id/status', auth, async (req, res) => {
  try {
    const status = req.body?.status;
    if (!TICKET_STATUSES.includes(status)) return bad(res, 'Pick a valid status');
    const t = await loadTicket(Number(req.params.id));
    if (!t || !canSeeTicket(t, req.user)) return bad(res, 'Ticket not found', 404);
    const reopenByCreator = t.created_by === req.user.id && status === 'open' && t.status === 'resolved';
    if (!canHandleTicket(t, req.user) && !reopenByCreator) return bad(res, 'You cannot change this ticket', 403);
    await pool.query('UPDATE tickets SET status = ?, updated_at = NOW() WHERE id = ?', [status, t.id]);
    res.json({ message: 'Status updated' });
  } catch (err) { serverError(res, err); }
});

// ---------- Inventory: everyone can view customers/owner/receptionist; owner + receptionist manage ----------
const inventoryRows = async (where = '', params = []) => {
  const [rows] = await pool.query(
    `SELECT e.id, e.name, e.category, e.quantity, e.notes,
            COALESCE(SUM(CASE WHEN m.status = 'open' THEN m.units END), 0) AS in_maintenance
       FROM equipment e LEFT JOIN maintenance_tasks m ON m.equipment_id = e.id
       ${where} GROUP BY e.id ORDER BY e.category, e.name`, params);
  return rows.map((r) => {
    const down = Number(r.in_maintenance);
    return { ...r, in_maintenance: down, available: Math.max(r.quantity - down, 0) };
  });
};

app.get('/inventory', auth, requireRole('owner', 'receptionist', 'customer'), async (req, res) => {
  try { res.json(await inventoryRows()); } catch (err) { serverError(res, err); }
});

app.post('/inventory', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const name = cleanText(req.body?.name, 100);
    const quantity = Number(req.body?.quantity);
    if (!name || !CATEGORIES.includes(req.body?.category) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10000)
      return bad(res, 'Name, category and a quantity of 1 or more are required');
    // an item that already exists (same name) gets the new quantity added to its current one
    const [r] = await pool.query(
      `INSERT INTO equipment (name, category, quantity, notes) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), notes = COALESCE(VALUES(notes), notes)`,
      [name, req.body.category, quantity, cleanText(req.body?.notes, 200)]);
    if (r.affectedRows === 1) return res.status(201).json({ message: `${name} added to the inventory` });
    const [[e]] = await pool.query('SELECT name, quantity FROM equipment WHERE name = ?', [name]);
    res.status(201).json({ message: `Added ${quantity} more to ${e.name}. The total is now ${e.quantity}.` });
  } catch (err) { serverError(res, err); }
});

app.delete('/inventory/:id', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [r] = await pool.query('DELETE FROM equipment WHERE id = ?', [Number(req.params.id)]);
    if (!r.affectedRows) return bad(res, 'Equipment not found', 404);
    res.json({ message: 'Equipment removed' });
  } catch (err) { serverError(res, err); }
});

app.get('/maintenance', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT m.id, m.units, m.issue, m.status, m.created_at, m.resolved_at, e.name
         FROM maintenance_tasks m JOIN equipment e ON e.id = m.equipment_id
        ORDER BY m.status = 'open' DESC, m.id DESC LIMIT 40`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

// put some units of an item under maintenance
app.post('/maintenance', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const units = Number(req.body?.units);
    const issue = cleanText(req.body?.issue, 200);
    const [item] = await inventoryRows('WHERE e.id = ?', [Number(req.body?.equipment_id)]);
    if (!item) return bad(res, 'Equipment not found', 404);
    if (!issue || !Number.isInteger(units) || units < 1) return bad(res, 'Describe the issue and give the number of units');
    if (units > item.available) return bad(res, `Only ${item.available} unit(s) are available to take out`);
    await pool.query('INSERT INTO maintenance_tasks (equipment_id, units, issue, reported_by) VALUES (?,?,?,?)',
      [item.id, units, issue, req.user.id]);
    res.status(201).json({ message: 'Marked as under maintenance' });
  } catch (err) { serverError(res, err); }
});

app.patch('/maintenance/:id/done', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [r] = await pool.query(`UPDATE maintenance_tasks SET status = 'done', resolved_at = NOW() WHERE id = ? AND status = 'open'`,
      [Number(req.params.id)]);
    if (!r.affectedRows) return bad(res, 'Task not found', 404);
    res.json({ message: 'Marked as fixed' });
  } catch (err) { serverError(res, err); }
});

app.get('/equipment-orders', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, name, category, quantity, note, status, created_at FROM equipment_orders
        ORDER BY status = 'received', id DESC LIMIT 30`);
    res.json(rows);
  } catch (err) { serverError(res, err); }
});

app.post('/equipment-orders', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const name = cleanText(req.body?.name, 100);
    const quantity = Number(req.body?.quantity);
    if (!name || !CATEGORIES.includes(req.body?.category) || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000)
      return bad(res, 'Name, category and a quantity of 1 or more are required');
    await pool.query('INSERT INTO equipment_orders (name, category, quantity, note, requested_by) VALUES (?,?,?,?,?)',
      [name, req.body.category, quantity, cleanText(req.body?.note, 200), req.user.id]);
    res.status(201).json({ message: 'Order added' });
  } catch (err) { serverError(res, err); }
});

// requested -> ordered -> received. Receiving adds the stock to inventory.
app.patch('/equipment-orders/:id/advance', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  let conn;
  try {
    conn = await pool.getConnection();
    const [[o]] = await conn.query('SELECT * FROM equipment_orders WHERE id = ?', [Number(req.params.id)]);
    if (!o) return bad(res, 'Order not found', 404);
    const next = { requested: 'ordered', ordered: 'received' }[o.status];
    if (!next) return bad(res, 'Already received', 409);
    await conn.beginTransaction();
    await conn.query('UPDATE equipment_orders SET status = ? WHERE id = ?', [next, o.id]);
    if (next === 'received')
      await conn.query(
        `INSERT INTO equipment (name, category, quantity) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`, [o.name, o.category, o.quantity]);
    await conn.commit();
    res.json({ message: next === 'received' ? 'Received and added to inventory' : 'Marked as ordered' });
  } catch (err) { if (conn) await conn.rollback(); serverError(res, err); } finally { if (conn) conn.release(); }
});

// ---------- Add users: owner adds any role; receptionist adds customer, trainer and cleaner only ----------
app.post('/users', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  const { full_name, email, password, role } = req.body || {};
  if (typeof full_name !== 'string' || !full_name.trim() || full_name.length > 100 ||
      typeof email !== 'string' || !email || typeof password !== 'string' || password.length < 8 ||
      !ROLES.includes(role))
    return bad(res, 'Name, email, password (8+ chars) and a valid role required');
  if (req.user.role === 'receptionist' && ['owner', 'receptionist'].includes(role))
    return bad(res, 'Only the owner can add an owner or a receptionist', 403);

  let conn;
  try {
    conn = await pool.getConnection();
    const hash = await bcrypt.hash(password, 10);
    await conn.beginTransaction();
    const [r] = await conn.query("INSERT INTO users (email, password_hash, role, trial_ends) VALUES (?,?,?, IF(? = 'customer', DATE_ADD(CURDATE(), INTERVAL ? DAY), NULL))",
      [email.trim().toLowerCase(), hash, role, role, TRIAL_DAYS]);
    await conn.query('INSERT INTO profiles (user_id, full_name) VALUES (?,?)', [r.insertId, full_name.trim()]);
    await conn.commit();
    res.status(201).json({ message: 'User created' });
  } catch (err) {
    if (conn) await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') return bad(res, 'Email already exists', 409);
    serverError(res, err);
  } finally {
    if (conn) conn.release();
  }
});

// ---------- Receipts ----------
// One receipt per payment reference (a payment for several bookings has one receipt with a line each).
// Customers can open their own; owner and receptionist can open any customer's. Salary has payslips instead.
app.get('/payments/receipt/:reference', auth, requireRole('customer', 'owner', 'receptionist'), async (req, res) => {
  try {
    const own = req.user.role === 'customer';
    const [rows] = await pool.query(
      `SELECT pay.id, pay.description, pay.amount, pay.method, pay.reference, pay.paid_at,
              p.full_name AS customer_name, u.email AS customer_email, cb.full_name AS received_by
         FROM payments pay
         JOIN users u ON u.id = pay.user_id JOIN profiles p ON p.user_id = pay.user_id
         LEFT JOIN profiles cb ON cb.user_id = pay.confirmed_by
        WHERE pay.reference = ? AND pay.status = 'paid' AND pay.kind IN ('membership', 'pt') ${own ? 'AND pay.user_id = ?' : ''}
        ORDER BY pay.id`, own ? [req.params.reference, req.user.id] : [req.params.reference]);
    if (!rows.length) return bad(res, 'Receipt not found', 404);
    const first = rows[0];
    res.json({
      gym: GYM,
      receipt_no: 'RC-' + String(first.id).padStart(6, '0'),
      reference: first.reference, paid_at: first.paid_at, method: first.method,
      customer: { full_name: first.customer_name, email: first.customer_email },
      received_by: first.method === 'Cash' ? first.received_by : null,   // who confirmed the cash at the desk
      lines: rows.map((r) => ({ description: r.description, amount: Number(r.amount) })),
      total: rows.reduce((n, r) => n + Number(r.amount), 0),
    });
  } catch (err) { serverError(res, err); }
});

// ---------- Expiry reminders and the "expiring this week" list ----------
// customer: things about to end, shown as banners. The page works out the wording from these facts.
app.get('/customer/reminders', auth, requireRole('customer'), async (req, res) => {
  try {
    const me = req.user.id;
    const out = [];
    const [[m]] = await pool.query(
      'SELECT plan_name, end_date, DATEDIFF(end_date, CURDATE()) AS days FROM memberships WHERE user_id = ?', [me]);
    if (m) {
      if (m.days < 0 && m.days >= -30) out.push({ id: 'membership', kind: 'membership_expired', level: 'danger', days: m.days, date: m.end_date, plan: m.plan_name });
      else if (m.days >= 0 && m.days <= 7) out.push({ id: 'membership', kind: 'membership_soon', level: 'warning', days: m.days, date: m.end_date, plan: m.plan_name });
    } else {
      const left = await trialDaysLeft(me);   // days of the free gym trial left (null when there is a membership)
      if (left !== null && left <= 2) out.push({ id: 'trial', kind: 'trial', level: 'warning', days: left });
    }
    const [plans] = await pool.query(
      `SELECT pl.id, pl.end_date, DATEDIFF(pl.end_date, CURDATE()) AS days, tp.full_name AS trainer
         FROM pt_plans pl JOIN profiles tp ON tp.user_id = pl.trainer_id
        WHERE pl.customer_id = ? AND pl.status = 'active' AND pl.end_date >= CURDATE() AND pl.end_date <= DATE_ADD(CURDATE(), INTERVAL 5 DAY)
        ORDER BY pl.end_date`, [me]);
    for (const p of plans) out.push({ id: 'plan-' + p.id, kind: 'plan_end', level: 'info', days: p.days, date: p.end_date, trainer: p.trainer });
    res.json(out);
  } catch (err) { serverError(res, err); }
});

// owner + receptionist: members to call about renewing
app.get('/memberships/expiring', auth, requireRole('owner', 'receptionist'), async (req, res) => {
  try {
    const base = `SELECT u.id, p.full_name, p.phone, m.plan_name, m.end_date AS ends, DATEDIFF(m.end_date, CURDATE()) AS days
                    FROM memberships m JOIN users u ON u.id = m.user_id JOIN profiles p ON p.user_id = u.id
                   WHERE u.role = 'customer' AND u.is_active = 1 AND m.end_date BETWEEN`;
    const [soon] = await pool.query(`${base} CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY) ORDER BY m.end_date`);
    const [expired] = await pool.query(`${base} DATE_SUB(CURDATE(), INTERVAL 7 DAY) AND DATE_SUB(CURDATE(), INTERVAL 1 DAY) ORDER BY m.end_date DESC`);
    const [trials] = await pool.query(
      `SELECT u.id, p.full_name, p.phone, 'Free gym trial' AS plan_name, u.trial_ends AS ends, DATEDIFF(u.trial_ends, CURDATE()) AS days
         FROM users u JOIN profiles p ON p.user_id = u.id
        WHERE u.role = 'customer' AND u.is_active = 1 AND NOT EXISTS (SELECT 1 FROM memberships mm WHERE mm.user_id = u.id)
          AND u.trial_ends > CURDATE() AND u.trial_ends <= DATE_ADD(CURDATE(), INTERVAL 2 DAY) ORDER BY u.trial_ends`);
    res.json({ soon, expired, trials });
  } catch (err) { serverError(res, err); }
});

// ---------- Owner only: deactivate or reactivate people (nothing is ever deleted) ----------
// A deactivated person cannot log in and disappears from booking lists, but their sessions, payments and tickets stay.
app.post('/owner/users/:id/deactivate', auth, requireRole('owner'), async (req, res) => {
  let conn;
  try {
    const id = Number(req.params.id);
    if (id === req.user.id) return bad(res, "You can't deactivate yourself");
    conn = await pool.getConnection();
    await conn.beginTransaction();
    const [[u]] = await conn.query('SELECT id, role, is_active FROM users WHERE id = ? FOR UPDATE', [id]);
    if (!u) throw new HttpError(404, 'User not found');
    if (!u.is_active) throw new HttpError(409, 'Already deactivated');
    let note = '';
    if (u.role === 'trainer') {
      const [[c]] = await conn.query(
        `SELECT COUNT(*) AS n FROM pt_sessions WHERE trainer_id = ? AND status = 'scheduled' AND TIMESTAMP(session_date, start_time) > NOW()`, [id]);
      if (c.n > 0) throw new HttpError(409, `This trainer still has ${c.n} upcoming Personal Training session${c.n === 1 ? '' : 's'}. Cancel or move them first, then deactivate.`);
    }
    if (u.role === 'customer') {   // free the trainers' slots; unpaid money stops being due
      await conn.query(
        `UPDATE reschedule_requests r JOIN pt_sessions s ON s.id = r.session_id SET r.status = 'rejected' WHERE s.customer_id = ? AND r.status = 'pending'`, [id]);
      const [done] = await conn.query(
        `UPDATE pt_sessions SET status = 'cancelled' WHERE customer_id = ? AND status = 'scheduled' AND TIMESTAMP(session_date, start_time) > NOW()`, [id]);
      await conn.query(`UPDATE pt_plans SET status = 'cancelled' WHERE customer_id = ? AND status = 'active'`, [id]);
      await conn.query(`UPDATE payments SET status = 'declined' WHERE user_id = ? AND status = 'pending'`, [id]);
      note = ` Their ${done.affectedRows} upcoming session${done.affectedRows === 1 ? ' was' : 's were'} cancelled.`;
    }
    await conn.query('UPDATE users SET is_active = 0 WHERE id = ?', [id]);
    await conn.commit();
    res.json({ message: 'Deactivated. They can no longer log in, and all their records are kept.' + note });
  } catch (err) { if (conn) await conn.rollback(); sendPayError(res, err); } finally { if (conn) conn.release(); }
});

app.post('/owner/users/:id/reactivate', auth, requireRole('owner'), async (req, res) => {
  try {
    const [r] = await pool.query('UPDATE users SET is_active = 1 WHERE id = ? AND is_active = 0', [Number(req.params.id)]);
    if (!r.affectedRows) return bad(res, 'Deactivated user not found', 404);
    res.json({ message: 'Reactivated. They can log in again. Cancelled bookings stay cancelled.' });
  } catch (err) { serverError(res, err); }
});

module.exports = app;
