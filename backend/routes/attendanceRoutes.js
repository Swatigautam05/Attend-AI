import express from "express";

import {
  createSession,
  listSessions,
  getSessionDetails,
  markAttendance,
  recognizeAndMarkAttendance,
  recognizeBatchClassroomPhotos,
  confirmBatchAttendance,
  correctAttendanceRecord,
  closeSession,
} from "../controllers/attendanceController.js";

import {
  protect,
  authorizeRole,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// List sessions (teacher: own sessions; student: open & attended sessions)
router.get("/sessions", protect, listSessions);

// Teacher creates a session
router.post(
  "/sessions",
  protect,
  authorizeRole("teacher"),
  createSession
);

// Teacher fetches session details + student roster
router.get(
  "/sessions/:sessionId",
  protect,
  authorizeRole("teacher"),
  getSessionDetails
);

// Teacher runs face recognition on camera frames for an open session
router.post(
  "/sessions/:sessionId/recognize",
  protect,
  authorizeRole("teacher"),
  recognizeAndMarkAttendance
);

// Teacher sends multiple classroom photographs for batch face detection & matching
router.post(
  "/sessions/:sessionId/recognize-batch",
  protect,
  authorizeRole("teacher"),
  recognizeBatchClassroomPhotos
);

// Teacher confirms reviewed multi-photo attendance before saving
router.post(
  "/sessions/:sessionId/confirm-attendance",
  protect,
  authorizeRole("teacher"),
  confirmBatchAttendance
);

// Teacher manually corrects a student's attendance
router.patch(
  "/sessions/:sessionId/records/:studentId",
  protect,
  authorizeRole("teacher"),
  correctAttendanceRecord
);

// Student marks attendance (manual fallback)
router.post(
  "/mark/:sessionId",
  protect,
  authorizeRole("student"),
  markAttendance
);

// Teacher closes a session
router.patch(
  "/sessions/:sessionId/close",
  protect,
  authorizeRole("teacher"),
  closeSession
);

export default router;
