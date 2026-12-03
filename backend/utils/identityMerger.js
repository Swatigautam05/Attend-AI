/**
 * Merge multi-photo face recognition detections into unique per-student results.
 *
 * Rules:
 * - Count each student at most once across all classroom photographs.
 * - Retain the strongest reliable match (highest confidence among quality-passed detections).
 * - Flag conflicting results:
 *   1. Multiple faces in the same photo matching the same student.
 *   2. Ambiguous matches (within ambiguity margin of another student).
 *   3. Cross-photo conflict where a student is involved in an ambiguous match.
 * - Separate unknown and low-quality rejected faces.
 * - List remaining class students as "notDetected" (never auto-marked absent).
 */
export const mergeIdentitiesAcrossPhotos = ({
  detections = [],
  classStudents = [],
}) => {
  const studentById = new Map(
    classStudents.map((s) => [String(s._id || s.id), s])
  );

  const unknownFaces = [];
  const rejectedFaces = [];

  // Track detections per student and detect same-photo duplicates
  const perStudent = new Map();
  const perPhotoStudentCounts = new Map(); // `${photoIndex}:${studentId}` -> count

  const ensureEntry = (studentId) => {
    const sid = String(studentId);
    if (!perStudent.has(sid)) {
      const stu = studentById.get(sid);
      perStudent.set(sid, {
        studentId: sid,
        name: stu?.name || "Unknown",
        rollNumber: stu?.rollNumber || stu?.studentId || "N/A",
        department: stu?.department || null,
        semester: stu?.semester || null,
        recognizedMatches: [],
        ambiguousMatches: [],
        conflictReasons: new Set(),
        conflictingWith: new Map(), // otherStudentId -> name
      });
    }
    return perStudent.get(sid);
  };

  for (const det of detections) {
    if (det.status === "rejected" || det.qualityPassed === false) {
      rejectedFaces.push({
        photoIndex: det.photoIndex,
        box: det.box,
        reason: det.reason || "Low image quality",
      });
      continue;
    }

    if (det.status === "unknown" || !det.studentId) {
      unknownFaces.push({
        photoIndex: det.photoIndex,
        box: det.box,
        confidence: det.confidence ?? 0,
        reason: det.reason || "Unrecognized face",
      });
      continue;
    }

    const sid = String(det.studentId);
    const key = `${det.photoIndex}:${sid}`;
    perPhotoStudentCounts.set(key, (perPhotoStudentCounts.get(key) || 0) + 1);

    const entry = ensureEntry(sid);
    if (det.status === "recognized") {
      entry.recognizedMatches.push(det);
    } else if (det.status === "ambiguous") {
      entry.ambiguousMatches.push(det);
      entry.conflictReasons.add(
        det.reason ||
          `Ambiguous match in Photo #${det.photoIndex + 1}`
      );
      if (det.secondStudentId) {
        const secondId = String(det.secondStudentId);
        const secondStu = studentById.get(secondId);
        entry.conflictingWith.set(
          secondId,
          det.secondName || secondStu?.name || secondId
        );

        // Also flag runner-up student if they appear in this batch
        const secondEntry = ensureEntry(secondId);
        secondEntry.conflictReasons.add(
          `Conflicting close match with ${entry.name} in Photo #${det.photoIndex + 1}`
        );
        secondEntry.conflictingWith.set(sid, entry.name);
        secondEntry.ambiguousMatches.push({
          ...det,
          confidence: det.secondConfidence ?? det.confidence,
        });
      }
    }
  }

  // Flag same-photo duplicate identity conflicts
  for (const [key, count] of perPhotoStudentCounts.entries()) {
    if (count > 1) {
      const [photoIdxStr, sid] = key.split(":");
      const entry = ensureEntry(sid);
      entry.conflictReasons.add(
        `Multiple faces (${count}) matched ${entry.name} in Photo #${
          Number(photoIdxStr) + 1
        }`
      );
    }
  }

  const recognized = [];
  const uncertain = [];
  const accountedStudentIds = new Set();

  for (const [sid, entry] of perStudent.entries()) {
    accountedStudentIds.add(sid);

    const allMatches = [
      ...entry.recognizedMatches,
      ...entry.ambiguousMatches,
    ];
    if (allMatches.length === 0) continue;

    // Retain strongest reliable match (prefer recognized over ambiguous, then highest confidence)
    const sortedReliable = [...entry.recognizedMatches].sort(
      (a, b) => (b.confidence || 0) - (a.confidence || 0)
    );
    const sortedAll = [...allMatches].sort(
      (a, b) => (b.confidence || 0) - (a.confidence || 0)
    );
    const strongest = sortedReliable[0] || sortedAll[0];

    const photoIndices = Array.from(
      new Set(allMatches.map((m) => m.photoIndex))
    ).sort((a, b) => a - b);

    const hasConflicts = entry.conflictReasons.size > 0;
    const hasReliableMatch = entry.recognizedMatches.length > 0;

    if (hasReliableMatch && !hasConflicts) {
      recognized.push({
        studentId: sid,
        name: entry.name,
        rollNumber: entry.rollNumber,
        department: entry.department,
        semester: entry.semester,
        status: "recognized",
        confidence: strongest.confidence,
        bestPhotoIndex: strongest.photoIndex,
        bestBox: strongest.box,
        matchCount: entry.recognizedMatches.length,
        photoIndices,
      });
    } else {
      uncertain.push({
        studentId: sid,
        name: entry.name,
        rollNumber: entry.rollNumber,
        department: entry.department,
        semester: entry.semester,
        status: "uncertain",
        confidence: strongest.confidence,
        bestPhotoIndex: strongest.photoIndex,
        bestBox: strongest.box,
        matchCount: allMatches.length,
        photoIndices,
        conflictReasons: Array.from(entry.conflictReasons),
        conflictingWith: Array.from(entry.conflictingWith.entries()).map(
          ([otherId, otherName]) => ({
            studentId: otherId,
            name: otherName,
          })
        ),
      });
    }
  }

  const notDetected = classStudents
    .filter((s) => !accountedStudentIds.has(String(s._id || s.id)))
    .map((s) => ({
      studentId: String(s._id || s.id),
      name: s.name,
      rollNumber: s.rollNumber || s.studentId || "N/A",
      department: s.department || null,
      semester: s.semester || null,
      isFaceRegistered: Boolean(s.isFaceRegistered),
      status: "not-detected",
    }));

  const sortByName = (a, b) => a.name.localeCompare(b.name);
  recognized.sort(sortByName);
  uncertain.sort(sortByName);
  notDetected.sort(sortByName);

  return {
    recognized,
    uncertain,
    notDetected,
    unknownFaces,
    rejectedFaces,
    counts: {
      recognized: recognized.length,
      uncertain: uncertain.length,
      notDetected: notDetected.length,
      unknownFaces: unknownFaces.length,
      rejectedFaces: rejectedFaces.length,
      totalClassStudents: classStudents.length,
    },
  };
};
