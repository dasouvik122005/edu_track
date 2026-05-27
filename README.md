# 🎓 EduTrack – Smart School Student Management System

EduTrack is a modern, high-fidelity school management dashboard built for administrators. It is designed to visualize student demographics, record attendance, map exam grades, and export professional PDF report cards. 

To lower hosting costs and simplify operations, EduTrack operates in **Google Sheets Sync Mode**—teachers put all class data directly into their own Google Sheets (one sheet per class), and the admin dashboard fetches, parses, and visualizes it instantly with a single click.

---

## 🚀 Key Features

* **Google Sheets Sync Mode**: No expensive server backend or database needed. Sync class details directly from Google Spreadsheets.
* **Blank Slate (No Data Leaks)**: Starts clean with no demo data. The dashboard is populated once you link and sync your spreadsheets.
* **Custom Browser Mappings**: Add, edit, or delete class sheet links directly from the in-app **Settings UI** (saved securely in your browser's local storage).
* **HD PDF Report Card Exporter**: Generates professional, beautiful A4 portrait report cards with grade distributions, custom school branding, and official Teacher/Principal signature lines.
* **Analytics & Performance Tracking**: Automatically calculates class averages, highlights top performers, and warns about at-risk students (average < 50% or attendance < 75%).
* **Admin Security**: Secure admin authentication guard using credentials pre-configured in `config.js`.

---

## 📊 Google Sheets Setup Guide

For the dashboard to sync data correctly, you need to set up one Google Spreadsheet for each class. Inside each spreadsheet, you must create exactly **three tabs** named: `Students`, `Attendance`, and `Marks` (case-sensitive).

> [!IMPORTANT]
> **Sharing Permission Requirement:**
> Each Google Spreadsheet must be shared as **"Anyone with the link can view"** (Viewer access). Without this, client-side browser requests will be blocked.

### Tab 1: `Students`
Define the profiles of students in this class.
* **Required Headers**: `Roll No`, `Full Name`
* **Optional Headers**: `Gender`, `Date of Birth`, `Blood Group`, `Address`, `Parent Name`, `Contact`, `Email`

*Example:*
| Roll No | Full Name | Gender | Date of Birth | Blood Group | Parent Name | Contact |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2026001 | Rajesh Kumar | Male | 2011-04-12 | O+ | Suresh Kumar | 9876543210 |
| 2026002 | Anjali Sharma | Female | 2011-08-23 | A- | Vijay Sharma | 9876543211 |

---

### Tab 2: `Attendance`
Track daily student attendance.
* **Required Headers**: `Roll No`, `Date`, `Status`
* **Optional Headers**: `Remark`
* *Note on Status*: Enter `Present`, `Absent`, or `Late` (case-insensitive, or shorthand `P`/`A`/`L`).

*Example:*
| Roll No | Date | Status | Remark |
| :--- | :--- | :--- | :--- |
| 2026001 | 2026-05-27 | Present | |
| 2026002 | 2026-05-27 | Absent | Sick leave |
| 2026003 | 2026-05-27 | Late | Late by 10 mins |

---

### Tab 3: `Marks`
Track examination scores across subjects.
* **Required Headers**: `Roll No`, `Exam Type` (e.g. `Midterm`, `Final Exam`)
* **Subject Score Columns (0 - 100)**: `Math`, `Science`, `English`, `History`, `Computer`

*Example:*
| Roll No | Exam Type | Math | Science | English | History | Computer |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2026001 | Midterm | 85 | 90 | 78 | 82 | 88 |
| 2026001 | Final Exam | 90 | 92 | 80 | 85 | 91 |

*See pre-formatted template CSV structures under the [templates/](file:///c:/Users/souvi/Desktop/Program/edu_track/templates) folder for a quick reference.*

---

## 🛠️ Installation & Setup

1. **Host or Run Locally**:
   EduTrack is serverless. You can run it by:
   - Double-clicking `login.html` to open it in a web browser.
   - Or running a simple local static server (e.g., Live Server in VS Code, or `npx http-server`).

2. **Configure Security & Defaults**:
   Open [config.js](file:///c:/Users/souvi/Desktop/Program/edu_track/config.js) in a text editor to set up credentials:
   ```javascript
   window.CONFIG = {
     schoolName: "Springfield High School",
     academicYear: "2025-2026",
     adminUsername: "admin",      // Modify to set custom login username
     adminPassword: "admin123",   // Modify to set custom login password
     source: "sheets",
     sheets: []                   // Keep empty; links are added inside the dashboard settings
   };
   ```

3. **Log In**:
   Access `login.html`, and sign in using your pre-configured Admin credentials.

4. **Map Google Sheets**:
   - Go to the **Settings** icon (⚙️) on the bottom left sidebar.
   - Enter your **School Name** and **Academic Year**.
   - Click **➕ Add Class Mapping** for each class, select the class number, and paste the shareable Google Spreadsheet URL.
   - Click **💾 Save Configuration**.

5. **Sync Data**:
   - Click **"🔄 Sync Sheets"** in the topbar.
   - The status bar will show "Syncing..." and update to `Last Synced: [Current Date/Time]` on success. Your dashboard will now render all data dynamically!
