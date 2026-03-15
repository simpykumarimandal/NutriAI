const fs = require("fs");
const path = require("path");
const express = require("express");
const Database = require("better-sqlite3");

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "dietplanner.db");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    plan_payload TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE INDEX IF NOT EXISTS idx_plans_user_created ON plans(user_id, created_at DESC);
`);

const insertUserStmt = db.prepare("INSERT OR IGNORE INTO users (username) VALUES (?)");
const getUserStmt = db.prepare("SELECT id, username, created_at FROM users WHERE username = ?");
const insertPlanStmt = db.prepare("INSERT INTO plans (user_id, plan_payload) VALUES (?, ?)");
const getLatestPlanStmt = db.prepare(`
  SELECT p.id, p.plan_payload, p.created_at
  FROM plans p
  INNER JOIN users u ON p.user_id = u.id
  WHERE u.username = ?
  ORDER BY p.id DESC
  LIMIT 1
`);
const getHistoryStmt = db.prepare(`
  SELECT p.id, p.created_at, p.plan_payload
  FROM plans p
  INNER JOIN users u ON p.user_id = u.id
  WHERE u.username = ?
  ORDER BY p.id DESC
  LIMIT ?
`);
const getPlanByIdStmt = db.prepare(`
  SELECT p.id, p.created_at, p.plan_payload
  FROM plans p
  INNER JOIN users u ON p.user_id = u.id
  WHERE u.username = ? AND p.id = ?
  LIMIT 1
`);
const deletePlansStmt = db.prepare(`
  DELETE FROM plans
  WHERE user_id = (SELECT id FROM users WHERE username = ?)
`);

app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "dietplanner-api" });
});

app.post("/api/users/ensure", (req, res) => {
  const username = normalizeUsername(req.body?.username);
  if (!username) {
    res.status(400).json({ error: "username is required" });
    return;
  }

  insertUserStmt.run(username);
  const user = getUserStmt.get(username);
  res.json({ ok: true, user });
});

app.post("/api/plans/save", (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const planPayload = req.body?.planPayload;

  if (!username || !planPayload || typeof planPayload !== "object") {
    res.status(400).json({ error: "username and valid planPayload are required" });
    return;
  }

  insertUserStmt.run(username);
  const user = getUserStmt.get(username);
  if (!user) {
    res.status(500).json({ error: "unable to resolve user" });
    return;
  }

  const result = insertPlanStmt.run(user.id, JSON.stringify(planPayload));
  res.json({ ok: true, planId: result.lastInsertRowid, savedAt: new Date().toISOString() });
});

app.get("/api/plans/latest/:username", (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) {
    res.status(400).json({ error: "username is required" });
    return;
  }

  const plan = getLatestPlanStmt.get(username);
  if (!plan) {
    res.json({ ok: true, planPayload: null });
    return;
  }

  let parsedPayload = null;
  try {
    parsedPayload = JSON.parse(plan.plan_payload);
  } catch (error) {
    parsedPayload = null;
  }

  res.json({
    ok: true,
    planPayload: parsedPayload,
    meta: { id: plan.id, createdAt: plan.created_at },
  });
});

app.get("/api/plans/history/:username", (req, res) => {
  const username = normalizeUsername(req.params.username);
  const limit = clampLimit(req.query.limit);

  if (!username) {
    res.status(400).json({ error: "username is required" });
    return;
  }

  const rows = getHistoryStmt.all(username, limit);
  const items = rows.map((row) => {
    const payload = safeJsonParse(row.plan_payload);
    return {
      id: row.id,
      createdAt: row.created_at,
      summary: payload
        ? {
            dietType: payload.dietType || "unknown",
            cuisineType: payload.cuisineType || "unknown",
            conditionCount: (payload.selectedConditionIds || []).length,
          }
        : null,
    };
  });

  res.json({ ok: true, items });
});

app.get("/api/plans/by-id/:username/:planId", (req, res) => {
  const username = normalizeUsername(req.params.username);
  const planId = Number.parseInt(req.params.planId, 10);

  if (!username || !Number.isInteger(planId) || planId <= 0) {
    res.status(400).json({ error: "valid username and planId are required" });
    return;
  }

  const plan = getPlanByIdStmt.get(username, planId);
  if (!plan) {
    res.status(404).json({ error: "plan not found" });
    return;
  }

  const parsedPayload = safeJsonParse(plan.plan_payload);
  if (!parsedPayload) {
    res.status(500).json({ error: "stored plan payload is invalid" });
    return;
  }

  res.json({
    ok: true,
    planPayload: parsedPayload,
    meta: { id: plan.id, createdAt: plan.created_at },
  });
});

app.delete("/api/plans/latest/:username", (req, res) => {
  const username = normalizeUsername(req.params.username);
  if (!username) {
    res.status(400).json({ error: "username is required" });
    return;
  }

  const result = deletePlansStmt.run(username);
  res.json({ ok: true, deleted: result.changes });
});

app.use(express.static(ROOT_DIR));

app.get("*", (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Diet planner server running at http://localhost:${PORT}`);
});

function normalizeUsername(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "")
    .slice(0, 40);
}

function clampLimit(value) {
  const parsed = Number.parseInt(String(value || "10"), 10);
  if (!Number.isInteger(parsed)) return 10;
  return Math.min(Math.max(parsed, 1), 50);
}

function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}
