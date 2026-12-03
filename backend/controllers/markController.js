import Mark from "../models/Mark.js";

const DEFAULT_DUMMY_MARKS = [
  {
    subjectName: "Artificial Intelligence",
    subjectCode: "PECIT501B",
    examType: "CA1",
    marksObtained: 19,
    maxMarks: 25,
    semester: "5th Semester",
  },
  {
    subjectName: "Database Management Systems",
    subjectCode: "PCCCS501",
    examType: "CA1",
    marksObtained: 22,
    maxMarks: 25,
    semester: "5th Semester",
  },
  {
    subjectName: "Operating Systems",
    subjectCode: "PCCCS502",
    examType: "CA2",
    marksObtained: 18,
    maxMarks: 25,
    semester: "5th Semester",
  },
  {
    subjectName: "Computer Networks Lab",
    subjectCode: "PCCCS593",
    examType: "PCA1",
    marksObtained: 36,
    maxMarks: 40,
    semester: "5th Semester",
  },
];

// TEACHER / STUDENT: List subject marks (seeds dummy marks on first load)
export const listMarks = async (req, res) => {
  try {
    const existingCount = await Mark.countDocuments();
    if (existingCount === 0) {
      await Mark.insertMany(DEFAULT_DUMMY_MARKS);
    }

    const query =
      req.user.role === "student"
        ? { $or: [{ student: null }, { student: req.user.id }] }
        : {};

    const marks = await Mark.find(query)
      .sort({ createdAt: -1 })
      .populate("student", "name rollNumber")
      .populate("teacher", "name")
      .lean();

    return res.status(200).json({
      success: true,
      marks,
    });
  } catch (error) {
    console.error("List marks error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load subject marks",
    });
  }
};

// TEACHER: Enter or update subject marks
export const createMark = async (req, res) => {
  try {
    const {
      subjectName,
      subjectCode,
      examType,
      marksObtained,
      maxMarks,
      semester,
      studentId,
    } = req.body;

    const trimmedSubject = String(subjectName || "").trim();
    const trimmedCode = String(subjectCode || "").trim().toUpperCase();
    const trimmedExam = String(examType || "CA1").trim();
    const score = Number(marksObtained);
    const maxScore = Number(maxMarks || 25);

    if (!trimmedSubject || !trimmedCode || Number.isNaN(score)) {
      return res.status(400).json({
        success: false,
        message: "Subject name, code, and numeric marks are required",
      });
    }

    if (score < 0 || maxScore <= 0 || score > maxScore) {
      return res.status(400).json({
        success: false,
        message: `Marks must be between 0 and ${maxScore}`,
      });
    }

    const mark = await Mark.create({
      subjectName: trimmedSubject,
      subjectCode: trimmedCode,
      examType: trimmedExam,
      marksObtained: score,
      maxMarks: maxScore,
      semester: semester ? String(semester).trim() : "5th Semester",
      student: studentId || null,
      teacher: req.user.id,
    });

    const populated = await Mark.findById(mark._id)
      .populate("student", "name rollNumber")
      .populate("teacher", "name")
      .lean();

    return res.status(201).json({
      success: true,
      message: "Subject marks saved",
      mark: populated,
    });
  } catch (error) {
    console.error("Create mark error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to save subject marks",
    });
  }
};

// TEACHER: Delete a mark entry
export const deleteMark = async (req, res) => {
  try {
    const deleted = await Mark.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Mark entry not found",
      });
    }
    return res.status(200).json({
      success: true,
      message: "Mark entry deleted",
    });
  } catch (error) {
    console.error("Delete mark error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete mark entry",
    });
  }
};
