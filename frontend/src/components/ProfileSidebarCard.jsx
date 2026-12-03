import { useEffect, useState } from "react";
import { CheckCircle2, Phone, Save, User as UserIcon } from "lucide-react";
import api from "../services/api";

export default function ProfileSidebarCard({ user, onUserUpdated }) {
  const isStudent = user?.role === "student";

  const [name, setName] = useState(user?.name || "");
  const [parentName, setParentName] = useState(user?.parentName || "");
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || "");
  const [department, setDepartment] = useState(user?.department || "");
  const [identifier, setIdentifier] = useState(
    isStudent ? user?.rollNumber || "" : user?.employeeId || ""
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setName(user?.name || "");
    setParentName(user?.parentName || "");
    setPhoneNumber(user?.phoneNumber || "");
    setDepartment(user?.department || "");
    setIdentifier(isStudent ? user?.rollNumber || "" : user?.employeeId || "");
  }, [user, isStudent]);

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSavedMsg("");
    setSaving(true);
    try {
      const payload = {
        name,
        phoneNumber,
        department,
      };
      if (isStudent) {
        payload.parentName = parentName;
        payload.rollNumber = identifier;
      } else {
        payload.employeeId = identifier;
      }

      const { data } = await api.patch("/auth/profile", payload);
      if (data?.user) {
        localStorage.setItem("attendai_user", JSON.stringify(data.user));
        onUserUpdated?.(data.user);
      }
      setSavedMsg("Profile saved");
      setTimeout(() => setSavedMsg(""), 2500);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3.5"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <UserIcon size={17} className="text-blue-400" />
          Profile Details
        </h2>
        <span className="text-[11px] uppercase tracking-wider text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
          {user?.role}
        </span>
      </div>

      <div>
        <label className="block text-xs text-slate-400 mb-1">Full Name</label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
        />
      </div>

      {isStudent && (
        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Parent&apos;s Name
          </label>
          <input
            type="text"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            placeholder="Parent / Guardian name"
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
          />
        </div>
      )}

      <div>
        <label className="block text-xs text-slate-400 mb-1 flex items-center gap-1">
          <Phone size={11} />
          Phone Number
        </label>
        <input
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          placeholder="e.g. +91 98765 43210"
          className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs text-slate-400 mb-1">
            {isStudent ? "Roll No" : "Employee ID"}
          </label>
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder={isStudent ? "CS-042" : "EMP-101"}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">
            Department
          </label>
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="CSE"
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-sm outline-none focus:border-blue-500"
          />
        </div>
      </div>

      <div className="text-xs text-slate-400 truncate">
        Email: <span className="text-slate-300">{user?.email}</span>
      </div>

      {error && (
        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-2.5 py-1.5">
          {error}
        </p>
      )}
      {savedMsg && (
        <p className="text-xs text-emerald-400 flex items-center gap-1">
          <CheckCircle2 size={13} />
          {savedMsg}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 py-2 rounded-xl text-sm font-medium transition"
      >
        <Save size={15} />
        {saving ? "Saving..." : "Save Profile"}
      </button>
    </form>
  );
}
