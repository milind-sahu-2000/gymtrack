# GymTrack: React + Node.js + MySQL

Roles: owner, receptionist, trainer, customer, cleaner. Each logs in and lands on their own dashboard.

Demo logins (created by `npm run seed`):
| Role | Email | Password |
|---|---|---|
| owner | owner@gymtrack.com | Owner@123 |
| receptionist | reception@gymtrack.com | Reception@123 |
| trainer | trainer@gymtrack.com | Trainer@123 |
| trainer (2nd) | trainer2@gymtrack.com | Trainer@123 |
| customer | customer@gymtrack.com | Customer@123 |
| customer (2nd) | customer2@gymtrack.com | Customer@123 |
| customer (no PT yet) | customer3@gymtrack.com | Customer@123 |
| cleaner | cleaner@gymtrack.com | Cleaner@123 |

## Run it
```
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env  (set DB_PASS; DB_NAME=gymtrack)
npm run seed              # DEV ONLY: drops and recreates ALL tables, adds demo data
npm start                 # http://localhost:5000

cd ../frontend            # second terminal
npm install
npm run dev               # http://localhost:5173
```
<!-- ## GitHub Pages deployment
**Public site:** https://milind-sahu-2000.github.io/gymtrack/

The public React frontend is built and deployed automatically whenever changes are pushed to `main`. GitHub Pages is configured to use GitHub Actions; if you need to enable it again, open **Settings → Pages → Build and deployment** and select **GitHub Actions**.

GitHub Pages hosts only the static frontend. The Express API and MySQL database are not hosted yet and must be deployed separately before sign-in or other API features can work. Once you have a real, publicly reachable API URL, add a repository variable named `VITE_API_URL` with that API's base URL (without an example or placeholder URL), then run the **Deploy GymTrack to GitHub Pages** workflow from the Actions tab so the frontend rebuilds with it. Set the deployed backend's `CORS_ORIGIN` to `https://milind-sahu-2000.github.io`. Until then, the live login page reports that its API is not configured. Never put database credentials or JWT secrets in frontend variables; use your backend host's secret manager.

**Upgrading an existing database without losing data:** run `npm run migrate` in `backend` (it only adds what is missing and can be run more than once). Take a backup first: `mysqldump -u root -p gymtrack > gymtrack-backup.sql`. Only use `npm run seed` on a fresh, empty setup, because it wipes all tables. -->

## Pages
- **Dashboard** (every role): sidebar layout, a card per section using the full screen width.
- **People** (owner, receptionist): tabs for Customers, Trainers, Cleaners, and Front desk (owner only). Each tab has its own search, an Add button for that role, and columns that suit the role (customers show membership or trial status). The owner can deactivate and reactivate people (nothing is ever deleted); owner and receptionist can restart an expired customer's trial. The dashboards show count tiles that open these tabs. The receptionist cannot see or open the owner or other receptionists.
- **My clients** (trainer): a read-only grid of the customers who have booked with that trainer, with their weight goal and session counts. No contact, membership or payment details.
- **Trainers** (customer): a grid of trainers with *Book this trainer*, *Details* and *Complaint* (which raises a Help & Support ticket).
- **Inventory** (customer, owner, receptionist): machines, bars, plates, ropes and more, with total, available and under-maintenance counts. Customers can only view. Owner and receptionist can put units under maintenance, mark them fixed, order new equipment (requested, ordered, received; received adds the stock) and add or remove equipment.

## Help & Support (sidebar, below Payments)
- Every role except the owner can raise a ticket (equipment or facility, staff or trainer behaviour, payment issue, salary for staff, other). Each ticket is a conversation thread.
- **Owner and receptionist** answer and resolve tickets: reply, mark in progress, resolve. The person who raised a ticket can reply and reopen it.
- **Privacy rules:** salary tickets, any ticket raised by the receptionist, and any ticket the person marks "Only the owner should see this" are visible to the owner only. The receptionist can never answer their own ticket.
- A customer's **Complaint** button on a trainer card now raises a ticket of type "Staff or trainer behaviour". The old separate complaints list was replaced by this.
- The **Contact the owner** card shows only the owner's name, photo, email and phone. The server never sends the owner's address, birthday or emergency contact.

## Payments page (sidebar, below Inventory)
- **Customer:** buys or extends a membership (Monthly, Quarterly, Half-yearly, Yearly), pays the fee for PT sessions, and sees payment history. Prices are in `PLAN_PRICES` at the top of `backend/app.js`. A PT session's fee is the trainer's PT charge at the time it is booked (the free 2-day PT trial is free).
- **Staff (receptionist, trainer, cleaner):** monthly compensation, salary history and printable payslips. Trainers also see the PT payments received from customers and fees still pending. The old "My pay" box on the dashboards is gone.
- **Owner:** whether each customer has paid (membership and PT fees), a monthly payroll with a "Pay salary" button per staff member, payslips, and all transactions. Monthly salary is set on a staff member's profile (visible and editable by the owner only).
- **Cash:** customers can also choose **Cash** at checkout (for paying at the front desk). It stays **pending** and gets a code; owner or receptionist see it under "Cash payments to confirm" (Payments page, and on their dashboard when something is waiting) and press **Got the cash** (the membership starts, or the PT sessions are marked paid) or **Decline**. The customer can cancel an unconfirmed request. When the owner pays a salary in cash it is recorded as paid straight away.
- **The payment gateway is a demo.** No real money moves and no card details are collected. `chargeGateway()` in `backend/app.js` is the single place to replace with Razorpay or Stripe (create an order, verify the payment signature on the server).

## Receipts, reminders and renewals
- **Receipts:** every paid membership or Personal Training payment has a printable receipt (with the receipt number, date, method, reference and, for cash, who received it). Customers open them from their payment history; the owner from All transactions; and when owner or receptionist confirm a cash payment the receipt opens straight away so it can be printed for the customer. Put your gym's name, address and phone in `GYM_NAME`, `GYM_ADDRESS` and `GYM_PHONE` in `backend/.env`. These receipts are not GST tax invoices. Salary has payslips instead.
- **Reminders (customers):** banners at the top of every page when a membership ends within 7 days or ended in the last 30, when the free gym trial has 2 days or less left, and when a Personal Training booking ends within 5 days. Each has a button (Renew, Buy membership, Book again) and can be dismissed for the visit. They are in-app only; no emails or SMS are sent.
- **Renewals to follow up (owner and receptionist dashboards):** members whose membership ends in the next 7 days, ended in the last 7 days, or whose free trial ends in the next 2 days, each with a tap-to-call phone number and a link to their profile.

## Passwords and deactivating people
- **Change password:** every role has a Password card at the bottom of their dashboard. It asks for the current password, then the new one twice (8 to 72 characters). Password reset (for a forgotten password) is not built yet.
- **Deactivate instead of delete:** the owner deactivates a person from the People page (or their profile). They can no longer log in, and it takes effect even if they are already logged in. They disappear from booking lists, the owner card and trainer clients, but their sessions, payments and tickets are kept. People shows them under **Show deactivated** with a **Reactivate** button. Deactivating a customer cancels their active bookings and upcoming sessions and declines their pending cash payments. A trainer with upcoming sessions cannot be deactivated until those are cancelled or moved. The owner cannot deactivate themselves. A deactivated person's email stays taken, so reactivate them instead of adding them again.

## Free gym trial
- A new customer starts with a free 3-day gym trial. The customer dashboard shows the days left.
- Saving a membership for them (owner or receptionist, on their profile) ends the trial and keeps the account.
- When the trial ends with no membership, the customer can no longer log in, but they stay in the People list marked **Expired**. Owner and receptionist can press **Restart 3-day trial** (in the list or on the profile) to give another 3 days.
- Demo customers: `customer4@gymtrack.com` is on a trial with 2 days left; `customer5@gymtrack.com` is expired.

## Profile pictures
Clicking the picture on a profile card opens it large with a close button (not in lists). Choosing a new picture opens a crop window: drag to move, slider to zoom; the picture is saved as a square.

## Personal Training is booked by the month
- A booking is one trainer, one daily time slot (for example 7:00 to 8:00 am), a start date and the weekdays chosen (Monday to Saturday by default). It runs for one month from the start date and creates a session on each chosen day.
- The monthly fee is the trainer's **Personal Training charge per month** (set on their profile). It is paid once per booking on the Payments page (UPI, Card, Netbanking or Cash), and the trainer sees it under money received.
- Days when the trainer is on approved leave are skipped. If the trainer or the customer already has something at that time on any other day, the booking is refused and says which day.
- **Cancel or move:** customers can cancel or move their own upcoming sessions, or cancel a whole booking (all upcoming sessions are cancelled, an unpaid fee is no longer due, and a paid fee is not refunded automatically). Owner and receptionist can do the same for anyone: from Today's Personal Training on their dashboard, or from a customer's profile under People. Past sessions cannot be changed. Trainers still ask the customer to approve a change.
- The free 2-day trial is still a single slot on two days in a row, and is free.

## Booking rules
- Every PT has a start and an end time (max 3 hours).
- A trainer cannot be booked when they already have a PT that overlaps that time, or on days of an approved leave.
- A customer cannot have two overlapping PTs either.
- The same checks run when a trainer asks to move a session and again when the customer approves.
- **Free 2-day trial:** each customer gets one. When booking a trainer they can tick the trial box, which books the same time on the chosen day and the next day.

## What each role can do
- **owner**: sees everything. Opens any profile to edit details, set a customer's membership, and add or change monthly pay. Approves leave from receptionist, trainer and cleaner. Adds any kind of user (including owners and receptionists) and deletes users. Books PT sessions. Manages inventory, maintenance and orders.
- **receptionist**: adds customers, trainers and cleaners (not owners or receptionists), opens and edits profiles and memberships of everyone except the owner (no pay access). Approves trainer and cleaner leave. Books PT sessions. Manages inventory, maintenance, orders and complaints. Applies for leave (approved by the owner).
- **trainer**: PT counts and PT charge, today's schedule, "Mark done", asks the customer to approve a new time for a session, applies for leave.
- **customer**: membership plan (from/to, active or expired), trainer grid, booking and free trial, approves or declines trainer time-change requests, views inventory, edits own profile (height, weight, target weight).
- **cleaner**: own profile and pay, applies for leave.

Everyone can add or change their own profile picture; owner and receptionist can change anyone's. Pictures are cropped square and shrunk in the browser before saving. The people and equipment lists have search boxes, and logging out asks for confirmation.

Profiles are read-only until you press "Edit profile". A trainer's PT charge can only be changed by the owner or receptionist.

## Backend routes
Auth/profile: POST /login · GET/PUT /me · GET /me/membership
Trainer: GET /trainer/summary|today|upcoming|requests · PATCH /trainer/sessions/:id/complete · POST /trainer/sessions/:id/reschedule
Trial: POST /people/:id/restart-trial (owner, receptionist) · GET /me/membership now returns { membership, trial_days_left }
Personal Training: GET /customer/training · POST /customer/plans · POST /plans · GET /people/:id/training · POST /sessions/:id/cancel · POST /sessions/:id/move · POST /plans/:id/cancel
Customer: POST /customer/sessions (free trial only) · GET /customer/trial · GET /customer/requests · POST /customer/requests/:id/respond · GET /trainers
Trainer: GET /trainer/clients
Front desk (owner + receptionist): GET /sessions/today · GET /people?role= · POST /sessions · GET /directory · GET/PUT /people/:id · PUT /people/:id/membership
Inventory: GET /inventory (owner, receptionist, customer) · POST /inventory · DELETE /inventory/:id · GET/POST /maintenance · PATCH /maintenance/:id/done · GET/POST /equipment-orders · PATCH /equipment-orders/:id/advance
Leave: POST /leave · GET /leave/mine · GET /leave/requests · POST /leave/:id/decide
Add users: POST /users (owner: any role; receptionist: customer, trainer, cleaner only)
Photos: PUT /me/photo · PUT /people/:id/photo (owner, receptionist)
Help & Support: GET /owner-card · GET/POST /tickets · GET /tickets/:id · POST /tickets/:id/messages · PATCH /tickets/:id/status
Receipts and reminders: GET /payments/receipt/:reference · GET /customer/reminders · GET /memberships/expiring
Cash: GET /payments/cash/pending · POST /payments/cash/:code/confirm|decline (owner, receptionist) · POST /payments/customer/cash/:code/cancel
Payments: GET /payments/customer · POST /payments/customer/membership · POST /payments/customer/pt · GET /payments/staff · GET /payments/owner/overview · GET /payments/owner/payroll?period= · POST /payments/owner/salary
Passwords and accounts: POST /me/password · POST /owner/users/:id/deactivate · POST /owner/users/:id/reactivate
Owner only: GET /owner/people/:id/payments · PUT /owner/payments

`app.js` is kept separate from `server.js` so it can be wrapped for AWS Lambda later.
