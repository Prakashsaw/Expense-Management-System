// Uses REACT_APP_SERVER_URL from client/.env when defined (e.g., production Netlify or local override),
// falling back to local backend on port 8000.
export const BASE_URL =
  (process.env.REACT_APP_SERVER_URL || "http://localhost:8000").replace(/\/+$/, "");
