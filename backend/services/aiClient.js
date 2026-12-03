const getConfig = () => ({
  baseUrl: process.env.AI_SERVICE_URL || "http://127.0.0.1:8000",
  serviceKey:
    process.env.AI_SERVICE_KEY || "attendai-internal-dev-key-2026",
});

const postToAiService = async (path, body, timeoutMs = 20000) => {
  const { baseUrl, serviceKey } = getConfig();
  const url = `${baseUrl.replace(/\/$/, "")}${path}`;

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-AI-Service-Key": serviceKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const error = new Error(
      "Face recognition AI service is unreachable. Please ensure ai-service is running."
    );
    error.statusCode = 503;
    error.cause = err;
    throw error;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data?.detail;
    const isServiceAuthError =
      response.status === 401 || response.status === 403;
    const message = isServiceAuthError
      ? "Face recognition AI service authentication failed. Check AI_SERVICE_KEY configuration."
      : typeof detail === "string"
        ? detail
        : detail?.message || "AI service rejected the request";
    const error = new Error(message);
    // Never forward upstream 401/403 as a client 401, which would log the user out.
    error.statusCode = isServiceAuthError ? 502 : response.status;
    error.details = typeof detail === "object" ? detail : null;
    throw error;
  }

  return data;
};

export const validateAndEmbedFace = ({
  studentId,
  consentGiven,
  frames,
  requireLiveness = true,
}) => {
  return postToAiService("/api/v1/faces/validate-and-embed", {
    student_id: String(studentId),
    consent_given: Boolean(consentGiven),
    frames,
    require_liveness: requireLiveness,
  });
};

export const recognizeFaces = ({
  frames,
  candidates,
  threshold = null,
  requireLiveness = null,
}) => {
  const payload = { frames, candidates };
  if (threshold !== null && threshold !== undefined) {
    payload.threshold = threshold;
  }
  if (requireLiveness !== null && requireLiveness !== undefined) {
    payload.require_liveness = requireLiveness;
  }
  return postToAiService("/api/v1/faces/recognize", payload);
};

export const recognizeBatchPhotos = ({
  photos,
  candidates,
  threshold = null,
}) => {
  const payload = { photos, candidates };
  if (threshold !== null && threshold !== undefined) {
    payload.threshold = threshold;
  }
  return postToAiService("/api/v1/faces/recognize-batch", payload, 45000);
};
