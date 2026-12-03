import test from "node:test";
import assert from "node:assert/strict";
import { mergeIdentitiesAcrossPhotos } from "../utils/identityMerger.js";

const STUDENTS = [
  { _id: "s1", name: "Alice", rollNumber: "CS01", isFaceRegistered: true },
  { _id: "s2", name: "Bob", rollNumber: "CS02", isFaceRegistered: true },
  { _id: "s3", name: "Charlie", rollNumber: "CS03", isFaceRegistered: true },
  { _id: "s4", name: "Diana", rollNumber: "CS04", isFaceRegistered: false },
];

test("merges repeated students across overlapping photos and keeps strongest match", () => {
  const detections = [
    {
      photoIndex: 0,
      box: { x: 10, y: 10, width: 100, height: 100 },
      status: "recognized",
      studentId: "s1",
      confidence: 0.74,
      qualityPassed: true,
    },
    {
      photoIndex: 1,
      box: { x: 40, y: 20, width: 120, height: 120 },
      status: "recognized",
      studentId: "s1",
      confidence: 0.91,
      qualityPassed: true,
    },
    {
      photoIndex: 1,
      box: { x: 200, y: 20, width: 110, height: 110 },
      status: "recognized",
      studentId: "s2",
      confidence: 0.83,
      qualityPassed: true,
    },
  ];

  const merged = mergeIdentitiesAcrossPhotos({
    detections,
    classStudents: STUDENTS,
  });

  assert.equal(merged.counts.recognized, 2);
  assert.equal(merged.counts.uncertain, 0);
  assert.equal(merged.counts.notDetected, 2);

  const alice = merged.recognized.find((r) => r.studentId === "s1");
  assert.equal(alice.confidence, 0.91);
  assert.equal(alice.bestPhotoIndex, 1);
  assert.equal(alice.matchCount, 2);
  assert.deepEqual(alice.photoIndices, [0, 1]);
});

test("flags same-photo duplicate matches and ambiguous matches as uncertain", () => {
  const detections = [
    // Two distinct faces in Photo 0 both matching s1 -> conflict!
    {
      photoIndex: 0,
      box: { x: 10, y: 10, width: 100, height: 100 },
      status: "recognized",
      studentId: "s1",
      confidence: 0.82,
      qualityPassed: true,
    },
    {
      photoIndex: 0,
      box: { x: 180, y: 10, width: 100, height: 100 },
      status: "recognized",
      studentId: "s1",
      confidence: 0.78,
      qualityPassed: true,
    },
    // Ambiguous match between s2 and s3 in Photo 1
    {
      photoIndex: 1,
      box: { x: 30, y: 20, width: 110, height: 110 },
      status: "ambiguous",
      studentId: "s2",
      secondStudentId: "s3",
      confidence: 0.71,
      secondConfidence: 0.68,
      qualityPassed: true,
      reason: "Ambiguous match: margin 0.030 < 0.060",
    },
    // Unknown face + poor quality face
    {
      photoIndex: 1,
      box: { x: 300, y: 20, width: 100, height: 100 },
      status: "unknown",
      studentId: null,
      confidence: 0.42,
      qualityPassed: true,
      reason: "Below threshold",
    },
    {
      photoIndex: 1,
      box: { x: 420, y: 20, width: 40, height: 40 },
      status: "rejected",
      studentId: null,
      confidence: 0,
      qualityPassed: false,
      reason: "Image too blurry",
    },
  ];

  const merged = mergeIdentitiesAcrossPhotos({
    detections,
    classStudents: STUDENTS,
  });

  assert.equal(merged.counts.recognized, 0);
  assert.equal(merged.counts.uncertain, 3); // s1, s2, s3
  assert.equal(merged.counts.notDetected, 1); // s4
  assert.equal(merged.counts.unknownFaces, 1);
  assert.equal(merged.counts.rejectedFaces, 1);

  const alice = merged.uncertain.find((u) => u.studentId === "s1");
  assert.ok(alice.conflictReasons.some((r) => r.includes("Multiple faces")));
});
