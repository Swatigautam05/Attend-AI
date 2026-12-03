# AttendAI Face Recognition AI Service

Internal Python FastAPI microservice for **AttendAI** providing face detection, landmark geometry, quality gating, basic liveness verification, and FaceNet embedding extraction & matching.

## Stack

- **Python 3.12** (virtual environment in `ai-service/.venv`)
- **FastAPI + Uvicorn** for REST APIs & OpenAPI docs (`/docs`, `/redoc`)
- **MediaPipe Tasks** (`FaceDetector` + `FaceLandmarker`) for multi-face detection and 478-point facial landmarks
- **FaceNet (`facenet-pytorch` `InceptionResnetV1`, pretrained on `vggface2`)** for 512-dimensional L2-normalized facial embeddings
- **NumPy** for vectorized cosine similarity matching & threshold calibration

## Security & Privacy Design

1. **No raw face images saved**: Uploaded base64 frames are decoded in memory only and discarded immediately after embedding extraction.
2. **Service-to-service auth**: Every biometric endpoint requires `X-AI-Service-Key` matching `AI_SERVICE_KEY`. The React frontend never calls this service directly—only the Express backend does.
3. **Consent enforcement**: `/api/v1/faces/validate-and-embed` rejects requests unless `consent_given` is `true`.
4. **Liveness + Quality gates**: Attendance recognition cannot succeed on a single static photo or face detection alone when liveness is enabled; frames must show natural blink/eye aperture change or subtle head movement across consecutive frames without duplicate frame hashes.

## Setup

```bash
cd ai-service
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Start the service:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Interactive API docs will be available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Endpoints

- `GET /health` — Service liveness probe.
- `GET /ready` — Confirms MediaPipe & FaceNet models are loaded and reports active threshold.
- `POST /api/v1/faces/validate-and-embed` — Validates consent, single-face presence, image quality, and liveness across multiple frames, then returns a 512-D L2-normalized centroid embedding.
- `POST /api/v1/faces/recognize` — Detects multiple faces in camera frames, verifies liveness and quality, compares against candidate student embeddings using NumPy cosine similarity + ambiguity margin, and returns bounding boxes, student IDs (or `unknown`/`rejected`), and confidence scores.

## Threshold Calibration

Run on a labeled folder (`val_faces/<student_id>/*.jpg`) to tune `MATCH_THRESHOLD`:

```bash
python calibration/calibrate_threshold.py --dataset /path/to/val_faces --output calibration/sample_config.json
```

Or run in synthetic demo mode:

```bash
python calibration/calibrate_threshold.py
```

## Running Tests

```bash
pytest -v
```
