import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, "data");
const newsPath = path.join(dataDir, "news.json");
const commentsPath = path.join(dataDir, "comments.json");
const booksPath = path.join(dataDir, "books.json");
const filmsPath = path.join(dataDir, "films.json");

function loadEnv() {
  const envPath = path.join(__dirname, ".env");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnv();

const NEWS_KEY = process.env.NEWS_KEY || "vaihda-tama-avain";
const PORT = Number(process.env.PORT || 3000);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  const temporary = `${file}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(temporary, file);
}

function clean(value, max) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function keysMatch(given, expected) {
  const left = Buffer.from(String(given));
  const right = Buffer.from(String(expected));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

const app = express();
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/vendor/vercel-analytics.mjs", (_req, res) => {
  res.sendFile(path.join(__dirname, "node_modules/@vercel/analytics/dist/index.mjs"));
});

app.get("/vendor/vercel-speed-insights.mjs", (_req, res) => {
  res.sendFile(path.join(__dirname, "node_modules/@vercel/speed-insights/dist/index.mjs"));
});

const commentLimits = new Map();
const COMMENT_WINDOW_MS = 10 * 60 * 1000;
const COMMENT_LIMIT = 5;

function commentRateAllowed(ip) {
  const now = Date.now();
  const recent = (commentLimits.get(ip) || []).filter((time) => now - time < COMMENT_WINDOW_MS);
  if (recent.length >= COMMENT_LIMIT) {
    commentLimits.set(ip, recent);
    return false;
  }
  recent.push(now);
  commentLimits.set(ip, recent);
  return true;
}

function looksLikeSpam(message) {
  const text = String(message || "");
  const urlCount = (text.match(/https?:\/\/|www\./gi) || []).length;
  return urlCount > 2 || /(.)\1{9,}/u.test(text);
}

app.get("/api/books", (_req, res) => {
  res.json(readJson(booksPath, []));
});

app.get("/api/films", (_req, res) => {
  res.json(readJson(filmsPath, []));
});

app.get("/api/news", (_req, res) => {
  const items = readJson(newsPath, []);
  items.sort(
    (a, b) =>
      String(b.date).localeCompare(String(a.date)) ||
      String(b.createdAt).localeCompare(String(a.createdAt)),
  );
  res.json(items);
});

app.post("/api/news", (req, res) => {
  const { key, title, date, body, bookId } = req.body || {};
  if (!keysMatch(key || "", NEWS_KEY)) {
    res.status(401).json({ error: "Virheellinen avain." });
    return;
  }

  const books = readJson(booksPath, []);
  const knownIds = new Set(books.map((book) => book.id));
  const linkedBook = clean(bookId, 80);
  const item = {
    id: crypto.randomUUID(),
    title: clean(title, 140),
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(date))
      ? String(date)
      : new Date().toISOString().slice(0, 10),
    body: clean(body, 4000),
    bookId: knownIds.has(linkedBook) ? linkedBook : null,
    createdAt: new Date().toISOString(),
  };

  if (item.title.length < 3 || item.body.length < 10) {
    res.status(400).json({ error: "Otsikko ja teksti ovat liian lyhyet." });
    return;
  }

  const items = readJson(newsPath, []);
  items.push(item);
  writeJson(newsPath, items);
  res.status(201).json(item);
});

app.get("/api/comments", (_req, res) => {
  const items = readJson(commentsPath, []);
  const books = readJson(booksPath, []);
  const titles = Object.fromEntries(books.map((book) => [book.id, book.title]));
  const publicItems = items
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map(({ id, name, message, bookId, createdAt }) => ({
      id,
      name,
      message,
      bookId,
      bookTitle: bookId ? titles[bookId] || null : null,
      createdAt,
    }));
  res.json(publicItems);
});

app.post("/api/comments", (req, res) => {
  const { name, message, bookId, website, formStartedAt } = req.body || {};
  if (clean(website, 200)) {
    res.status(201).json({ ok: true });
    return;
  }

  const startedAt = Number(formStartedAt);
  const elapsed = Number.isFinite(startedAt) ? Date.now() - startedAt : 0;
  if (!Number.isFinite(startedAt) || elapsed < 3000 || elapsed > 24 * 60 * 60 * 1000) {
    res.status(400).json({ error: "Palaute lähetettiin liian nopeasti tai lomake on vanhentunut." });
    return;
  }

  const cleanedName = clean(name, 80);
  if (!cleanedName) {
    res.status(400).json({ error: "Nimi on pakollinen." });
    return;
  }

  if (!commentRateAllowed(req.ip)) {
    res.status(429).json({ error: "Liian monta palautetta lyhyessä ajassa. Yritä hetken kuluttua uudelleen." });
    return;
  }

  const books = readJson(booksPath, []);
  const knownIds = new Set(books.map((book) => book.id));
  const linkedBook = clean(bookId, 80);
  const item = {
    id: crypto.randomUUID(),
    name: cleanedName,
    message: clean(message, 2000),
    bookId: knownIds.has(linkedBook) ? linkedBook : null,
    createdAt: new Date().toISOString(),
  };

  if (item.message.length < 4) {
    res.status(400).json({ error: "Kommentti on liian lyhyt." });
    return;
  }
  if (looksLikeSpam(item.message)) {
    res.status(400).json({ error: "Palaute näyttää roskapostilta." });
    return;
  }

  const items = readJson(commentsPath, []);
  items.push(item);
  writeJson(commentsPath, items);
  res.status(201).json({ id: item.id, name: item.name, createdAt: item.createdAt });
});

app.listen(PORT, () => {
  console.log(`Sivusto osoitteessa http://localhost:${PORT}`);
});
