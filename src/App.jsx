import { useEffect, useState } from "react";
import "./App.css";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3001/api/notes";

export default function App() {
  const [notes, setNotes] = useState([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState("newest"); // "newest" | "oldest"

  // Form tạo note mới
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  // Chỉnh sửa inline
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");

  // Trạng thái UI & chống gửi trùng
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyIds, setBusyIds] = useState(() => new Set());

  function setNoteBusy(id, isBusy) {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (isBusy) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  // Debounce ô tìm kiếm 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  // Gọi GET /api/notes?sort=...&q=...
  useEffect(() => {
    let cancelled = false;

    async function loadNotes() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams();
        if (sort) params.set("sort", sort);
        if (debouncedSearch) params.set("q", debouncedSearch);

        const res = await fetch(`${API_BASE}?${params.toString()}`);
        const data = await res.json();

        if (!res.ok) {
          if (!cancelled) setError(data.error || `Lỗi ${res.status}`);
          return;
        }

        if (!cancelled) {
          setNotes(Array.isArray(data) ? data : []);
        }
      } catch {
        if (!cancelled) {
          setError("Không kết nối được tới Notes API (http://localhost:3001).");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadNotes();

    return () => {
      cancelled = true;
    };
  }, [sort, debouncedSearch]);

  async function handleCreate(e) {
    e.preventDefault();
    if (creating) return;

    setCreating(true);
    setError("");

    try {
      const res = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || `Lỗi ${res.status}`);
        return;
      }

      setTitle("");
      setContent("");
      setNotes((prev) =>
        sort === "oldest" ? [...prev, data] : [data, ...prev]
      );
    } catch {
      setError("Không tạo được note mới.");
    } finally {
      setCreating(false);
    }
  }

  function startEdit(note) {
    setEditingId(note.id);
    setEditTitle(note.title);
    setEditContent(note.content);
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditTitle("");
    setEditContent("");
  }

  async function handleUpdate(id) {
    if (busyIds.has(id) || creating) return;

    setNoteBusy(id, true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          content: editContent,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || `Lỗi ${res.status}`);
        return;
      }

      setNotes((prev) => prev.map((item) => (item.id === id ? data : item)));
      cancelEdit();
    } catch {
      setError("Không cập nhật được note.");
    } finally {
      setNoteBusy(id, false);
    }
  }

  async function handleDelete(id) {
    if (busyIds.has(id) || creating) return;

    setNoteBusy(id, true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/${id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || `Lỗi ${res.status}`);
        return;
      }

      setNotes((prev) => prev.filter((item) => item.id !== id));
      if (editingId === id) cancelEdit();
    } catch {
      setError("Không xóa được note.");
    } finally {
      setNoteBusy(id, false);
    }
  }

  return (
    <main className="page">
      <header className="header">
        <h1>Notes App</h1>
        <p className="subtitle">React + Vite client kết nối Notes API</p>
      </header>

      <form onSubmit={handleCreate} className="card form-card">
        <h2>Tạo ghi chú mới</h2>
        <input
          type="text"
          placeholder="Tiêu đề (bắt buộc)..."
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={creating}
        />
        <textarea
          rows={3}
          placeholder="Nội dung (tối đa 1000 ký tự)..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          disabled={creating}
        />
        <div className="form-footer">
          <span className="char-count">{content.length}/1000</span>
          <button type="submit" disabled={creating}>
            {creating ? "Đang lưu..." : "Add Note"}
          </button>
        </div>
      </form>

      <section className="toolbar">
        <input
          type="search"
          placeholder="Tìm theo từ khóa (debounce 300ms)..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label="Sắp xếp"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </section>

      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="state-msg">Loading notes...</p>
      ) : notes.length === 0 ? (
        <p className="state-msg">No notes yet</p>
      ) : (
        <ul className="notes-list">
          {notes.map((note) => {
            const isBusy = busyIds.has(note.id);
            const isEditing = editingId === note.id;

            return (
              <li key={note.id} className="card note-item">
                {isEditing ? (
                  <div className="edit-box">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      disabled={isBusy}
                    />
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      disabled={isBusy}
                    />
                    <div className="actions">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdate(note.id)}
                      >
                        {isBusy ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={cancelEdit}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="note-head">
                      <h3>{note.title}</h3>
                      <span className="meta">
                        #{note.id} · {new Date(note.updatedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="note-content">{note.content || "(Không có nội dung)"}</p>
                    <div className="actions">
                      <button
                        type="button"
                        disabled={isBusy || creating}
                        onClick={() => startEdit(note)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={isBusy || creating}
                        onClick={() => handleDelete(note.id)}
                      >
                        {isBusy ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}