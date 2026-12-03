import authRoutes from "./routes/authRoutes.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import faceRoutes from "./routes/faceRoutes.js";
import noteRoutes from "./routes/noteRoutes.js";
import markRoutes from "./routes/markRoutes.js";
import leaveRoutes from "./routes/leaveRoutes.js";
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(cors());
app.use(express.json({ limit: "35mb" }));
app.use("/api/auth", authRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/face", faceRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/marks", markRoutes);
app.use("/api/leaves", leaveRoutes);

// Test route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AttendAI backend is running!",
  });
});

// Start server after database connection
const startServer = async () => {
  await connectDB();

  app.listen(PORT, () => {
    console.log(`AttendAI server running on port ${PORT}`);
  });
};

startServer();
