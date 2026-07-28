# Web App Library

A responsive, high-end mobile-lookalike web application that acts as a launcher interface for web shortcuts. Features clean glassmorphism styling, a floating glowing space theme, drag-and-drop shortcut reordering, and a secure admin control drawer.

## Features

- **Mobile Grid Layout**: Displays shortcuts in a beautiful, responsive 4-column icon grid.
- **Glassmorphism Theme**: Uses blur filters, harmonious gradient backdrops, and interactive animations.
- **Dynamic Time & Signal status**: Top status bar mimics a live phone screen with an active real-time clock.
- **Add Shortcuts**: Open modal that allows users to register a name, URL link, and select between file uploads (handled via `multer`) or icon URLs.
- **Alphanumeric Password Unlock**: Slide up the Admin Panel from the footer and input the password to unlock administrative permissions.
- **iOS-style Jiggle & Delete**: In Admin mode, app icons jiggle dynamically and display a red delete badge to remove the shortcut.
- **Drag & Drop Ordering**: Rearrange apps directly in Edit Mode by dragging, and the new positions automatically persist in the database.
- **Self-contained DB Init**: On start, the server auto-detects if the PostgreSQL database exists, creates it, runs tables schema initialization, and seeds the initial admin credentials.

## Installation & Setup

1. **Environment Config**: Create a `.env` file from the template `.env.example`:
   ```env
   PORT=5000
   DB_USER=postgres
   DB_PASSWORD=your_postgres_password
   DB_DATABASE=web_app_library_db
   DB_HOST=localhost
   DB_PORT=5432
   ADMIN_PASSWORD=Domm@9090
   JWT_SECRET=your_secret_jwt_key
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
