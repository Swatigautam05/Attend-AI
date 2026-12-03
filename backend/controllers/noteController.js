import Note from "../models/Note.js";

// TEACHER / STUDENT: List notes
export const listNotes = async (req, res) => {
  try {
    const query = req.user.role === "teacher" ? { teacher: req.user.id } : {};
    const notes = await Note.find(query)
      .sort({ createdAt: -1 })
      .populate("teacher", "name email")
      .lean();

    return res.status(200).json({
      success: true,
      notes,
    });
  } catch (error) {
    console.error("List notes error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load notes",
    });
  }
};

// TEACHER: Upload / publish a note
export const createNote = async (req, res) => {
  try {
    const { title, subject, className, description, fileName, fileType, fileData } =
      req.body;

    const trimmedTitle = String(title || "").trim();
    const trimmedSubject = String(subject || "").trim();

    if (!trimmedTitle || !trimmedSubject) {
      return res.status(400).json({
        success: false,
        message: "Title and subject are required",
      });
    }

    if (fileData && String(fileData).length > 7_000_000) {
      return res.status(400).json({
        success: false,
        message: "Attached file is too large (max ~5 MB)",
      });
    }

    const note = await Note.create({
      title: trimmedTitle,
      subject: trimmedSubject,
      className: className ? String(className).trim() : null,
      description: description ? String(description).trim() : "",
      fileName: fileName ? String(fileName).trim() : null,
      fileType: fileType ? String(fileType).trim() : null,
      fileData: fileData || null,
      teacher: req.user.id,
    });

    const populated = await Note.findById(note._id)
      .populate("teacher", "name email")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Note uploaded successfully",
      note: populated,
    });
  } catch (error) {
    console.error("Create note error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload note",
    });
  }
};

// TEACHER: Delete an uploaded note
export const deleteNote = async (req, res) => {
  try {
    const deleted = await Note.findOneAndDelete({
      _id: req.params.id,
      teacher: req.user.id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Note not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Note deleted",
    });
  } catch (error) {
    console.error("Delete note error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete note",
    });
  }
};
