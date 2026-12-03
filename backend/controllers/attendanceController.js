import Attendance from "../models/Attendance.js";
import FaceProfile from "../models/FaceProfile.js";
import User from "../models/User.js";
import { recognizeBatchPhotos, recognizeFaces } from "../services/aiClient.js";
import { decryptEmbedding } from "../utils/biometricCrypto.js";
import { mergeIdentitiesAcrossPhotos } from "../utils/identityMerger.js";

const escapeRegex = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Resolve students belonging to the session's selected class and decrypt only
 * consented FaceProfile embeddings for those students.
 */
const getClassScopedStudentsAndCandidates = async (session) => {
  const studentQuery = { role: "student" };

  if (session.department) {
    studentQuery.department = new RegExp(
      `^${escapeRegex(session.department.trim())}$`,
      "i"
    );
  }
  if (session.semester) {
    studentQuery.semester = new RegExp(
      `^${escapeRegex(session.semester.trim())}$`,
      "i"
    );
  }

  let classStudents = await User.find(studentQuery)
    .select("name email studentId rollNumber department semester")
    .sort({ rollNumber: 1, name: 1 })
    .lean();

  // For legacy sessions without structured department/semester fields, match
  // students whose department token appears inside session.className when possible.
  if (!session.department && !session.semester && session.className) {
    const tokens = session.className
      .split(/[\s,\-_/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const hasDeptMetadata = classStudents.some((s) => Boolean(s.department));
    if (hasDeptMetadata && tokens.length > 0) {
      const tokenSet = new Set(tokens.map((t) => t.toLowerCase()));
      const matched = classStudents.filter(
        (s) => s.department && tokenSet.has(s.department.trim().toLowerCase())
      );
      if (matched.length > 0) {
        classStudents = matched;
      }
    }
  }

  const classStudentIds = classStudents.map((s) => s._id);

  const profiles = classStudentIds.length
    ? await FaceProfile.find({
        consentGiven: true,
        student: { $in: classStudentIds },
      })
        .select(
          "+encryptedEmbedding.iv +encryptedEmbedding.authTag +encryptedEmbedding.ciphertext"
        )
        .lean()
    : [];

  const profileByStudent = new Map(
    profiles.map((p) => [p.student.toString(), p])
  );

  const studentMap = new Map();
  const candidates = [];

  const enrichedStudents = classStudents.map((stu) => {
    const id = stu._id.toString();
    const roll = stu.rollNumber || stu.studentId || "N/A";
    const info = {
      id,
      _id: stu._id,
      name: stu.name,
      email: stu.email,
      studentId: stu.studentId || stu.rollNumber || null,
      rollNumber: roll,
      department: stu.department || null,
      semester: stu.semester || null,
      isFaceRegistered: false,
    };

    const profile = profileByStudent.get(id);
    if (profile) {
      try {
        const embedding = decryptEmbedding(profile.encryptedEmbedding);
        candidates.push({ student_id: id, embedding });
        info.isFaceRegistered = true;
      } catch {
        console.warn(`Skipping corrupted embedding for student ${id}`);
      }
    }

    studentMap.set(id, info);
    return info;
  });

  return {
    classStudents: enrichedStudents,
    studentMap,
    candidates,
  };
};

// TEACHER: Create attendance session
export const createSession = async (req, res) => {
  try {
    const { subject, className, department, semester } = req.body;

    if (!subject || !className) {
      return res.status(400).json({
        success: false,
        message: "Subject and class are required",
      });
    }

    const session = await Attendance.create({
      subject: String(subject).trim(),
      className: String(className).trim(),
      department: department ? String(department).trim() : null,
      semester: semester ? String(semester).trim() : null,
      teacher: req.user.id,
    });

    res.status(201).json({
      success: true,
      message: "Attendance session created!",
      session,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to create attendance session",
    });
  }
};

// TEACHER / STUDENT: List attendance sessions
export const listSessions = async (req, res) => {
  try {
    if (req.user.role === "teacher") {
      const sessions = await Attendance.find({ teacher: req.user.id })
        .sort({ createdAt: -1 })
        .populate("records.student", "name email rollNumber")
        .lean();

      return res.status(200).json({
        success: true,
        sessions,
      });
    }

    // Student sees their own attendance records across sessions
    const sessions = await Attendance.find({
      $or: [{ "records.student": req.user.id }, { status: "open" }],
    })
      .sort({ createdAt: -1 })
      .populate("teacher", "name email")
      .lean();

    const studentSessions = sessions.map((session) => {
      const myRecord = session.records.find(
        (r) => r.student.toString() === req.user.id
      );
      return {
        _id: session._id,
        subject: session.subject,
        className: session.className,
        date: session.date,
        status: session.status,
        teacher: session.teacher,
        myRecord: myRecord || null,
      };
    });

    return res.status(200).json({
      success: true,
      sessions: studentSessions,
    });
  } catch (error) {
    console.error("List sessions error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance sessions",
    });
  }
};

// TEACHER: Get single session details + class-scoped student roster
export const getSessionDetails = async (req, res) => {
  try {
    const session = await Attendance.findOne({
      _id: req.params.sessionId,
      teacher: req.user.id,
    })
      .populate("records.student", "name email studentId rollNumber department semester")
      .lean();

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    const { classStudents } = await getClassScopedStudentsAndCandidates(session);

    return res.status(200).json({
      success: true,
      session,
      students: classStudents,
    });
  } catch (error) {
    console.error("Get session details error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch session details",
    });
  }
};

// STUDENT: Mark attendance (legacy manual endpoint preserved)
export const markAttendance = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const studentId = req.user.id;

    const session = await Attendance.findById(sessionId);

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    if (session.status !== "open") {
      return res.status(400).json({
        success: false,
        message: "Attendance session is closed",
      });
    }

    const alreadyMarked = session.records.some(
      (record) => record.student.toString() === studentId
    );

    if (alreadyMarked) {
      return res.status(409).json({
        success: false,
        message: "Attendance already marked",
      });
    }

    session.records.push({
      student: studentId,
      attendanceStatus: "present",
      method: "manual",
    });

    await session.save();

    res.status(200).json({
      success: true,
      message: "Attendance marked successfully!",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to mark attendance",
    });
  }
};

// TEACHER: Recognize faces from camera frames and mark attendance in open session
export const recognizeAndMarkAttendance = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { frames, requireLiveness } = req.body;

    if (!Array.isArray(frames) || frames.length === 0 || frames.length > 5) {
      return res.status(400).json({
        success: false,
        message: "Provide 1 to 5 camera frames for recognition",
      });
    }

    const session = await Attendance.findOne({
      _id: sessionId,
      teacher: req.user.id,
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    if (session.status !== "open") {
      return res.status(400).json({
        success: false,
        message: "Cannot mark attendance on a closed session",
      });
    }

    const { studentMap, candidates } =
      await getClassScopedStudentsAndCandidates(session);

    const aiResult = await recognizeFaces({
      frames,
      candidates,
      requireLiveness:
        typeof requireLiveness === "boolean" ? requireLiveness : null,
    });

    const newlyMarked = [];
    const detections = [];
    let sessionModified = false;

    for (const det of aiResult.results || []) {
      const studentInfo = det.student_id
        ? studentMap.get(det.student_id)
        : null;

      let attendanceAction = "none";

      // Security gate: only mark attendance when face is recognized AND liveness + quality passed
      if (
        det.status === "recognized" &&
        det.liveness_passed &&
        det.quality_passed &&
        studentInfo
      ) {
        const existingIndex = session.records.findIndex(
          (r) => r.student.toString() === studentInfo.id
        );

        if (existingIndex === -1) {
          session.records.push({
            student: studentInfo.id,
            attendanceStatus: "present",
            markedAt: new Date(),
            method: "face-recognition",
            confidence: det.confidence,
          });
          sessionModified = true;
          attendanceAction = "marked";
          newlyMarked.push({
            studentId: studentInfo.id,
            name: studentInfo.name,
            rollNumber: studentInfo.rollNumber,
            confidence: det.confidence,
          });
        } else {
          attendanceAction = "already-marked";
        }
      }

      detections.push({
        box: det.box,
        status: det.status,
        studentId: studentInfo?.id || null,
        name: studentInfo?.name || null,
        rollNumber: studentInfo?.rollNumber || null,
        confidence: det.confidence,
        livenessPassed: det.liveness_passed,
        qualityPassed: det.quality_passed,
        reason: det.reason,
        attendanceAction,
      });
    }

    if (sessionModified) {
      await session.save();
    }

    const totalPresentCount = session.records.filter(
      (r) => r.attendanceStatus === "present"
    ).length;

    return res.status(200).json({
      success: true,
      sessionId: session._id,
      subject: session.subject,
      date: session.date,
      frameWidth: aiResult.frame_width,
      frameHeight: aiResult.frame_height,
      facesDetected: aiResult.faces_detected,
      liveness: aiResult.liveness,
      thresholdUsed: aiResult.threshold_used,
      newlyMarked,
      totalPresentCount,
      detections,
    });
  } catch (error) {
    console.error("Face recognition attendance error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to process face recognition",
    });
  }
};

// TEACHER: Batch-analyze multiple classroom photographs (read-only detection & matching)
export const recognizeBatchClassroomPhotos = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { photos } = req.body;

    if (!Array.isArray(photos) || photos.length === 0 || photos.length > 12) {
      return res.status(400).json({
        success: false,
        message: "Provide between 1 and 12 classroom photographs",
      });
    }

    const session = await Attendance.findOne({
      _id: sessionId,
      teacher: req.user.id,
    }).lean();

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    if (session.status !== "open") {
      return res.status(400).json({
        success: false,
        message: "Cannot analyze photos for a closed session",
      });
    }

    const { classStudents, studentMap, candidates } =
      await getClassScopedStudentsAndCandidates(session);

    const aiResult = await recognizeBatchPhotos({
      photos,
      candidates,
    });

    const detections = (aiResult.results || []).map((det) => {
      const studentInfo = det.student_id
        ? studentMap.get(det.student_id)
        : null;
      const secondInfo = det.second_student_id
        ? studentMap.get(det.second_student_id)
        : null;

      return {
        photoIndex: det.photo_index,
        box: det.box,
        status: det.status,
        studentId: studentInfo?.id || null,
        name: studentInfo?.name || null,
        rollNumber: studentInfo?.rollNumber || null,
        confidence: det.confidence,
        secondStudentId: secondInfo?.id || null,
        secondName: secondInfo?.name || null,
        secondConfidence: det.second_confidence ?? null,
        qualityPassed: det.quality_passed,
        reason: det.reason,
      };
    });

    const merged = mergeIdentitiesAcrossPhotos({
      detections,
      classStudents,
    });

    const alreadyRecordedIds = (session.records || []).map((r) => ({
      studentId: r.student.toString(),
      attendanceStatus: r.attendanceStatus,
      method: r.method,
    }));

    return res.status(200).json({
      success: true,
      sessionId: session._id,
      subject: session.subject,
      className: session.className,
      department: session.department || null,
      semester: session.semester || null,
      photosReceived: aiResult.photos_received,
      photosProcessed: aiResult.photos_processed,
      thresholdUsed: aiResult.threshold_used,
      ambiguityMarginUsed: aiResult.ambiguity_margin_used,
      classStudentCount: classStudents.length,
      registeredCandidateCount: candidates.length,
      alreadyRecorded: alreadyRecordedIds,
      photoSummaries: aiResult.photo_summaries,
      detections,
      merged,
    });
  } catch (error) {
    console.error("Batch photo recognition error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to process classroom photos",
    });
  }
};

// TEACHER: Confirm reviewed multi-photo attendance and persist to MongoDB
export const confirmBatchAttendance = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { decisions } = req.body;

    if (!Array.isArray(decisions)) {
      return res.status(400).json({
        success: false,
        message: "decisions array is required to confirm attendance",
      });
    }

    const session = await Attendance.findOne({
      _id: sessionId,
      teacher: req.user.id,
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    if (session.status !== "open") {
      return res.status(400).json({
        success: false,
        message: "Cannot save attendance on a closed session",
      });
    }

    const { studentMap } = await getClassScopedStudentsAndCandidates(session);

    // Deduplicate incoming decisions per student (latest teacher choice wins)
    const dedupedDecisions = new Map();
    for (const item of decisions) {
      const sid = String(item?.studentId || "").trim();
      if (!sid || !studentMap.has(sid)) continue;
      if (!["present", "absent"].includes(item?.attendanceStatus)) continue;
      dedupedDecisions.set(sid, {
        studentId: sid,
        attendanceStatus: item.attendanceStatus,
        method:
          item.method === "face-recognition" ? "face-recognition" : "manual",
        confidence:
          typeof item.confidence === "number"
            ? Math.max(0, Math.min(1, item.confidence))
            : null,
        note: item.note ? String(item.note).trim() : "",
      });
    }

    let savedCount = 0;
    let updatedCount = 0;
    let skippedDuplicateCount = 0;

    for (const dec of dedupedDecisions.values()) {
      const existing = session.records.find(
        (r) => r.student.toString() === dec.studentId
      );

      if (existing) {
        if (dec.method === "manual" && existing.attendanceStatus !== dec.attendanceStatus) {
          existing.attendanceStatus = dec.attendanceStatus;
          existing.method = "manual";
          existing.correctedBy = req.user.id;
          existing.markedAt = new Date();
          existing.note = dec.note;
          updatedCount += 1;
        } else {
          skippedDuplicateCount += 1;
        }
        continue;
      }

      session.records.push({
        student: dec.studentId,
        attendanceStatus: dec.attendanceStatus,
        method: dec.method,
        confidence: dec.confidence,
        correctedBy: dec.method === "manual" ? req.user.id : null,
        markedAt: new Date(),
        note: dec.note,
      });
      savedCount += 1;
    }

    if (savedCount > 0 || updatedCount > 0) {
      await session.save();
    }

    const populated = await Attendance.findById(session._id)
      .populate("records.student", "name email studentId rollNumber department semester")
      .lean();

    const totalPresentCount = (populated?.records || []).filter(
      (r) => r.attendanceStatus === "present"
    ).length;

    return res.status(200).json({
      success: true,
      message: "Attendance confirmed and saved!",
      savedCount,
      updatedCount,
      skippedDuplicateCount,
      totalPresentCount,
      session: populated,
    });
  } catch (error) {
    console.error("Confirm batch attendance error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to confirm and save attendance",
    });
  }
};

// TEACHER: Manually correct or mark a student's attendance record
export const correctAttendanceRecord = async (req, res) => {
  try {
    const { sessionId, studentId } = req.params;
    const { attendanceStatus, note } = req.body;

    if (!["present", "absent"].includes(attendanceStatus)) {
      return res.status(400).json({
        success: false,
        message: "attendanceStatus must be 'present' or 'absent'",
      });
    }

    const session = await Attendance.findOne({
      _id: sessionId,
      teacher: req.user.id,
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Attendance session not found",
      });
    }

    const studentExists = await User.exists({ _id: studentId, role: "student" });
    if (!studentExists) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const existing = session.records.find(
      (r) => r.student.toString() === studentId
    );

    if (existing) {
      existing.attendanceStatus = attendanceStatus;
      existing.method = "manual";
      existing.correctedBy = req.user.id;
      existing.markedAt = new Date();
      existing.note = note ? String(note).trim() : "";
    } else {
      session.records.push({
        student: studentId,
        attendanceStatus,
        method: "manual",
        correctedBy: req.user.id,
        markedAt: new Date(),
        note: note ? String(note).trim() : "",
      });
    }

    await session.save();

    const updated = await Attendance.findById(session._id)
      .populate("records.student", "name email rollNumber")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Attendance record updated",
      session: updated,
    });
  } catch (error) {
    console.error("Manual correction error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update attendance record",
    });
  }
};

// TEACHER: Close attendance session
export const closeSession = async (req, res) => {
  try {
    const session = await Attendance.findOne({
      _id: req.params.sessionId,
      teacher: req.user.id,
    });

    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Session not found",
      });
    }

    session.status = "closed";
    await session.save();

    res.status(200).json({
      success: true,
      message: "Attendance session closed!",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      success: false,
      message: "Failed to close session",
    });
  }
};
