import FaceProfile from "../models/FaceProfile.js";
import User from "../models/User.js";
import { validateAndEmbedFace } from "../services/aiClient.js";
import { encryptEmbedding } from "../utils/biometricCrypto.js";

// STUDENT: Get current biometric registration status (never returns embeddings)
export const getFaceStatus = async (req, res) => {
  try {
    const profile = await FaceProfile.findOne({ student: req.user.id }).lean();
    const user = await User.findById(req.user.id).select("rollNumber name").lean();

    if (!profile) {
      return res.status(200).json({
        success: true,
        isRegistered: false,
        consentGiven: false,
        rollNumber: user?.rollNumber || null,
      });
    }

    return res.status(200).json({
      success: true,
      isRegistered: true,
      consentGiven: profile.consentGiven,
      consentTimestamp: profile.consentTimestamp,
      consentVersion: profile.consentVersion,
      samplesAccepted: profile.samplesAccepted,
      modelVersion: profile.modelVersion,
      updatedAt: profile.updatedAt,
      rollNumber: user?.rollNumber || null,
    });
  } catch (error) {
    console.error("Get face status error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load face registration status",
    });
  }
};

// STUDENT: Register or update facial embedding with explicit consent
export const registerFace = async (req, res) => {
  try {
    const { consentGiven, frames, rollNumber } = req.body;

    if (consentGiven !== true) {
      return res.status(400).json({
        success: false,
        message: "Explicit biometric consent is required before registration",
      });
    }

    if (!Array.isArray(frames) || frames.length < 2 || frames.length > 10) {
      return res.status(400).json({
        success: false,
        message: "Please provide between 2 and 10 captured face frames",
      });
    }

    if (rollNumber && String(rollNumber).trim()) {
      await User.findByIdAndUpdate(req.user.id, {
        rollNumber: String(rollNumber).trim().toUpperCase(),
      });
    }

    const aiResult = await validateAndEmbedFace({
      studentId: req.user.id,
      consentGiven: true,
      frames,
      requireLiveness: true,
    });

    const encryptedEmbedding = encryptEmbedding(aiResult.embedding);

    const profile = await FaceProfile.findOneAndUpdate(
      { student: req.user.id },
      {
        student: req.user.id,
        consentGiven: true,
        consentTimestamp: new Date(),
        consentVersion: "1.0",
        encryptedEmbedding,
        embeddingDim: aiResult.embedding_dim || 512,
        samplesAccepted: aiResult.frames_accepted,
        modelVersion: "FaceNet-InceptionResnetV1-VGGFace2",
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    return res.status(200).json({
      success: true,
      message: "Face profile registered securely!",
      isRegistered: true,
      framesReceived: aiResult.frames_received,
      framesAccepted: aiResult.frames_accepted,
      liveness: aiResult.liveness,
      consentTimestamp: profile.consentTimestamp,
    });
  } catch (error) {
    console.error("Register face error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to register face profile",
      details: error.details || null,
    });
  }
};

// STUDENT: Revoke biometric consent & delete stored embedding
export const revokeFace = async (req, res) => {
  try {
    await FaceProfile.findOneAndDelete({ student: req.user.id });
    return res.status(200).json({
      success: true,
      message: "Biometric face profile deleted",
      isRegistered: false,
    });
  } catch (error) {
    console.error("Revoke face error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to delete face profile",
    });
  }
};
