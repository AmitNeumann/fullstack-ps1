/**
 * index.js — Demo application using our mini-framework
 *
 * Run:  node index.js   (or npm start)
 *
 * Test routes:
 *   curl http://localhost:3000/api/hello
 *   curl http://localhost:3000/api/users/42
 *   curl -X POST http://localhost:3000/api/users \
 *     -H "Content-Type: application/json" \
 *     -d '{"name":"Amit"}'
 */

import { createApp } from './src/app.js';

const app = createApp();

// ── Static files (checked before API routes) ─────────────────────────────
app.static('./public');

// ── Creative Feature: Global logging middleware ──────────────────────────
// Runs on EVERY request before the router. Calls next() to pass control
// to the next middleware (and eventually the route handler).
app.use((req, res, next) => {
  console.log(`[LOG] ${req.method} ${req.path}`);
  next();
});

// ── Routes ───────────────────────────────────────────────────────────────

app.get('/api/hello', (req, res) => {
  res.status(200).json({ message: 'Hello World!' });
});

app.get('/api/users/:id', (req, res) => {
  // req.params.id is extracted by the router from the URL segment.
  res.status(200).json({ userId: req.params.id });
});

app.post('/api/users', (req, res) => {
  // req.body is already parsed JSON thanks to parseRequest.js.
  res.status(200).json({ received: true, body: req.body });
});

// ── Start ────────────────────────────────────────────────────────────────
app.listen(3000);
