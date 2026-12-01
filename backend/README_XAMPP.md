# SMIRS XAMPP backend

Run commands from the project root unless otherwise stated.

## 1. Create the database

1. Start Apache and MySQL from XAMPP.
2. Open `http://localhost/phpmyadmin`.
3. Import `backend/database/schema.sql`.
4. Confirm the API responds at `http://localhost/SMIRS/backend/api/index.php?action=health`.
5. In the app, open **Request access**, select **Administrator**, and enter the administrator name, email, and password. The account is available for login as soon as it is created. This setup works only before an Administrator exists; afterward, use normal Login.
6. To provision the first administrator from the command line instead, set `SMIRS_ADMIN_EMAIL` and `SMIRS_ADMIN_PASSWORD` in your PowerShell session (use a unique password of at least 12 characters), then run `C:\xampp1\php\php.exe backend\database\seed.php` from the project directory. The script does not create a default demo account.

## 2. Staff roles and existing databases

SMIRS accounts are for these six staff and governance roles: Administrator, Head Teacher, Deputy Head Teacher, Director of Studies, Bursar, and Board Member. Staff may submit a Request Access form from the login screen, but every request stays pending until an Administrator approves or rejects it in the Admin tab. Pending passwords are stored as hashes; approved requests become active accounts only after approval.

Data-entry permissions follow the role model: Head Teachers maintain enrolment and staffing records, Deputy Head Teachers record attendance and discipline figures, Directors of Studies record academic results, and Bursars update school finances. Administrators have full system access, while Board Members have read-only access to reports and dashboards. These permissions are enforced in both the mobile UI and the API.

For an existing database, apply `backend/database/migrations/2026_six_staff_roles.sql`, then `backend/database/migrations/2026_archive_legacy_roles.sql`, then `backend/database/migrations/2026_access_requests.sql` once in phpMyAdmin or with the XAMPP MySQL client. Existing Administrator accounts are renamed to the new role key. Legacy teacher, finance, and parent accounts are archived outside the live `users` table, and their sessions are revoked; legacy records are not assigned a leadership role automatically.

## 3. Connect the app

The web app defaults to `http://localhost/SMIRS/backend/api/index.php`. Android emulators default to `http://10.0.2.2/SMIRS/backend/api/index.php`, which routes to the Windows host. For a physical Android phone (or iOS simulator), copy `.env.example` to `.env` and set `EXPO_PUBLIC_SMIRS_API_URL` to your computer's LAN IPv4 address, for example:

`EXPO_PUBLIC_SMIRS_API_URL=http://192.168.1.50/SMIRS/backend/api/index.php`

Keep the phone and computer on the same network, allow Apache through Windows Firewall, and restart Expo with `npx expo start --clear` after changing `.env`. The Android debug build permits cleartext HTTP for local XAMPP testing; release builds block it. Do not use HTTP for a public production server; deploy HTTPS.

## 4. API

Health check: `http://localhost/SMIRS/backend/api/index.php?action=health`

## 5. Scheduled jobs

Add a Windows Task Scheduler job that runs every 5 minutes:

`C:\xampp1\php\php.exe C:\xampp1\htdocs\SMIRS\backend\api\cron.php`

This processes queued school notifications and scheduled tasks.

## 6. Security before deployment

Set `SMIRS_DB_PASSWORD` and related environment variables, replace wildcard CORS with the deployed app origin, enable HTTPS, rotate the seed password, and place the API behind a real web server policy and backups.
