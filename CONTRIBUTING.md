# Contributing to EduTrack

Thank you for your interest in contributing to EduTrack! Contributions from the community help make this project better for everyone.

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## How Can I Contribute?

### Reporting Bugs
If you find a bug, please create a GitHub Issue. Be sure to include:
- A clear description of the problem.
- Steps to reproduce the issue.
- Details about your environment (browser version, operating system).
- Console log errors, if any.

### Suggesting Enhancements
If you have an idea to improve the dashboard or add a new feature, open an issue detailing:
- The goal or use case of the enhancement.
- How it should work.
- Mockups or designs if applicable.

### Pull Requests
1. Fork the repository and create your branch from `main`.
2. Keep your code clean, well-commented, and formatted.
3. Test your changes locally (ensure HTML/CSS renders correctly and there are no JS console errors).
4. Run `node -c` on any modified JS files to ensure they compile without syntax errors.
5. Commit your changes with clear, descriptive commit messages.
6. Push to your fork and submit a Pull Request.

---

## Technical Architecture Overview

EduTrack is a client-side static web application:
- **Core Stack**: Vanilla HTML5, CSS3, and JavaScript (ES6+).
- **Security**: Authentication checks are handled client-side in `auth.js` by checking active sessions.
- **Data Sync**: The Google Sheets import logic is in `app.js` under `syncGoogleSheets()`. It uses CSV exports via the Google Sheets Visualization API.
