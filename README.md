# Web App Library

A responsive, high-end mobile-lookalike web application that acts as a launcher interface for web shortcuts. Features clean glassmorphism styling, a floating glowing space theme, drag-and-drop shortcut reordering, guest suggestion queue with moderation, and a secure admin control drawer.

## Features

- **Mobile Grid Layout**: Displays shortcuts in a beautiful, responsive 4-column icon grid.
- **Glassmorphism Theme**: Uses blur filters, harmonious gradient backdrops, and interactive animations.
- **Dynamic Time & Signal status**: Top status bar mimics a live phone screen with an active real-time clock.
- **Add Shortcuts**: Open modal that allows users to register a name, URL link, and select between file uploads (handled via `multer`) or icon URLs.
- **Alphanumeric Password Unlock**: Slide up the Admin Panel from the footer and input the password to unlock administrative permissions.
- **iOS-style Jiggle & Delete**: In Admin mode, app icons jiggle dynamically and display a red delete badge to remove the shortcut.
- **Drag & Drop Ordering**: Rearrange apps directly in Edit Mode by dragging, and the new positions automatically persist.
- **Self-contained File Storage**: Active shortcuts and pending moderation requests are persisted in `web-app.json`, while hashed admin credentials are isolated in gitignored `data/admin-auth.json`.

## Installation & Setup

1. **Environment Config**: Create a `.env` file from the template `.env.example`:
   ```env
   PORT=5000
   DATA_FILE_PATH=./web-app.json
   ADMIN_AUTH_FILE_PATH=./data/admin-auth.json
   ADMIN_PASSWORD=your_initial_admin_password
   JWT_SECRET=your_secret_jwt_key
   EMAIL_USER=your_email@gmail.com
   EMAIL_PASS=your_email_app_password
   ```
2. **Install Dependencies**:
   ```bash
   npm install
   ```
3. **Run Server**:
   ```bash
   npm start
   ```

Open `http://localhost:5000` to interact with the launcher shell.
