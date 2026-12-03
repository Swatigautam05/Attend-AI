import express from "express";
import {
  listTeachers,
  createLeaveRequest,
  listLeaveRequests,
  reviewLeaveRequest,
} from "../controllers/leaveController.js";
import { authorizeRole, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/teachers", protect, authorizeRole("student"), listTeachers);
router.get("/", protect, listLeaveRequests);
router.post("/", protect, authorizeRole("student"), createLeaveRequest);
router.patch("/:id", protect, authorizeRole("teacher"), reviewLeaveRequest);

export default router;
