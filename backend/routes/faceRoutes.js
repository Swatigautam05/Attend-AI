import express from "express";
import {
  getFaceStatus,
  registerFace,
  revokeFace,
} from "../controllers/faceController.js";
import { authorizeRole, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/status", protect, authorizeRole("student"), getFaceStatus);
router.post("/register", protect, authorizeRole("student"), registerFace);
router.delete("/revoke", protect, authorizeRole("student"), revokeFace);

export default router;
