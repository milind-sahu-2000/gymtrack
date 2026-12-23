// DEV ONLY: drops and recreates all GymTrack tables, then adds demo users and data.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

if (process.env.NODE_ENV === 'production') { console.error('Refusing to seed in production'); process.exit(1); }

// p = extra profile columns
const USERS = [
  { key: 'owner',   email: 'owner@gymtrack.com',     password: 'Owner@123',     role: 'owner',        name: 'Meera Nair',
    p: { phone: '9800000001', address: 'Indiranagar, Bangalore', emergency_contact: 'Suresh Nair 9811100001', date_of_birth: '1982-03-14' } },
  { key: 'recep',   email: 'reception@gymtrack.com', password: 'Reception@123', role: 'receptionist', name: 'Priya Singh',
    p: { monthly_salary: 22000, phone: '9800000002', address: 'HSR Layout, Bangalore', emergency_contact: 'Anil Singh 9811100002', date_of_birth: '1995-07-02' } },
  { key: 'trainer', email: 'trainer@gymtrack.com',   password: 'Trainer@123',   role: 'trainer',      name: 'Ravi Kumar',
    p: { monthly_salary: 35000, phone: '9800000003', address: 'Koramangala, Bangalore', emergency_contact: 'Latha Kumar 9811100003', date_of_birth: '1990-11-21',
         specialization: 'Strength and conditioning', experience_years: 6, pt_charge: 15000,
         bio: 'Helps members build strength safely. Strong on form, progressive overload and getting back after a break.' } },
  { key: 'trainer2',email: 'trainer2@gymtrack.com',  password: 'Trainer@123',   role: 'trainer',      name: 'Sana Khan',
    p: { monthly_salary: 30000, phone: '9800000007', address: 'Jayanagar, Bangalore', emergency_contact: 'Imran Khan 9811100007', date_of_birth: '1993-05-09',
         specialization: 'Yoga and mobility', experience_years: 4, pt_charge: 12000,
         bio: 'Works on flexibility, posture and mobility with calm, steady sessions suited to beginners.' } },
  { key: 'cust1',   email: 'customer@gymtrack.com',  password: 'Customer@123',  role: 'customer',     name: 'Anita Sharma',
    p: { phone: '9800000004', address: 'BTM Layout, Bangalore', emergency_contact: 'Rahul Sharma 9811100004', date_of_birth: '1991-01-30',
         height_cm: 163, weight_kg: 68.5, target_weight_kg: 60 } },
  { key: 'cust2',   email: 'customer2@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Karthik Rao',
    p: { phone: '9800000005', address: 'Whitefield, Bangalore', emergency_contact: 'Uma Rao 9811100005', date_of_birth: '1987-09-18',
         height_cm: 176, weight_kg: 82, target_weight_kg: 75 } },
  { key: 'cust3',   email: 'customer3@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Neha Verma',
    p: { phone: '9800000008', address: 'JP Nagar, Bangalore', emergency_contact: 'Amit Verma 9811100008', date_of_birth: '1998-12-05',
         height_cm: 158, weight_kg: 55, target_weight_kg: 52 } },   // no Personal Training booked yet: shows the "Book your first Personal Training" screen
  { key: 'cust4',   email: 'customer4@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Dev Patel', trialDays: 2,
    p: { phone: '9800000009', address: 'Marathahalli, Bangalore', emergency_contact: 'Hema Patel 9811100009', date_of_birth: '2000-02-11',
         height_cm: 172, weight_kg: 70, target_weight_kg: 68 } },   // on the free gym trial, 2 days left
  { key: 'cust5',   email: 'customer5@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Isha Menon', trialDays: -1,
    p: { phone: '9800000010', address: 'Hebbal, Bangalore', emergency_contact: 'Raj Menon 9811100010', date_of_birth: '1996-08-23',
         height_cm: 165, weight_kg: 62, target_weight_kg: 58 } },   // trial ended: cannot log in, shows as expired in People
  { key: 'cust6',   email: 'customer6@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Vikram Shah', trialDays: 2, inactive: true,
    p: { phone: '9800000011', address: 'Yelahanka, Bangalore', emergency_contact: 'Meena Shah 9811100011', date_of_birth: '1994-04-17',
         height_cm: 180, weight_kg: 88, target_weight_kg: 80 } },   // deactivated: cannot log in, shown under "Show deactivated" in People
  { key: 'cust7',   email: 'customer7@gymtrack.com', password: 'Customer@123',  role: 'customer',     name: 'Rohan Das',
    p: { phone: '9800000012', address: 'Rajajinagar, Bangalore', emergency_contact: 'Tara Das 9811100012', date_of_birth: '1992-10-03',
         height_cm: 174, weight_kg: 77, target_weight_kg: 72 } },   // membership expired 3 days ago: shows under "Recently expired" and as a reminder
  { key: 'cleaner', email: 'cleaner@gymtrack.com',   password: 'Cleaner@123',   role: 'cleaner',      name: 'Lakshmi Devi',
    p: { monthly_salary: 15000, phone: '9800000006', address: 'Madiwala, Bangalore', emergency_contact: 'Ganesh 9811100006', date_of_birth: '1984-06-25' } },
];

const ym = (monthsAgo) => {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - monthsAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASS, multipleStatements: true,
    dateStrings: true,
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME}\``);
  await conn.query(`USE \`${process.env.DB_NAME}\``);
  await conn.query(`SET FOREIGN_KEY_CHECKS=0;
    DROP TABLE IF EXISTS ticket_messages, tickets, equipment_orders, maintenance_tasks, equipment, complaints, leave_requests, reschedule_requests,
      pt_sessions, pt_plans, payments, memberships, profiles, users;
    SET FOREIGN_KEY_CHECKS=1;`);
  await conn.query(fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8'));

  const id = {};
  for (const u of USERS) {
    const hash = await bcrypt.hash(u.password, 10);
    const [r] = await conn.query('INSERT INTO users (email, password_hash, role, trial_ends, is_active) VALUES (?,?,?, IF(? IS NULL, NULL, DATE_ADD(CURDATE(), INTERVAL ? DAY)), ?)',
      [u.email, hash, u.role, u.trialDays ?? null, u.trialDays ?? 0, u.inactive ? 0 : 1]);
    const cols = ['user_id', 'full_name', ...Object.keys(u.p)];
    await conn.query(`INSERT INTO profiles (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      [r.insertId, u.name, ...Object.values(u.p)]);
    id[u.key] = r.insertId;
    console.log(`Seeded ${u.role}: ${u.email} / ${u.password}`);
  }

  // Last month's salaries are already paid; this month is still to be paid (shown in the owner's payroll)
  for (const [k, amt] of [['recep', 22000], ['trainer', 35000], ['trainer2', 30000], ['cleaner', 15000]])
    await conn.query(`INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, paid_at)
      VALUES (?, 'salary', ?, ?, ?, 'paid', 'Bank transfer', ?, DATE_SUB(NOW(), INTERVAL 20 DAY))`,
      [id[k], ym(1), `Salary ${ym(1)}`, amt, 'GTSEED' + id[k] + 'SAL']);

  // [customer, plan, startOffsetDays, endOffsetDays]
  const MEMBERSHIPS = [['cust1', 'Quarterly', -20, 70], ['cust2', 'Monthly', -26, 4], ['cust3', 'Yearly', -100, 265], ['cust7', 'Monthly', -33, -3]];
  for (const [c, plan, s, e] of MEMBERSHIPS)
    await conn.query('INSERT INTO memberships (user_id, plan_name, start_date, end_date) VALUES (?,?,DATE_ADD(CURDATE(), INTERVAL ? DAY),DATE_ADD(CURDATE(), INTERVAL ? DAY))',
      [id[c], plan, s, e]);

  // [customer, plan, price, daysAgo]
  for (const [c, plan, price, ago] of [['cust1', 'Quarterly', 4000, 20], ['cust2', 'Monthly', 1500, 26], ['cust3', 'Yearly', 12000, 100], ['cust7', 'Monthly', 1500, 33]])
    await conn.query(`INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, paid_at)
      VALUES (?, 'membership', DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL ? DAY), '%Y-%m'), ?, ?, 'paid', 'UPI', ?, DATE_SUB(NOW(), INTERVAL ? DAY))`,
      [id[c], ago, `${plan} membership`, price, 'GTSEED' + id[c] + 'MEM', ago]);

  // Personal Training is booked by the month: one booking, plus one session for each day it covers (Monday to Saturday here).
  const [[{ d: todayStr }]] = await conn.query('SELECT CURDATE() AS d');
  const addDays = (str, n) => { const d = new Date(str + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const monthEnd = (str) => { const [y, m, d] = str.split('-').map(Number); return new Date(Date.UTC(y, m, d - 1)).toISOString().slice(0, 10); };
  const NAME = { trainer: 'Ravi Kumar', trainer2: 'Sana Khan' };
  // [trainer, customer, startOffsetDays, start, end, monthlyFee, paid, offsetsToSkip]
  const PLANS = [
    ['trainer', 'cust1', -3, '07:00', '08:00', 15000, true, []],
    ['trainer', 'cust2', -2, '18:00', '19:00', 15000, false, []],           // has a cash payment waiting to be confirmed
    ['trainer2', 'cust2', 1, '09:00', '10:00', 12000, false, [8, 9]],       // Sana is on approved leave on days +8 and +9
  ];
  let movable = null;
  for (const [t, c, startOff, start, end, fee, paid, skip] of PLANS) {
    const startDate = addDays(todayStr, startOff);
    const endDate = monthEnd(startDate);
    const [plan] = await conn.query(
      `INSERT INTO pt_plans (customer_id, trainer_id, start_date, end_date, start_time, end_time, weekdays, fee, paid) VALUES (?,?,?,?,?,?,?,?,?)`,
      [id[c], id[t], startDate, endDate, start, end, '1,2,3,4,5,6', fee, paid ? 1 : 0]);
    for (let date = startDate; date <= endDate; date = addDays(date, 1)) {
      const offset = Math.round((Date.parse(date) - Date.parse(todayStr)) / 86400000);
      if ((new Date(date + 'T00:00:00Z').getUTCDay() || 7) === 7 || skip.includes(offset)) continue;
      const [s] = await conn.query(
        'INSERT INTO pt_sessions (trainer_id, customer_id, plan_id, session_date, start_time, end_time, status) VALUES (?,?,?,?,?,?,?)',
        [id[t], id[c], plan.insertId, date, start, end, offset < 0 ? 'completed' : 'scheduled']);
      if (!movable && t === 'trainer' && c === 'cust1' && offset >= 2) movable = { id: s.insertId, date };
    }
    const description = `Personal Training with ${NAME[t]}, ${startDate} to ${endDate}`;
    if (paid)
      await conn.query(`INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, plan_id, paid_at)
        VALUES (?, 'pt', ?, ?, ?, 'paid', 'UPI', ?, ?, DATE_SUB(NOW(), INTERVAL 2 DAY))`,
        [id[c], startDate.slice(0, 7), description, fee, 'GTSEED' + plan.insertId + 'PT', plan.insertId]);
    else if (t === 'trainer')   // a cash payment waiting for the front desk to confirm
      await conn.query(`INSERT INTO payments (user_id, kind, period, description, amount, status, method, reference, plan_id)
        VALUES (?, 'pt', ?, ?, ?, 'pending', 'Cash', 'CSSEED0001', ?)`,
        [id[c], startDate.slice(0, 7), description, fee, plan.insertId]);
  }

  // One pending time-change request (trainer -> customer) so the approval screen has something to show
  if (movable)
    await conn.query(`INSERT INTO reschedule_requests (session_id, new_date, new_start_time, new_end_time, message) VALUES (?, ?, '08:00', '09:00', 'Gym equipment training that morning')`,
      [movable.id, movable.date]);

  // [user, startOffset, endOffset, message]
  const LEAVE = [
    ['trainer', 5, 6, 'Family function out of town'],
    ['cleaner', 10, 11, 'Visiting hometown'],
    ['recep', 14, 16, 'Cousin wedding'],
  ];
  for (const [u, s, e, msg] of LEAVE)
    await conn.query('INSERT INTO leave_requests (user_id, start_date, end_date, message) VALUES (?,DATE_ADD(CURDATE(), INTERVAL ? DAY),DATE_ADD(CURDATE(), INTERVAL ? DAY),?)',
      [id[u], s, e, msg]);

  // Approved leave: nobody can book Sana Khan on these days
  await conn.query(`INSERT INTO leave_requests (user_id, start_date, end_date, message, status, decided_by)
    VALUES (?, DATE_ADD(CURDATE(), INTERVAL 8 DAY), DATE_ADD(CURDATE(), INTERVAL 9 DAY), 'Workshop out of town', 'approved', ?)`, [id.trainer2, id.owner]);

  // Help & Support demo tickets: [author, message] pairs form the conversation
  const ticket = async (creator, type, subject, ownerOnly, status, messages) => {
    const [r] = await conn.query('INSERT INTO tickets (created_by, type, subject, owner_only, status) VALUES (?,?,?,?,?)',
      [id[creator], type, subject, ownerOnly ? 1 : 0, status]);
    for (const [author, body] of messages)
      await conn.query('INSERT INTO ticket_messages (ticket_id, author_id, body) VALUES (?,?,?)', [r.insertId, id[author], body]);
  };
  await ticket('cust2', 'staff', 'About trainer Ravi Kumar: sessions starting late', false, 'open',
    [['cust2', 'Both of my last two sessions started about 15 minutes late.']]);
  await ticket('cust1', 'equipment', 'Treadmill is making a loud noise', false, 'in_progress',
    [['cust1', 'One of the treadmills near the window makes a grinding sound when the speed goes above 8.'],
     ['recep', 'Thanks for telling us. That treadmill is marked for repair and a technician is booked.']]);
  await ticket('trainer', 'salary', "This month's salary is not credited yet", true, 'open',
    [['trainer', 'The salary for this month has not reached my account yet. Could you please check?']]);

  // [name, category, quantity]
  const EQUIPMENT = [
    ['Treadmill', 'Machine', 6], ['Elliptical Cross Trainer', 'Machine', 3], ['Leg Press Machine', 'Machine', 2],
    ['Lat Pulldown Machine', 'Machine', 2], ['Cable Crossover', 'Machine', 1], ['Rowing Machine', 'Machine', 3],
    ['Stationary Bike', 'Machine', 5], ['Olympic Barbell', 'Bar', 8], ['EZ Curl Bar', 'Bar', 3], ['Trap Bar', 'Bar', 1],
    ['Bumper Plate 10 kg', 'Plates', 16], ['Iron Plate 20 kg', 'Plates', 12], ['Iron Plate 5 kg', 'Plates', 20],
    ['Battle Rope', 'Rope', 4], ['Skipping Rope', 'Rope', 15], ['Dumbbell 10 kg', 'Weights', 10], ['Kettlebell 16 kg', 'Weights', 8],
    ['Adjustable Bench', 'Bench', 6], ['Squat Rack', 'Bench', 3], ['Yoga Mat', 'Accessory', 25], ['Resistance Band', 'Accessory', 20],
  ];
  const eq = {};
  for (const [name, cat, qty] of EQUIPMENT) {
    const [r] = await conn.query('INSERT INTO equipment (name, category, quantity) VALUES (?,?,?)', [name, cat, qty]);
    eq[name] = r.insertId;
  }
  // [equipment, units, issue]
  for (const [name, units, issue] of [['Treadmill', 1, 'Belt slipping'], ['Leg Press Machine', 1, 'Seat adjuster stuck'], ['Battle Rope', 1, 'Frayed end']])
    await conn.query('INSERT INTO maintenance_tasks (equipment_id, units, issue, reported_by) VALUES (?,?,?,?)', [eq[name], units, issue, id.recep]);
  await conn.query(`INSERT INTO equipment_orders (name, category, quantity, note, status, requested_by) VALUES
    ('Smith Machine', 'Machine', 1, 'For the strength zone', 'requested', ?),
    ('Bumper Plate 15 kg', 'Plates', 8, 'Expected next week', 'ordered', ?)`, [id.recep, id.owner]);

  await conn.end();
  console.log('Done.');
})().catch((e) => { console.error('Seed failed:', e.message); process.exit(1); });
