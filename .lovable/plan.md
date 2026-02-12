

# Email Reminder App

## Overview
A clean, modern web app where authenticated users can create email reminders that get sent at a scheduled time. Built with Lovable Cloud (Supabase) for backend, auth, and email delivery.

## Design System
- **Primary color**: Blue (#2563EB style)
- **Layout**: White card-based UI on light gray background
- **Typography**: Inter font
- **Style**: Rounded corners, soft shadows, minimal and professional
- **Responsive**: Mobile-first, adapts to desktop

## Authentication
- Email/password sign up and login
- Simple auth pages with the same clean card styling
- Users only see their own reminders

## Screen 1: Create Reminder
A form inside a white card with:
- Reminder Title (text input)
- Message (textarea)
- Send to Email (email input)
- Date picker + Time picker (side by side)
- Timezone dropdown (default: Africa/Accra GMT)
- Repeat dropdown (None, Daily, Weekly, Monthly)
- Priority selector (Low / Normal / High toggle buttons)
- **Schedule Reminder** button (blue primary)
- **Test Email** button (outlined secondary)
- Helper text: "We'll send an email at the scheduled time."

## Screen 2: My Reminders List
- Header with "My Reminders" title and search icon
- Search bar to filter reminders by title
- Filter tabs: All | Scheduled | Sent | Failed
- Reminder cards showing title, date/time, and status badge (color-coded)
- 3-dot menu on each card: Edit, Delete, Duplicate
- Floating blue "+" button to create new reminder

## Screen 3: Success Confirmation
- Green checkmark icon
- "Reminder Scheduled!" heading
- Preview of reminder title and scheduled date/time
- **Create Another** button (blue primary)
- **View Reminders** button (outlined)

## Database (Supabase)
- `reminders` table: id, user_id, title, message, email, scheduled_datetime, timezone, repeat_type, priority, status (scheduled/sent/failed), created_at
- Row-level security so users only access their own reminders
- User profiles table for auth

## Backend Logic
- **Edge function: send-reminder** — Checks for due reminders every minute via pg_cron, sends emails using Resend API, updates status to sent/failed
- **Edge function: send-test-email** — Sends a test email immediately for preview
- Handles repeat logic (reschedules daily/weekly/monthly reminders after sending)

## Email Delivery
- Uses Resend API for sending emails
- Email contains reminder title, message, and scheduled time
- User will need to add their Resend API key as a secret

## Navigation Flow
- `/auth` — Login/Signup
- `/` — Create Reminder (default landing after login)
- `/reminders` — Reminders List
- `/success` — Success screen (after scheduling)

