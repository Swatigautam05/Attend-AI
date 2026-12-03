import express from "express";
import {
  listNotes,
  createNote,
  deleteNote,
} from "../controllers/noteController.js";
import { authorizeRole, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, listNotes);
router.post("/", protect, authorizeRole("teacher"), createNote);
router.delete("/:id", protect, authorizeRole("teacher"), deleteNote);

export default router;
