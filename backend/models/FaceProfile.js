import mongoose from "mongoose";

const faceProfileSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },

    consentGiven: {
      type: Boolean,
      required: true,
    },

    consentTimestamp: {
      type: Date,
      required: true,
    },

    consentVersion: {
      type: String,
      default: "1.0",
    },

    encryptedEmbedding: {
      iv: { type: String, required: true, select: false },
      authTag: { type: String, required: true, select: false },
      ciphertext: { type: String, required: true, select: false },
    },

    embeddingDim: {
      type: Number,
      default: 512,
    },

    samplesAccepted: {
      type: Number,
      default: 0,
    },

    modelVersion: {
      type: String,
      default: "FaceNet-InceptionResnetV1-VGGFace2",
    },
  },
  {
    timestamps: true,
  }
);

const FaceProfile = mongoose.model("FaceProfile", faceProfileSchema);

export default FaceProfile;
