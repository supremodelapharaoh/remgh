# Gentle Reminder

Build a modern responsive web app called "Email Reminder".

CORE FUNCTION:
Users can create reminders that send an email at a scheduled time.

TECH REQUIREMENTS:
- Mobile + Desktop responsive
- Clean modern UI
- White card layout
- Blue primary buttons
- Rounded corners
- Soft shadows
- Font: Inter or similar

SCREENS REQUIRED:

1) CREATE REMINDER SCREEN
Fields:
- Reminder Title (text)
- Message (textarea)
- Email Address (email input)
- Date Picker
- Time Picker
- Timezone dropdown (Default Africa/Accra GMT)
- Repeat dropdown (None, Daily, Weekly, Monthly)
- Priority selector (Low, Normal, High)

Buttons:
- Schedule Reminder (Primary)
- Send Test Email (Secondary)

---

2) REMINDERS LIST SCREEN
Show:
- Reminder Title
- Date & Time
- Status Badge (Scheduled, Sent, Failed)
- 3-dot menu (Edit, Delete, Duplicate)

Include:
- Search bar
- Filter tabs (All, Scheduled, Sent, Failed)
- Floating + Button to add reminder

---

3) SUCCESS SCREEN
Show:
- Green success check icon
- "Reminder Scheduled"
- Reminder details preview
Buttons:
- Create Another
- View Reminders

---

FUNCTIONAL LOGIC:
- Store reminders in database
- Background scheduler checks reminders every minute
- When time matches → send email
- Update status after sending

---

EMAIL:
- Use SMTP or email API placeholder
- Include Reminder Title + Message + Time

---

DATABASE FIELDS:
id
title
message
email
scheduled_datetime
timezone
repeat_type
priority
status
created_at

---

Make the UI clean, minimal, professional, and production ready.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4f83f7b6-acb6-48b1-be99-193f0ed9738d).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
