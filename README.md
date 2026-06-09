# Full-Stack Blogging Platform

A single-project blogging platform with a React frontend, REST API backend, JWT authentication, author-only post management, comments, search, pagination, and a local SQLite database.

## Features

- Sign up and log in with JWT-backed sessions
- Create, read, update, and delete blog posts
- Only the author can edit or delete their own posts
- Public post and comment reading
- Logged-in users can comment on posts
- Frontend search by title/content
- Frontend pagination for the post list
- Responsive UI
- SQLite schema for users, posts, and comments

## Project Structure

```text
client/          React app
server/          Express REST API and SQLite schema
scripts/dev.js   One-command local dev runner
data/            SQLite database location, created at runtime
dist/            Production frontend build output
```

## Setup

```bash
npm install
npm run seed
npm run dev
```

Open `http://127.0.0.1:5173`.

On Windows PowerShell, if `npm` is blocked by execution policy, use `npm.cmd` for the same commands.

The seed command creates two demo accounts:

- `ada@example.com` / `password123`
- `grace@example.com` / `password123`

## Production Build

```bash
npm run build
npm start
```

Open `http://localhost:4000`.

## API Overview

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/posts`
- `GET /api/posts/:id`
- `POST /api/posts`
- `PUT /api/posts/:id`
- `DELETE /api/posts/:id`
- `POST /api/posts/:id/comments`

Protected endpoints require an `Authorization: Bearer <token>` header.

## Database Schema

The schema lives in `server/schema.sql` and defines:

- `users`
- `posts`
- `comments`

SQLite is used so the app runs locally without a separate database service. The schema maps cleanly to PostgreSQL if you want to swap storage later.
