# SMIRS Mobile App

SMIRS (School Management Information and Reporting System) is a cross-platform school-management app built with Expo, React Native, and TypeScript. It gives school administrators and staff mobile access to school records, operational dashboards, and reports. The app connects to the PHP API and MySQL database included in this repository.

## Features

- Sign in with an account managed by the school.
- Create the initial administrator account from the access-request screen; later staff access requests require administrator approval.
- Role-based dashboards and permissions for six roles: Administrator, Head Teacher, Deputy Head Teacher, Director of Studies, Bursar, and Board Member.
- School-management screens for students, teachers, attendance, results, fees, reports, and settings.
- Administrator tools to approve or reject access requests, create accounts, manage users, and reset passwords.
- API-enforced access controls; Board Members have read-only access, while data-entry roles can update their permitted areas.

## Technology

- Expo SDK 58, React Native 0.88, React 19, and TypeScript.
- Expo Router for navigation.
- PHP API under `backend/api/` and MySQL schema/migrations under `backend/database/`.

## Requirements

- Node.js and npm.
- XAMPP with Apache, PHP, and MySQL/MariaDB for the local API and database.
- An Android emulator or device. iOS builds require macOS and Xcode.

## Run locally with XAMPP

1. Clone this repository into your XAMPP web root, for example `C:\\xampp\\htdocs\\SMIRS` on Windows.
2. Start Apache and MySQL from the XAMPP Control Panel.
3. In phpMyAdmin, create/select the database and import [`backend/database/schema.sql`](backend/database/schema.sql).
4. Check that the API is responding at `http://localhost/SMIRS/backend/api/index.php?action=health`.
5. Install the JavaScript dependencies from the repository root:

   ```sh
   npm ci
   ```

6. Start Expo:

   ```sh
   npm run start
   ```

   Use the Expo CLI to open the app on an Android emulator or device. You can also use `npm run android` to launch a native Android build.

On an Android emulator, the app defaults to `http://10.0.2.2/SMIRS/backend/api/index.php`, which reaches the XAMPP server on the Windows host. To use a physical phone, copy `.env.example` to `.env`, set `EXPO_PUBLIC_SMIRS_API_URL` to your computer's LAN IPv4 address, and ensure the phone and computer are on the same network. For example:

```env
EXPO_PUBLIC_SMIRS_API_URL=http://192.168.1.50/SMIRS/backend/api/index.php
```

Allow Apache through the computer's firewall if needed, then restart Expo with `npx expo start --clear`. The example above is for local development only; use HTTPS for a deployed server.

The first administrator can be created from **Request access** by selecting **Administrator**. No default demo account is created. Staff can request one of the other roles, and an administrator must approve the request before the staff member can sign in.

For database migrations, scheduled backend tasks, server configuration, and more detailed XAMPP instructions, see [`backend/README_XAMPP.md`](backend/README_XAMPP.md).

## Development commands

```sh
npm run start   # Start Expo
npm run android # Run the Android app
npm run ios     # Run the iOS app (macOS and Xcode required)
npm run web     # Run the Expo web target
npm run lint    # Lint frontend/src
```
