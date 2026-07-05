const express = require("express");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(__dirname));

const db = new DatabaseSync("social.db");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    bio TEXT
  );

  CREATE TABLE IF NOT EXISTS follows (
    followerId INTEGER NOT NULL,
    followingId INTEGER NOT NULL,
    UNIQUE(followerId, followingId)
  );

  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    text TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS likes (
    postId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    UNIQUE(postId, userId)
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    postId INTEGER NOT NULL,
    userId INTEGER NOT NULL,
    text TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
`);

function getUserById(id) {
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!user) return null;

  const followers = db.prepare("SELECT followerId FROM follows WHERE followingId = ?").all(id).map(r => r.followerId);
  const following = db.prepare("SELECT followingId FROM follows WHERE followerId = ?").all(id).map(r => r.followingId);

  return { ...user, followers, following };
}

function getPostById(id) {
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(id);
  if (!post) return null;

  const user = db.prepare("SELECT username FROM users WHERE id = ?").get(post.userId);
  const likes = db.prepare("SELECT userId FROM likes WHERE postId = ?").all(id).map(r => r.userId);
  const comments = db.prepare(`
    SELECT comments.text, comments.createdAt, users.username
    FROM comments JOIN users ON comments.userId = users.id
    WHERE postId = ?
    ORDER BY comments.id ASC
  `).all(id);

  return { ...post, username: user ? user.username : "Unknown", likes, comments };
}

app.post("/api/users", (req, res) => {
  const { username, bio } = req.body;
  if (!username) return res.status(400).json({ error: "Username required" });

  try {
    const result = db.prepare("INSERT INTO users (username, bio) VALUES (?, ?)").run(username, bio || "");
    res.json(getUserById(Number(result.lastInsertRowid)));
  } catch (err) {
    res.status(400).json({ error: "Username already taken" });
  }
});

app.get("/api/users", (req, res) => {
  const rows = db.prepare("SELECT id FROM users").all();
  res.json(rows.map(r => getUserById(r.id)));
});

app.get("/api/users/:id", (req, res) => {
  const user = getUserById(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json(user);
});

app.post("/api/users/:id/follow", (req, res) => {
  const targetId = Number(req.params.id);
  const followerId = Number(req.body.followerId);

  const target = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId);
  const follower = db.prepare("SELECT * FROM users WHERE id = ?").get(followerId);

  if (!target || !follower) return res.status(404).json({ error: "User not found" });
  if (targetId === followerId) return res.status(400).json({ error: "You cannot follow yourself" });

  db.prepare("INSERT OR IGNORE INTO follows (followerId, followingId) VALUES (?, ?)").run(followerId, targetId);
  res.json({ message: `${follower.username} is now following ${target.username}` });
});

app.post("/api/posts", (req, res) => {
  const userId = Number(req.body.userId);
  const { text } = req.body;

  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!text) return res.status(400).json({ error: "Post text required" });

  const createdAt = new Date().toLocaleString();
  const result = db.prepare("INSERT INTO posts (userId, text, createdAt) VALUES (?, ?, ?)").run(userId, text, createdAt);
  res.json(getPostById(Number(result.lastInsertRowid)));
});

app.get("/api/posts", (req, res) => {
  const rows = db.prepare("SELECT id FROM posts ORDER BY id DESC").all();
  res.json(rows.map(r => getPostById(r.id)));
});

app.post("/api/posts/:id/like", (req, res) => {
  const postId = Number(req.params.id);
  const userId = Number(req.body.userId);

  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  if (!post) return res.status(404).json({ error: "Post not found" });

  const existing = db.prepare("SELECT * FROM likes WHERE postId = ? AND userId = ?").get(postId, userId);
  if (existing) {
    db.prepare("DELETE FROM likes WHERE postId = ? AND userId = ?").run(postId, userId);
  } else {
    db.prepare("INSERT INTO likes (postId, userId) VALUES (?, ?)").run(postId, userId);
  }
  res.json(getPostById(postId));
});

app.post("/api/posts/:id/comments", (req, res) => {
  const postId = Number(req.params.id);
  const userId = Number(req.body.userId);
  const { text } = req.body;

  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);

  if (!post) return res.status(404).json({ error: "Post not found" });
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!text) return res.status(400).json({ error: "Comment text required" });

  const createdAt = new Date().toLocaleString();
  db.prepare("INSERT INTO comments (postId, userId, text, createdAt) VALUES (?, ?, ?, ?)").run(postId, userId, text, createdAt);
  res.json(getPostById(postId));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});