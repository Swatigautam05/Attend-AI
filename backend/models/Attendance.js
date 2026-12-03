
import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    subject: {
      type: String,
      required: true,
      trim: true,
    },

    className: {
      type: String,
      required: true,
      trim: true,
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

    date: {
      type: Date,
      default: Date.now,
    },

    teacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["open", "closed"],
      default: "open",
    },

    records: [
      {
        student: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },

        attendanceStatus: {
          type: String,
          enum: ["present", "absent"],
          default: "present",
        },

        markedAt: {
          type: Date,
          default: Date.now,
        },

        method: {
          type: String,
          enum: ["manual", "face-recognition"],
          default: "manual",
        },

        confidence: {
          type: Number,
          min: 0,
          max: 1,
          default: null,
        },

        correctedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          default: null,
        },

        note: {
          type: String,
          trim: true,
          default: "",
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Attendance = mongoose.model("Attendance", attendanceSchema);

export default Attendance;
