# SMIRS — School Management Information and Reporting System

A traditional multi-page school website with a **PHP 8.0+ backend**, a **MySQL 8.0.16+ or MariaDB 10.2.1+ database**, and a responsive **HTML/CSS/JavaScript** interface. Website sections have their own `index.php?page=...` URLs and use normal browser navigation and page loads. JavaScript is used for interactive forms and dashboard charts, not to replace the website's page navigation. These database versions enforce the `CHECK` constraints used by SMIRS. The bundled XAMPP MariaDB 10.4.32 database is supported. Dashboard trend charts use locally hosted Chart.js.

## Run the system with XAMPP

1. Start **Apache** and **MySQL** in the XAMPP Control Panel. The bundled MariaDB 10.4.32 database is compatible; older MariaDB versions must be 10.2.1 or later for enforced `CHECK` constraints.
2. Visit **http://localhost/web-smirs/**.
3. On first launch, follow the setup screen to create the 20-table `school_mis_reporting_db` database, your administrator account, and five individual example role accounts. Choose a strong administrator password of at least 12 characters. The administrator is active immediately and can sign in without approval; initial administrator setup is available only until an administrator account exists, even if staff accounts are already in the database.
4. Sign in with the administrator account you created. The five example accounts' **random temporary passwords are displayed once** after first sign-in; share each privately with the intended user. Every example account must set a personal password before gaining access to the system.
5. Staff can open **http://localhost/web-smirs/register.php**, select their role, and request an individual account. Pending requests appear as a notice on the administrator dashboard and a count beside **User management**; while the administrator is signed in, new requests are checked automatically every 30 seconds. In **User management**, review the requested role, update the name and username as needed, and select **Approve & activate** before the staff member can sign in to their role-specific dashboard.

The default settings in [`config.php`](config.php) are for a local XAMPP installation (`127.0.0.1:3306`, MySQL user `root`, blank password); never expose those defaults to a network. They can be overridden with the `SMIRS_DB_HOST`, `SMIRS_DB_PORT`, `SMIRS_DB_NAME`, `SMIRS_DB_USER`, and `SMIRS_DB_PASS` environment variables.

You can also open **http://localhost/web-smirs/install.php** directly. Installation is idempotent: the installer creates missing schema, does not erase school data, and allows one initial administrator to be created only when no administrator exists. Existing non-admin staff accounts do not prevent this first-time setup.

## Deploy to shared PHP/MySQL hosting

1. Choose hosting with a supported PHP version (PHP 8.0 or later), the `pdo_mysql` and `mbstring` extensions, MySQL 8.0.16+ or MariaDB 10.2.1+, and Apache/LiteSpeed `.htaccess` support (or an equivalent way to deny access to private files). Point your domain or subdomain to a folder that the hosting provider serves over HTTPS.
2. Create a database and a dedicated runtime database user in the hosting control panel. Shared hosts commonly prefix database and user names; use the exact names shown in the control panel. Create a separate setup user if your provider supports it.
3. Upload the application files and folders to the domain's document root. Keep the included `.htaccess` file: on Apache-compatible hosting it disables directory listings and blocks direct web access to configuration, schema, documentation, environment, and backup files. After setup, restrict access to or remove `install.php`.
4. Configure the runtime database connection in your hosting provider's PHP environment settings using `SMIRS_DB_HOST`, `SMIRS_DB_NAME`, `SMIRS_DB_USER`, and `SMIRS_DB_PASS`. Set `SMIRS_DB_PORT` if the provider uses a non-standard port. Do not use the local XAMPP defaults or a MySQL `root` account online. The runtime account only needs `SELECT`, `INSERT`, and `UPDATE` on this database; do not grant it schema/user administration, `DELETE`, `FILE`, or global privileges.
5. For initial setup, preferably create a separate setup account and configure `SMIRS_DB_SETUP_USER` and `SMIRS_DB_SETUP_PASS`. The installer uses these credentials for installation; the rest of the application uses the `SMIRS_DB_*` runtime account. Grant the setup account only `CREATE`, `ALTER`, `INDEX`, `REFERENCES`, and `TRIGGER` on this database, plus `SELECT`, `INSERT`, and `UPDATE` for setup data. Pre-create the database in the hosting panel so neither account needs database-creation privileges. If setup credentials are omitted, the runtime account is used for installation and must temporarily have those setup permissions. Once setup is complete, restrict or remove public access to `install.php`, remove the setup password from the PHP environment, and revoke the setup account's privileges while retaining the account itself (the audit triggers may use it as their database definer). If your host does not support environment variables, set equivalent values privately in `config.php` and do not share that file.
6. Set `SMIRS_BOOTSTRAP_EXAMPLE_ACCOUNTS=0` so setup creates only your real administrator account, not demo staff accounts. This setting must be present in the PHP environment before first-time setup. If the host does not allow PHP environment variables, change the private fallback value in `config.php` to `0` before uploading.
7. Before opening the public site for the first time, temporarily enable the host's directory password protection for the application folder. While it is protected, visit `/install.php` and create the administrator account. The installer will use a database already created in the hosting panel; it only attempts `CREATE DATABASE` when it cannot connect to the configured database. After setup, confirm administrator sign-in, then restrict access to or remove the installer and remove the temporary directory protection.
8. Confirm HTTPS is active. Keep the included access restrictions in place, set up regular database backups, and keep application and PHP versions updated.

New staff can then request an account from `/register.php`; the administrator approves registrations in **User management** before staff can sign in. The system does not provision a hosting account, domain, email delivery, or backups automatically.

## What is included

- Authenticated, session-based sign-in; one-way password hashes; per-role access; CSRF protection; inactive-account enforcement.
- Six roles: Administrator, Head Teacher, Deputy Head Teacher, Director of Studies, Bursar, and Board Member.
- A public registration page with a role selector for the five non-administrator roles. New accounts are inactive until an administrator reviews the requested role and selects **Approve & activate** in User management. The registration page checks for approval and tells the staff member when they can sign in. Administrator accounts can only be created by the installation process or an existing administrator.
- Administrator-managed accounts, terms, classes, indicators, summary data, and system configuration; Head Teachers manage statutory returns. Users can change their password after signing in, and administrators can issue one-time password resets.
- Summary records are entered manually by administrators as a stand-in until operational-system synchronization is configured. Staff roles can view their permitted summaries but cannot create or edit them; indicator values remain read-only and are not automatically populated by the current application.
- Data visibility follows the access matrix: Head Teachers and Board Members can view all summary domains; other staff roles see only the domains granted to them. Alert acknowledgement is limited to the four data-entry roles and their assigned domains.
- Termly enrolment, attendance, academic, financial, staffing, and discipline summaries.
- School-wide or class-specific indicator values, automatically calculated target variances, and threshold alerts.
- Executive dashboards, charts, unacknowledged alerts, and statutory-return tracking.
- Responsive dashboard trend visualizations rendered with locally hosted Chart.js.
- On-screen school reports and downloadable CSV files, which open in spreadsheet software.
- Audited sign-ins, indicator entries, account and reference-data changes, return updates, and alert acknowledgements.
- Security headers and hardened session cookies; each API request re-checks that the signed-in account still exists and is active.
- Database-enforced numeric bounds and append-only audit records (the installer adds database triggers that reject audit-row updates and deletes).

External system synchronization is **not falsely represented as implemented**: the Data Sources section records operator-reported status and the interface clearly notes that this alone does not import data. Likewise, scheduled delivery, PDF/Word exports, email, and self-service password recovery require infrastructure that this standalone XAMPP installation does not provide. Password resets from the administrator create a new random one-time password.

Indicator values are read-only in the current application, consistent with the access matrix. Automatic calculation of indicator values from summary records is not yet implemented.

## Database

The schema is also available as [`schema.sql`](schema.sql) for manual review or import. It creates twenty InnoDB tables: `users`, `terms`, `classes`, `indicators`, `indicator_values`, `enrolment_summaries`, `attendance_summaries`, `academic_summaries`, `financial_summaries`, `staffing_summaries`, `discipline_summaries`, `dashboards`, `dashboard_widgets`, `report_definitions`, `generated_reports`, `scheduled_reports`, `alerts`, `data_sources`, `statutory_returns`, and `audit_logs`.

Use HTTPS and separate setup/runtime database credentials with minimum required privileges when deploying beyond localhost. The application database account does not need schema-administration privileges after installation. Keep independent database backups; they are not created automatically by the application. Audit triggers prevent edits/deletes through ordinary SQL, but a database administrator can still alter the schema or remove the triggers; secure database-administrator credentials and protected backups remain essential.
