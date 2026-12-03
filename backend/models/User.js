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
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

export default User;
