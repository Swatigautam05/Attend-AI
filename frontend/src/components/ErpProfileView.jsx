import { useEffect, useState } from "react";
import { CheckCircle2, Mail, Phone, Save, Shield, User } from "lucide-react";
import ProfileAvatar from "./ProfileAvatar";
import api from "../services/api";

export default function ErpProfileView({
  user,
  onUserUpdated,
  attendancePercentage = 0,
}) {
  const isStudent = user?.role === "student";

  const [form, setForm] = useState({
    name: user?.name || "",
    rollNumber: user?.rollNumber || "",
    employeeId: user?.employeeId || "",
    department: user?.department || "",
    semester: user?.semester || "",
    gender: user?.gender || "",
    dob: user?.dob || "",
    bloodGroup: user?.bloodGroup || "",
    phoneNumber: user?.phoneNumber || "",
    fatherName: user?.fatherName || user?.parentName || "",
    fatherMobile: user?.fatherMobile || "",
    motherName: user?.motherName || "",
    motherMobile: user?.motherMobile || "",
    guardianName: user?.guardianName || "",
    guardianMobile: user?.guardianMobile || "",
  });

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setForm({
      name: user?.name || "",
      rollNumber: user?.rollNumber || "",
      employeeId: user?.employeeId || "",
      department: user?.department || "",
      semester: user?.semester || "",
      gender: user?.gender || "",
      dob: user?.dob || "",
      bloodGroup: user?.bloodGroup || "",
      phoneNumber: user?.phoneNumber || "",
      fatherName: user?.fatherName || user?.parentName || "",
      fatherMobile: user?.fatherMobile || "",
      motherName: user?.motherName || "",
      motherMobile: user?.motherMobile || "",
      guardianName: user?.guardianName || "",
      guardianMobile: user?.guardianMobile || "",
    });
  }, [user]);

  const updateField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSavedMsg("");
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        phoneNumber: form.phoneNumber,
        department: form.department,
        semester: form.semester,
        gender: form.gender,
        dob: form.dob,
        bloodGroup: form.bloodGroup,
      };
      if (isStudent) {
        payload.rollNumber = form.rollNumber;
        payload.parentName = form.fatherName || form.guardianName;
        payload.fatherName = form.fatherName;
        payload.fatherMobile = form.fatherMobile;
        payload.motherName = form.motherName;
        payload.motherMobile = form.motherMobile;
        payload.guardianName = form.guardianName;
        payload.guardianMobile = form.guardianMobile;
      } else {
        payload.employeeId = form.employeeId;
      }

      const { data } = await api.patch("/auth/profile", payload);
      if (data?.user) {
        localStorage.setItem("attendai_user", JSON.stringify(data.user));
        onUserUpdated?.(data.user);
      }
      setSavedMsg("Profile updated successfully");
      setTimeout(() => setSavedMsg(""), 3000);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Profile &amp; Results</h1>
        <p className="text-sm text-slate-400">
          Personal details, guardians, and semester overview
        </p>
      </div>

      {/* Personal Information */}
      <section className="rounded-3xl bg-[#0a1326]/90 border border-blue-500/35 p-5 sm:p-6 space-y-5">
        <h2 className="text-lg font-semibold text-blue-300 text-center">
          Personal Information
        </h2>

        <div className="flex flex-col items-center gap-2">
          <ProfileAvatar user={user} onUserUpdated={onUserUpdated} />
          <span className="text-[11px] text-slate-400">
            Tap avatar to change photo
          </span>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
            <label className="block text-[10px] tracking-widest uppercase text-slate-400">
              Full Name
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={updateField("name")}
              className="mt-1 w-full bg-transparent text-base font-bold uppercase text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                {isStudent ? "Roll Number" : "Employee ID"}
              </label>
              <input
                type="text"
                value={isStudent ? form.rollNumber : form.employeeId}
                onChange={updateField(isStudent ? "rollNumber" : "employeeId")}
                placeholder={isStudent ? "e.g. 18700124056" : "e.g. EMP-101"}
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                {isStudent ? "Semester" : "Role"}
              </label>
              {isStudent ? (
                <input
                  type="text"
                  value={form.semester}
                  onChange={updateField("semester")}
                  placeholder="e.g. 5th Semester"
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
                />
              ) : (
                <p className="mt-1 text-sm font-semibold text-white capitalize">
                  {user?.role}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                Stream / Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={updateField("department")}
                placeholder="e.g. B.Tech CSE"
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                Gender
              </label>
              <input
                type="text"
                value={form.gender}
                onChange={updateField("gender")}
                placeholder="e.g. Female / Male"
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                Date of Birth
              </label>
              <input
                type="text"
                value={form.dob}
                onChange={updateField("dob")}
                placeholder="e.g. 1 Jun 2006"
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                Blood Group
              </label>
              <input
                type="text"
                value={form.bloodGroup}
                onChange={updateField("bloodGroup")}
                placeholder="e.g. B+"
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                Mobile
              </label>
              <input
                type="tel"
                value={form.phoneNumber}
                onChange={updateField("phoneNumber")}
                placeholder="e.g. 9876543210"
                className="mt-1 w-full bg-transparent text-sm font-semibold text-white outline-none"
              />
            </div>
            <span className="w-9 h-9 rounded-full bg-blue-600/90 flex items-center justify-center shrink-0">
              <Phone size={15} />
            </span>
          </div>

          <div className="rounded-2xl bg-[#060d1c] border border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] tracking-widest uppercase text-slate-400">
                Institute Email
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-200 truncate">
                {user?.email}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-blue-600/90 flex items-center justify-center shrink-0">
              <Mail size={15} />
            </span>
          </div>
        </div>
      </section>

      {/* Guardian Information (Students) */}
      {isStudent && (
        <section className="rounded-3xl bg-[#0a1326]/90 border border-emerald-500/35 p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-semibold text-emerald-400">
            Guardian Information
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                  <User size={15} />
                </span>
                <span className="font-semibold text-sm">Father</span>
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Name
                </label>
                <input
                  type="text"
                  value={form.fatherName}
                  onChange={updateField("fatherName")}
                  placeholder="Father's name"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Mobile
                </label>
                <input
                  type="tel"
                  value={form.fatherMobile}
                  onChange={updateField("fatherMobile")}
                  placeholder="Phone number"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                  <User size={15} />
                </span>
                <span className="font-semibold text-sm">Mother</span>
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Name
                </label>
                <input
                  type="text"
                  value={form.motherName}
                  onChange={updateField("motherName")}
                  placeholder="Mother's name"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Mobile
                </label>
                <input
                  type="tel"
                  value={form.motherMobile}
                  onChange={updateField("motherMobile")}
                  placeholder="Phone number"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
                  <Shield size={15} />
                </span>
                <span className="font-semibold text-sm">Guardian</span>
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Name
                </label>
                <input
                  type="text"
                  value={form.guardianName}
                  onChange={updateField("guardianName")}
                  placeholder="Guardian's name"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-widest uppercase text-slate-400">
                  Mobile
                </label>
                <input
                  type="tel"
                  value={form.guardianMobile}
                  onChange={updateField("guardianMobile")}
                  placeholder="Phone number"
                  className="mt-1 w-full bg-slate-900/80 border border-slate-800 rounded-lg px-2.5 py-1.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Academic Performance (Students) */}
      {isStudent && (
        <section className="rounded-3xl bg-[#0a1326]/90 border border-purple-500/35 p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-semibold text-purple-300">
            Academic Performance
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#060d1c] border border-amber-500/25 p-4">
              <p className="text-[11px] tracking-widest uppercase text-amber-300">
                DGPA
              </p>
              <p className="text-2xl font-bold mt-1">--</p>
            </div>
            <div className="rounded-2xl bg-[#060d1c] border border-amber-500/25 p-4">
              <p className="text-[11px] tracking-widest uppercase text-amber-300">
                CGPA
              </p>
              <p className="text-2xl font-bold mt-1">7.81</p>
            </div>
          </div>

          <h3 className="text-sm font-semibold text-slate-200 pt-1">
            Semester Overview
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#060d1c] border border-amber-500/25 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">
                  {form.semester ? form.semester.toUpperCase() : "CURRENT SEM"}
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  ONGOING
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>ATTENDANCE</span>
                <span
                  className={`font-bold ${
                    attendancePercentage < 75
                      ? "text-red-400"
                      : "text-emerald-400"
                  }`}
                >
                  {attendancePercentage}%
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-amber-500/25 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">
                  SEMESTER 4TH
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  PASS
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>SGPA: 7.81</span>
                <span>YGPA: 8.07</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#060d1c] border border-amber-500/25 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-300">
                  SEMESTER 3RD
                </span>
                <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  PASS
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>SGPA: 8.32</span>
                <span>9P / 0F</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {error && (
        <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl p-3">
          {error}
        </p>
      )}
      {savedMsg && (
        <p className="text-sm text-emerald-400 flex items-center gap-2">
          <CheckCircle2 size={16} />
          {savedMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-6 py-3 rounded-xl text-sm font-semibold transition shadow-lg shadow-blue-600/25"
      >
        <Save size={16} />
        {saving ? "Saving..." : "Save Profile Changes"}
      </button>
    </form>
  );
}
