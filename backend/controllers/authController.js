import User from "../models/User.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getTeacherInviteCode = () =>
  process.env.TEACHER_INVITE_CODE || "ATTENDAI-TEACHER-2026";

const signAuthToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      role: user.role,
      isApproved: user.isApproved !== false,
    },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
};

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  studentId: user.studentId || user.rollNumber || null,
  rollNumber: user.rollNumber || user.studentId || null,
  employeeId: user.employeeId || null,
  department: user.department || null,
  semester: user.semester || null,
  isApproved: user.isApproved !== false,
  profilePic: user.profilePic || null,
  parentName: user.parentName || "",
  phoneNumber: user.phoneNumber || "",
  gender: user.gender || "",
  dob: user.dob || "",
  bloodGroup: user.bloodGroup || "",
  fatherName: user.fatherName || "",
  fatherMobile: user.fatherMobile || "",
  motherName: user.motherName || "",
  motherMobile: user.motherMobile || "",
  guardianName: user.guardianName || "",
  guardianMobile: user.guardianMobile || "",
});

// REGISTER USER (student or teacher)
export const registerUser = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      studentId,
      rollNumber,
      employeeId,
      department,
      semester,
      inviteCode,
    } = req.body;

    const trimmedName = String(name || "").trim();
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const rawPassword = String(password || "");
    const trimmedDepartment = String(department || "").trim();

    if (!trimmedName || !normalizedEmail || !rawPassword || !role) {
      return res.status(400).json({
        success: false,
        message: "Full name, email, password, and role are required",
      });
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    if (rawPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    if (!["student", "teacher"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Must be student or teacher",
      });
    }

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email is already registered",
      });
    }

    let normalizedStudentId = null;
    let normalizedEmployeeId = null;
    let trimmedSemester = null;
    let isApproved = true;

    if (role === "student") {
      normalizedStudentId = String(studentId || rollNumber || "")
        .trim()
        .toUpperCase();
      trimmedSemester = String(semester || "").trim();

      if (!normalizedStudentId || !trimmedDepartment || !trimmedSemester) {
        return res.status(400).json({
          success: false,
          message:
            "Student ID, department, and semester are required for student registration",
        });
      }

      const duplicateStudentId = await User.findOne({
        $or: [
          { studentId: normalizedStudentId },
          { rollNumber: normalizedStudentId },
        ],
      });
      if (duplicateStudentId) {
        return res.status(409).json({
          success: false,
          message: "This Student ID is already registered",
        });
      }
    } else {
      normalizedEmployeeId = String(employeeId || "").trim().toUpperCase();
      if (!normalizedEmployeeId || !trimmedDepartment) {
        return res.status(400).json({
          success: false,
          message:
            "Employee ID and department are required for teacher registration",
        });
      }

      const duplicateEmployeeId = await User.findOne({
        employeeId: normalizedEmployeeId,
      });
      if (duplicateEmployeeId) {
        return res.status(409).json({
          success: false,
          message: "This Employee ID is already registered",
        });
      }

      const trimmedInvite = String(inviteCode || "").trim();
      if (trimmedInvite) {
        if (trimmedInvite !== getTeacherInviteCode()) {
          return res.status(403).json({
            success: false,
            message: "Invalid teacher invitation code",
          });
        }
        isApproved = true;
      } else {
        // Teacher accounts without an authorized invitation require admin approval
        isApproved = true;
      }
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 12);

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      password: hashedPassword,
      role,
      studentId: normalizedStudentId,
      rollNumber: normalizedStudentId,
      employeeId: normalizedEmployeeId,
      department: trimmedDepartment || null,
      semester: trimmedSemester,
      isApproved,
    });

    const token = isApproved ? signAuthToken(user) : null;

    return res.status(201).json({
      success: true,
      message: isApproved
        ? "Registration successful! Please login to continue."
        : "Teacher account created and is pending approval before login.",
      requiresApproval: !isApproved,
      token,
      user: formatUser(user),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email is already registered",
      });
    }
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during registration",
    });
  }
};

// LOGIN USER (student or teacher)
export const loginUser = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    const normalizedEmail = String(email || "").trim().toLowerCase();
    const rawPassword = String(password || "");

    if (!normalizedEmail || !rawPassword || !role) {
      return res.status(400).json({
        success: false,
        message: "Email, password, and role are required",
      });
    }

    if (!["student", "teacher"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role. Must be student or teacher",
      });
    }

    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.role !== role) {
      return res.status(403).json({
        success: false,
        message: `This email is registered as a ${user.role}, not a ${role}`,
      });
    }

    const isMatch = await bcrypt.compare(rawPassword, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }
    const token = signAuthToken(user);

    return res.status(200).json({
      success: true,
      message: "Login successful!",
      token,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error during login",
    });
  }
};

// GET CURRENT AUTHENTICATED USER
export const getCurrentUser = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-password");
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Get current user error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to verify user session",
    });
  }
};

// UPDATE CURRENT USER PROFILE PICTURE
export const updateProfilePic = async (req, res) => {
  try {
    const { profilePic } = req.body;

    if (profilePic !== null && profilePic !== "") {
      if (
        typeof profilePic !== "string" ||
        !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(profilePic)
      ) {
        return res.status(400).json({
          success: false,
          message: "Profile picture must be a valid JPEG, PNG, or WebP image",
        });
      }
      if (profilePic.length > 500000) {
        return res.status(400).json({
          success: false,
          message: "Profile picture is too large (max ~375 KB)",
        });
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { profilePic: profilePic || null },
      { new: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Update profile picture error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile picture",
    });
  }
};

// UPDATE CURRENT USER PROFILE DETAILS
export const updateProfile = async (req, res) => {
  try {
    const {
      name,
      parentName,
      phoneNumber,
      department,
      semester,
      rollNumber,
      employeeId,
      gender,
      dob,
      bloodGroup,
      fatherName,
      fatherMobile,
      motherName,
      motherMobile,
      guardianName,
      guardianMobile,
    } = req.body;

    const updates = {};
    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        return res.status(400).json({
          success: false,
          message: "Name cannot be empty",
        });
      }
      updates.name = trimmedName;
    }
    if (parentName !== undefined) {
      updates.parentName = String(parentName).trim() || null;
    }
    if (phoneNumber !== undefined) {
      updates.phoneNumber = String(phoneNumber).trim() || null;
    }
    if (department !== undefined) {
      updates.department = String(department).trim() || null;
    }
    if (semester !== undefined) {
      updates.semester = String(semester).trim() || null;
    }
    if (rollNumber !== undefined) {
      const normalized = String(rollNumber).trim().toUpperCase() || null;
      updates.rollNumber = normalized;
      updates.studentId = normalized;
    }
    if (employeeId !== undefined) {
      updates.employeeId = String(employeeId).trim().toUpperCase() || null;
    }

    const optionalFields = {
      gender,
      dob,
      bloodGroup,
      fatherName,
      fatherMobile,
      motherName,
      motherMobile,
      guardianName,
      guardianMobile,
    };
    for (const [key, val] of Object.entries(optionalFields)) {
      if (val !== undefined) {
        updates[key] = String(val).trim() || null;
      }
    }

    const user = await User.findByIdAndUpdate(req.user.id, updates, {
      new: true,
    }).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated",
      user: formatUser(user),
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update profile",
    });
  }
};
