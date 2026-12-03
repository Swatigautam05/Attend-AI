import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      enum: ["student", "teacher"],
      required: true,
    },

    studentId: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    rollNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    employeeId: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    department: {
      type: String,
      trim: true,
      default: null,
    },

    semester: {
      type: String,
      trim: true,
      default: null,
    },

    isApproved: {
      type: Boolean,
      default: true,
    },

    profilePic: {
      type: String,
      default: null,
    },

    parentName: {
      type: String,
      trim: true,
      default: null,
    },

    phoneNumber: {
      type: String,
      trim: true,
      default: null,
    },

    gender: {
      type: String,
      trim: true,
      default: null,
    },

    dob: {
      type: String,
      trim: true,
      default: null,
    },

    bloodGroup: {
      type: String,
      trim: true,
      default: null,
    },

    fatherName: {
      type: String,
      trim: true,
      default: null,
    },

    fatherMobile: {
      type: String,
      trim: true,
      default: null,
    },

    motherName: {
      type: String,
      trim: true,
      default: null,
    },

    motherMobile: {
      type: String,
      trim: true,
      default: null,
    },

    guardianName: {
      type: String,
      trim: true,
      default: null,
    },

    guardianMobile: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

export default User;
