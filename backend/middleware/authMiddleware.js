import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Not authorized. Please login.",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("role isApproved").lean();
    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account no longer exists. Please login again.",
      });
    }

    if (user.role === "teacher" && user.isApproved === false) {
      return res.status(403).json({
        success: false,
        message: "Teacher account is pending approval.",
      });
    }

    req.user = {
      id: decoded.id,
      role: user.role,
      isApproved: user.isApproved !== false,
    };

    next();
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
  }
};

export const authorizeRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied",
      });
    }

    next();
  };
};
