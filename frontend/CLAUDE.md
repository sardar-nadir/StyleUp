# StyleUp frontend

Next.js UI and server gateway on port 3010. Read `../CLAUDE.md` and the
backend handover before building screens.

- Call the API only through same-origin paths (`/api/v1/...`, `/api/auth/...`).
  Never hard-code `localhost:3001` or add CORS.
- The server proxy reads the dedicated gateway key. Keep database access and
  database, Better Auth, email and R2 credentials in the backend.
- `npm run check` before calling work done. npm only.
