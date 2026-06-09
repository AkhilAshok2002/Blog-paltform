import { db } from "./db.js";
import { hashPassword } from "./auth.js";

const existing = db.prepare("SELECT COUNT(*) AS count FROM users").get();
if (existing.count > 0) {
  console.log("Seed skipped: database already has users.");
  process.exit(0);
}

const userInsert = db.prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)");
const postInsert = db.prepare("INSERT INTO posts (user_id, title, content) VALUES (?, ?, ?)");
const commentInsert = db.prepare("INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)");

const ada = userInsert.run("Ada Lovelace", "ada@example.com", hashPassword("password123")).lastInsertRowid;
const grace = userInsert.run("Grace Hopper", "grace@example.com", hashPassword("password123")).lastInsertRowid;

const first = postInsert.run(
  ada,
  "Designing a better writing routine",
  "A reliable writing routine starts with a small promise. Draft before you edit, keep notes close, and make publishing feel less like a ceremony and more like a habit."
).lastInsertRowid;

const second = postInsert.run(
  grace,
  "Notes from building a tiny API",
  "The happiest APIs are boring in the right places. Clear resource names, predictable errors, and simple authentication make the frontend calmer and the next developer kinder to you."
).lastInsertRowid;

commentInsert.run(first, grace, "This made the blank page feel a lot less dramatic.");
commentInsert.run(second, ada, "Predictable errors are a gift to future frontend work.");

console.log("Seeded demo users, posts, and comments.");
