import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "./api.js";

const PAGE_SIZE = 5;
const emptyPost = { title: "", content: "" };

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function getExcerpt(content) {
  return content.length > 180 ? `${content.slice(0, 180)}...` : content;
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("blog_user") || "null"));
  const [posts, setPosts] = useState([]);
  const [selectedPostId, setSelectedPostId] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [authMode, setAuthMode] = useState(null);
  const [editorPost, setEditorPost] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function loadPosts() {
    setIsLoading(true);
    try {
      const data = await apiRequest("/api/posts");
      setPosts(data.posts);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadPost(id) {
    setSelectedPostId(id);
    try {
      const data = await apiRequest(`/api/posts/${id}`);
      setSelectedPost(data.post);
      setComments(data.comments);
    } catch (error) {
      setMessage(error.message);
    }
  }

  useEffect(() => {
    loadPosts();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const filteredPosts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return posts;
    return posts.filter((post) => `${post.title} ${post.content}`.toLowerCase().includes(term));
  }, [posts, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const visiblePosts = filteredPosts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function handleAuthSuccess(data) {
    localStorage.setItem("blog_token", data.token);
    localStorage.setItem("blog_user", JSON.stringify(data.user));
    setUser(data.user);
    setAuthMode(null);
    setMessage(`Welcome, ${data.user.name}.`);
  }

  function logout() {
    localStorage.removeItem("blog_token");
    localStorage.removeItem("blog_user");
    setUser(null);
    setMessage("Signed out.");
  }

  async function savePost(values) {
    const isEditing = Boolean(values.id);
    const data = await apiRequest(isEditing ? `/api/posts/${values.id}` : "/api/posts", {
      method: isEditing ? "PUT" : "POST",
      body: JSON.stringify({ title: values.title, content: values.content })
    });

    setEditorPost(null);
    await loadPosts();
    await loadPost(data.post.id);
    setMessage(isEditing ? "Post updated." : "Post published.");
  }

  async function deletePost(postId) {
    await apiRequest(`/api/posts/${postId}`, { method: "DELETE" });
    setSelectedPostId(null);
    setSelectedPost(null);
    await loadPosts();
    setMessage("Post deleted.");
  }

  async function addComment(content) {
    const data = await apiRequest(`/api/posts/${selectedPostId}/comments`, {
      method: "POST",
      body: JSON.stringify({ content })
    });
    setComments((current) => [...current, data.comment]);
    setSelectedPost((current) => ({ ...current, commentCount: current.commentCount + 1 }));
    setPosts((current) =>
      current.map((post) => (post.id === selectedPostId ? { ...post, commentCount: post.commentCount + 1 } : post))
    );
  }

  const showingDetail = Boolean(selectedPostId && selectedPost);

  return (
    <div className="app-shell">
      <header className="site-header">
        <button className="brand" onClick={() => setSelectedPostId(null)}>
          <span className="brand-mark">B</span>
          <span>BlogStack</span>
        </button>
        <nav className="header-actions" aria-label="Primary">
          {user ? (
            <>
              <button className="primary" onClick={() => setEditorPost(emptyPost)}>New Post</button>
              <span className="user-pill">{user.name}</span>
              <button className="ghost" onClick={logout}>Log out</button>
            </>
          ) : (
            <>
              <button className="ghost" onClick={() => setAuthMode("login")}>Log in</button>
              <button className="primary" onClick={() => setAuthMode("signup")}>Sign up</button>
            </>
          )}
        </nav>
      </header>

      {message && (
        <button className="notice" onClick={() => setMessage("")} aria-label="Dismiss message">
          {message}
        </button>
      )}

      <main>
        {showingDetail ? (
          <PostDetail
            post={selectedPost}
            comments={comments}
            user={user}
            onBack={() => setSelectedPostId(null)}
            onEdit={() => setEditorPost(selectedPost)}
            onDelete={() => deletePost(selectedPost.id)}
            onComment={addComment}
            onLogin={() => setAuthMode("login")}
          />
        ) : (
          <PostList
            posts={visiblePosts}
            isLoading={isLoading}
            search={search}
            setSearch={setSearch}
            page={page}
            setPage={setPage}
            totalPages={totalPages}
            totalCount={filteredPosts.length}
            onOpen={loadPost}
          />
        )}
      </main>

      {authMode && (
        <AuthDialog mode={authMode} setMode={setAuthMode} onClose={() => setAuthMode(null)} onSuccess={handleAuthSuccess} />
      )}

      {editorPost && (
        <PostEditor
          post={editorPost}
          onClose={() => setEditorPost(null)}
          onSave={savePost}
        />
      )}
    </div>
  );
}

function PostList({ posts, isLoading, search, setSearch, page, setPage, totalPages, totalCount, onOpen }) {
  return (
    <section className="content-grid">
      <div className="intro-panel">
        <p className="eyebrow">Full-stack blogging platform</p>
        <h1>Write, discuss, revise, and publish from one clean workspace.</h1>
        <p>
          Public reading, protected writing, author-only edits, searchable archives, paginated browsing,
          and comments for signed-in readers.
        </p>
      </div>

      <div className="list-panel">
        <div className="toolbar">
          <label className="search-box">
            <span>Search</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter by title or content"
            />
          </label>
          <span className="result-count">{totalCount} {totalCount === 1 ? "post" : "posts"}</span>
        </div>

        {isLoading ? (
          <p className="empty-state">Loading posts...</p>
        ) : posts.length === 0 ? (
          <p className="empty-state">No posts match your search yet.</p>
        ) : (
          <div className="post-list">
            {posts.map((post) => (
              <article className="post-card" key={post.id}>
                <button className="post-link" onClick={() => onOpen(post.id)}>
                  <span className="post-meta">{post.author.name} · {formatDate(post.createdAt)}</span>
                  <h2>{post.title}</h2>
                  <p>{getExcerpt(post.content)}</p>
                  <span className="comment-count">{post.commentCount} comments</span>
                </button>
              </article>
            ))}
          </div>
        )}

        <div className="pagination" aria-label="Pagination">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </section>
  );
}

function PostDetail({ post, comments, user, onBack, onEdit, onDelete, onComment, onLogin }) {
  const [comment, setComment] = useState("");
  const isAuthor = user?.id === post.author.id;

  async function submitComment(event) {
    event.preventDefault();
    const value = comment.trim();
    if (!value) return;
    await onComment(value);
    setComment("");
  }

  return (
    <section className="detail-layout">
      <button className="ghost back-button" onClick={onBack}>Back to posts</button>
      <article className="post-detail">
        <div className="detail-heading">
          <div>
            <p className="post-meta">{post.author.name} · {formatDate(post.createdAt)}</p>
            <h1>{post.title}</h1>
          </div>
          {isAuthor && (
            <div className="owner-actions">
              <button className="ghost" onClick={onEdit}>Edit</button>
              <button className="danger" onClick={onDelete}>Delete</button>
            </div>
          )}
        </div>
        <p className="post-body">{post.content}</p>
      </article>

      <section className="comments-section">
        <h2>Comments</h2>
        {user ? (
          <form className="comment-form" onSubmit={submitComment}>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Join the conversation"
              rows="3"
            />
            <button className="primary" type="submit">Comment</button>
          </form>
        ) : (
          <button className="login-prompt" onClick={onLogin}>Log in to comment</button>
        )}

        <div className="comments-list">
          {comments.length === 0 ? (
            <p className="empty-state">No comments yet.</p>
          ) : (
            comments.map((item) => (
              <article className="comment" key={item.id}>
                <strong>{item.author.name}</strong>
                <span>{formatDate(item.createdAt)}</span>
                <p>{item.content}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </section>
  );
}

function AuthDialog({ mode, setMode, onClose, onSuccess }) {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const isSignup = mode === "signup";

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      const data = await apiRequest(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(form)
      });
      onSuccess(data);
    } catch (apiError) {
      setError(apiError.message);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <form className="modal" onSubmit={submit}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">x</button>
        <h2>{isSignup ? "Create account" : "Log in"}</h2>
        {isSignup && (
          <label>
            Name
            <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
        </label>
        <label>
          Password
          <input
            type="password"
            minLength="8"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary full" type="submit">{isSignup ? "Sign up" : "Log in"}</button>
        <button type="button" className="switch-auth" onClick={() => setMode(isSignup ? "login" : "signup")}>
          {isSignup ? "Already have an account? Log in" : "Need an account? Sign up"}
        </button>
      </form>
    </div>
  );
}

function PostEditor({ post, onClose, onSave }) {
  const [values, setValues] = useState(post);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await onSave(values);
    } catch (apiError) {
      setError(apiError.message);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <form className="modal editor-modal" onSubmit={submit}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Close">x</button>
        <h2>{values.id ? "Edit post" : "Create post"}</h2>
        <label>
          Title
          <input
            value={values.title}
            onChange={(event) => setValues({ ...values, title: event.target.value })}
            required
          />
        </label>
        <label>
          Content
          <textarea
            rows="10"
            value={values.content}
            onChange={(event) => setValues({ ...values, content: event.target.value })}
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="primary full" type="submit">{values.id ? "Save changes" : "Publish post"}</button>
      </form>
    </div>
  );
}
