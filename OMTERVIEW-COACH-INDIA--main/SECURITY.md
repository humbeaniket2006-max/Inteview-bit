# Frontend Hardening Notes

- Runtime API configuration now lives in `config.js`; copy `config.example.js` per environment.
- Chart.js and PDF.js are lazy-loaded only when report charts or PDF resume parsing need them.
- Fetch calls use a shared wrapper for consistent failures. Candidate-facing long operations still show the existing button/status loading UI.
- Interview session writes include the backend-issued `sessionToken`.

Residual risk: `admin.html` still asks for a shared admin key in the browser. The backend no longer accepts query-string keys and rate-limits admin routes, but a real admin login should replace the shared key model later.
