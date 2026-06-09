import express from "express";
import cors from "cors";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { db, getPublicUser } from "./db.js";
import { createToken, hashPassword, requireAuth, verifyPassword } from "./auth.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 4000);

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: "1mb" }));

function trimText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function mapPost(row) {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    commentCount: row.comment_count || 0,
    author: {
      id: row.author_id,
      name: row.author_name,
      email: row.author_email
    }
  };
}

function getPostById(id) {
  const row = db
    .prepare(
      `SELECT posts.*, users.id AS author_id, users.name AS author_name, users.email AS author_email,
        (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) AS comment_count
       FROM posts
       JOIN users ON users.id = posts.user_id
       WHERE posts.id = ?`
    )
    .get(id);

  return row ? mapPost(row) : null;
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/auth/signup", (req, res) => {
  const name = trimText(req.body.name);
  const email = trimText(req.body.email).toLowerCase();
  const password = trimText(req.body.password);

  if (name.length < 2) return res.status(400).json({ message: "Name must be at least 2 characters." });
  if (!email.includes("@")) return res.status(400).json({ message: "Enter a valid email address." });
  if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters." });

  try {
    const result = db
      .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
      .run(name, email, hashPassword(password));
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json({ user: getPublicUser(user), token: createToken(user) });
  } catch (error) {
    if (String(error.message).includes("UNIQUE")) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }
    res.status(500).json({ message: "Could not create account." });
  }
});

app.post("/api/auth/login", (req, res) => {
  const email = trimText(req.body.email).toLowerCase();
  const password = trimText(req.body.password);
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ message: "Invalid email or password." });
  }

  res.json({ user: getPublicUser(user), token: createToken(user) });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.get("/api/posts", (_req, res) => {
  const rows = db
    .prepare(
      `SELECT posts.*, users.id AS author_id, users.name AS author_name, users.email AS author_email,
        (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) AS comment_count
       FROM posts
       JOIN users ON users.id = posts.user_id
       ORDER BY datetime(posts.created_at) DESC`
    )
    .all();
  res.json({ posts: rows.map(mapPost) });
});

app.get("/api/posts/:id", (req, res) => {
  const post = getPostById(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });

  const comments = db
    .prepare(
      `SELECT comments.*, users.id AS author_id, users.name AS author_name, users.email AS author_email
       FROM comments
       JOIN users ON users.id = comments.user_id
       WHERE comments.post_id = ?
       ORDER BY datetime(comments.created_at) ASC`
    )
    .all(req.params.id)
    .map((comment) => ({
      id: comment.id,
      content: comment.content,
      createdAt: comment.created_at,
      author: {
        id: comment.author_id,
        name: comment.author_name,
        email: comment.author_email
      }
    }));

  res.json({ post, comments });
});

app.post("/api/posts", requireAuth, (req, res) => {
  const title = trimText(req.body.title);
  const content = trimText(req.body.content);

  if (title.length < 3) return res.status(400).json({ message: "Title must be at least 3 characters." });
  if (content.length < 20) return res.status(400).json({ message: "Content must be at least 20 characters." });

  const result = db
    .prepare("INSERT INTO posts (user_id, title, content) VALUES (?, ?, ?)")
    .run(req.user.id, title, content);
  res.status(201).json({ post: getPostById(result.lastInsertRowid) });
});

app.put("/api/posts/:id", requireAuth, (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });
  if (post.user_id !== req.user.id) return res.status(403).json({ message: "Only the author can edit this post." });

  const title = trimText(req.body.title);
  const content = trimText(req.body.content);
  if (title.length < 3) return res.status(400).json({ message: "Title must be at least 3 characters." });
  if (content.length < 20) return res.status(400).json({ message: "Content must be at least 20 characters." });

  db.prepare("UPDATE posts SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(
    title,
    content,
    req.params.id
  );
  res.json({ post: getPostById(req.params.id) });
});

app.delete("/api/posts/:id", requireAuth, (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });
  if (post.user_id !== req.user.id) return res.status(403).json({ message: "Only the author can delete this post." });

  db.prepare("DELETE FROM posts WHERE id = ?").run(req.params.id);
  res.status(204).send();
});

app.post("/api/posts/:id/comments", requireAuth, (req, res) => {
  const post = db.prepare("SELECT id FROM posts WHERE id = ?").get(req.params.id);
  if (!post) return res.status(404).json({ message: "Post not found." });

  const content = trimText(req.body.content);
  if (content.length < 2) return res.status(400).json({ message: "Comment must be at least 2 characters." });

  const result = db
    .prepare("INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)")
    .run(req.params.id, req.user.id, content);
  const comment = db
    .prepare(
      `SELECT comments.*, users.id AS author_id, users.name AS author_name, users.email AS author_email
       FROM comments
       JOIN users ON users.id = comments.user_id
       WHERE comments.id = ?`
    )
    .get(result.lastInsertRowid);

  res.status(201).json({
    comment: {
      id: comment.id,
      content: comment.content,
      createdAt: comment.created_at,
      author: {
        id: comment.author_id,
        name: comment.author_name,
        email: comment.author_email
      }
    }
  });
});

const clientDist = join(__dirname, "..", "dist");
app.use(express.static(clientDist));
app.use((req, res) => {
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ message: "API route not found." });
  }
  res.sendFile(join(clientDist, "index.html"));
});

app.listen(port, () => {
  console.log(`API running on http://localhost:${port}`);
});
