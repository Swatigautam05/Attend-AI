import LeaveRequest from "../models/LeaveRequest.js";
import User from "../models/User.js";
import { sendSickLeaveEmail } from "../utils/mailer.js";

// STUDENT: List teachers to optionally address sick leave to
export const listTeachers = async (req, res) => {
  try {
    const teachers = await User.find({ role: "teacher" })
      .select("name email department")
      .sort({ name: 1 })
      .lean();
    return res.status(200).json({ success: true, teachers });
  } catch (error) {
    console.error("List teachers error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load teachers",
    });
  }
};

// STUDENT: Apply for sick leave (> 3 days) and notify teacher(s) via portal + email
export const createLeaveRequest = async (req, res) => {
  try {
    const {
      startDate,
      endDate,
      reason,
      teacherId,
      attachmentName,
      attachmentData,
    } = req.body;

    if (!startDate || !endDate || !String(reason || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Start date, end date, and reason are required",
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid start or end date",
      });
    }

    if (end < start) {
      return res.status(400).json({
        success: false,
        message: "End date cannot be before start date",
      });
    }

    const daysCount = Math.floor((end - start) / (1000 * 60 * 60 * 24)) + 1;
    if (daysCount <= 3) {
      return res.status(400).json({
        success: false,
        message:
          "Sick leave application is required only for more than 3 days (4 or more days).",
      });
    }

    if (attachmentData && String(attachmentData).length > 7_000_000) {
      return res.status(400).json({
        success: false,
        message: "Medical certificate attachment is too large (max ~5 MB)",
      });
    }

    const student = await User.findById(req.user.id)
      .select("name email rollNumber studentId")
      .lean();

    let targetTeachers = [];
    if (teacherId) {
      const one = await User.findOne({ _id: teacherId, role: "teacher" })
        .select("name email")
        .lean();
      if (one) targetTeachers = [one];
    }
    if (targetTeachers.length === 0) {
      targetTeachers = await User.find({ role: "teacher" })
        .select("name email")
        .lean();
    }

    const leave = await LeaveRequest.create({
      student: req.user.id,
      teacher: teacherId || null,
      startDate: start,
      endDate: end,
      daysCount,
      reason: String(reason).trim(),
      attachmentName: attachmentName ? String(attachmentName).trim() : null,
      attachmentData: attachmentData || null,
    });

    const emailStatus = await sendSickLeaveEmail({
      recipients: targetTeachers,
      studentName: student?.name || "Student",
      studentRoll: student?.rollNumber || student?.studentId || "N/A",
      studentEmail: student?.email || "",
      startDate: start,
      endDate: end,
      daysCount,
      reason: String(reason).trim(),
    });

    const populated = await LeaveRequest.findById(leave._id)
      .populate("student", "name email rollNumber department semester")
      .populate("teacher", "name email")
      .lean();

    return res.status(201).json({
      success: true,
      message: emailStatus.sent
        ? "Sick leave submitted! Teacher notified on portal and via email."
        : "Sick leave submitted! Teacher notified on the portal.",
      leave: populated,
      emailStatus,
    });
  } catch (error) {
    console.error("Create leave request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit sick leave request",
    });
  }
};

// STUDENT / TEACHER: List sick leave requests
export const listLeaveRequests = async (req, res) => {
  try {
    const query =
      req.user.role === "student"
        ? { student: req.user.id }
        : { $or: [{ teacher: null }, { teacher: req.user.id }] };

    const leaves = await LeaveRequest.find(query)
      .sort({ createdAt: -1 })
      .populate("student", "name email rollNumber department semester")
      .populate("teacher", "name email")
      .populate("reviewedBy", "name")
      .lean();

    return res.status(200).json({
      success: true,
      leaves,
    });
  } catch (error) {
    console.error("List leave requests error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load leave requests",
    });
  }
};

// TEACHER: Approve or reject sick leave request
export const reviewLeaveRequest = async (req, res) => {
  try {
    const { status, teacherRemark } = req.body;
    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be approved or rejected",
      });
    }

    const updated = await LeaveRequest.findByIdAndUpdate(
      req.params.id,
      {
        status,
        teacherRemark: teacherRemark ? String(teacherRemark).trim() : "",
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      },
      { new: true }
    )
      .populate("student", "name email rollNumber department semester")
      .populate("teacher", "name email")
      .populate("reviewedBy", "name")
      .lean();

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Leave request ${status}`,
      leave: updated,
    });
  } catch (error) {
    console.error("Review leave request error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update leave request",
    });
  }
};
