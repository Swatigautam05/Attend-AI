import express from "express";
import { listMarks, createMark, deleteMark } from "../controllers/markController.js";
import { authorizeRole, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, listMarks);
router.post("/", protect, authorizeRole("teacher"), createMark);
router.delete("/:id", protect, authorizeRole("teacher"), deleteMark);

export default router;
