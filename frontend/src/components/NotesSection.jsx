import { useRef, useState } from "react";
import {
  BookOpen,
  Download,
  FileText,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import api from "../services/api";

export default function NotesSection({
  role,
  notes = [],
  onNoteCreated,
  onNoteDeleted,
}) {
  const isTeacher = role === "teacher";
  const fileInputRef = useRef(null);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [className, setClassName] = useState("");
  const [description, setDescription] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("");

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError("File must be smaller than 5 MB.");
      return;
    }
    setError("");
    const reader = new FileReader();
    reader.onload = () => {
      setAttachment({
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
        fileData: reader.result,
      });
    };
    reader.onerror = () => setError("Failed to read selected file");
    reader.readAsDataURL(file);
  };

  const handleUploadNote = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setUploading(true);
    try {
      const { data } = await api.post("/notes", {
        title,
        subject,
        className: className.trim() || undefined,
        description,
        fileName: attachment?.fileName || null,
        fileType: attachment?.fileType || null,
        fileData: attachment?.fileData || null,
      });
      setTitle("");
      setSubject("");
      setClassName("");
      setDescription("");
      setAttachment(null);
      setSuccess("Notes uploaded!");
      setTimeout(() => setSuccess(""), 2500);
      onNoteCreated?.(data.note);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to upload note");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      await api.delete(`/notes/${noteId}`);
      onNoteDeleted?.(noteId);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete note");
    }
  };

  const visibleNotes = notes.filter((n) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      n.title?.toLowerCase().includes(q) ||
      n.subject?.toLowerCase().includes(q) ||
      n.description?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <BookOpen size={17} className="text-blue-400" />
          {isTeacher ? "Upload & Manage Notes" : "Class Notes"}
        </h2>
        <span className="text-xs text-slate-400">{notes.length}</span>
      </div>

      {isTeacher && (
        <form onSubmit={handleUploadNote} className="space-y-2.5 border-b border-slate-800 pb-4">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title (e.g. Unit 3: CNNs)"
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
            <input
              type="text"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
              placeholder="Class (optional)"
              className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Key points or instructions..."
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500 resize-none"
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
            onChange={handleFilePick}
            className="hidden"
          />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-1.5 rounded-lg text-slate-200 transition"
            >
              <Paperclip size={13} />
              {attachment ? attachment.fileName : "Attach File (PDF/Image)"}
            </button>
            {attachment && (
              <button
                type="button"
                onClick={() => setAttachment(null)}
                className="text-xs text-slate-400 hover:text-red-400"
              >
                Remove
              </button>
            )}
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-2.5 py-1.5">
              {error}
            </p>
          )}
          {success && (
            <p className="text-xs text-emerald-400">{success}</p>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 py-2 rounded-xl text-sm font-medium transition"
          >
            <Upload size={15} />
            {uploading ? "Uploading..." : "Upload Notes"}
          </button>
        </form>
      )}

      {notes.length > 0 && (
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Search notes by subject or title..."
          className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs outline-none focus:border-blue-500"
        />
      )}

      {visibleNotes.length === 0 ? (
        <p className="text-xs text-slate-400">
          {isTeacher
            ? "No notes uploaded yet."
            : "No class notes available yet."}
        </p>
      ) : (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {visibleNotes.map((note) => (
            <div
              key={note._id}
              className="rounded-xl bg-slate-950 border border-slate-800 p-3 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-white leading-snug">
                    {note.title}
                  </p>
                  <p className="text-[11px] text-blue-400">
                    {note.subject}
                    {note.className ? ` • ${note.className}` : ""}
                  </p>
                </div>
                {isTeacher && (
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(note._id)}
                    title="Delete note"
                    className="text-slate-500 hover:text-red-400 p-1"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>

              {note.description && (
                <p className="text-xs text-slate-300 whitespace-pre-line">
                  {note.description}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  {note.teacher?.name ? `By ${note.teacher.name} • ` : ""}
                  {new Date(note.createdAt).toLocaleDateString()}
                </span>

                {note.fileData && (
                  <a
                    href={note.fileData}
                    download={note.fileName || "notes"}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-md"
                  >
                    <FileText size={11} />
                    <Download size={11} />
                    {note.fileName || "Download"}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
