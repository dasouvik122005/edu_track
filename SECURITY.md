# Security Policy

## Supported Versions

Only the latest version of EduTrack is supported with security updates.

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |

## Reporting a Vulnerability

We take the security of EduTrack seriously. If you find any security vulnerability, please do not report it in public issues. Instead, please contact the maintainer directly or file a private security report on GitHub.

Once a report is received:
1. We will acknowledge receipt of your vulnerability report within 48 hours.
2. We will investigate the issue and coordinate a fix.
3. A security advisory and update will be published to resolve the concern.

## Security Practices for EduTrack

EduTrack is designed to run entirely in the browser as a static application:
- **No Server Backend**: Data is parsed client-side using browser APIs. No student details or credentials are sent to external third-party servers (except standard requests to Google Sheets for data sync).
- **Static Credentials**: The application relies on configurations inside `config.js` or browser overrides in `localStorage`. Ensure `config.js` is not committed with production credentials if hosted on a public server.
- **Google Sheets Permissions**: We require spreadsheets to be shared as "Anyone with the link can view". Do not share edit/write access, and ensure that only public spreadsheet links (view-only) are mapped.
