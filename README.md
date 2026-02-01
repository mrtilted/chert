# Chert Chat

Simple private chat: admin-controlled rooms and users, Master/Slave sync, WebSocket-only, PWA with push notifications.

## Structure

- **server** – Bun.js Master/Slave WebSocket server + PostgreSQL + admin HTTP API
- **client** – React PWA (Vite), room list + chat + emoji, offline sync
- **admin** – React admin panel (users, rooms, room members)

## Quick start

1. **PostgreSQL**: Create a database and set `DATABASE_URL` in `server/.env`.

2. **Server** (Master):
   ```bash
   cd server && bun install && bun run migrate && bun run dev
   ```
   Create an admin user in DB (e.g. with role `admin`):
   ```sql
   INSERT INTO users (username, password_hash, nickname, role)
   VALUES ('admin', '<bcrypt-hash>', 'Admin', 'admin');
   ```
   Generate bcrypt hash (e.g. with Bun): `Bun.password.hash('yourpassword', { algorithm: 'bcrypt', cost: 10 })`.

3. **Client**:
   ```bash
   cd client && bun install && bun run dev
   ```
   Set `VITE_MASTER_WS_URL=ws://localhost:3000/ws` in `client/.env`.

4. **Admin**:
   ```bash
   cd admin && bun install && bun run dev
   ```
   Set `VITE_API_URL=http://localhost:3000` in `admin/.env`. Log in with the admin user, then create users and rooms and add users to rooms.

## Config (.env)

- **server**: `PORT`, `MODE=master|slave`, `DATABASE_URL`, `MASTER_WS_URL` (slaves), `JWT_SECRET`, `SLAVE_SECRET`, `VAPID_*` (push).
- **client**: `VITE_MASTER_WS_URL`, `VITE_SLAVE_WS_URLS` (comma-separated), `VITE_VAPID_PUBLIC_KEY` (optional, for push).
- **admin**: `VITE_API_URL` (e.g. `http://localhost:3000`).

## Slave

Run a second server with `MODE=slave`, its own `DATABASE_URL` (local PostgreSQL), and `MASTER_WS_URL=ws://master-host:3000/ws`. Clients try Master first, then Slaves from `VITE_SLAVE_WS_URLS`.
