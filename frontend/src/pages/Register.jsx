import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  GraduationCap,
  Presentation,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import api from "../services/api";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const location = useLocation();
  const navigate = useNavigate();

  const [role, setRole] = useState(location.state?.role || "student");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [studentId, setStudentId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [department, setDepartment] = useState("");
  const [semester, setSemester] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRoleSwitch = (nextRole) => {
    setRole(nextRole);
    setError("");
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setLoading(true);
    try {
      const payload =
        role === "student"
          ? {
              name: name.trim(),
              email: trimmedEmail,
              password,
              role: "student",
              studentId: studentId.trim(),
              department: department.trim(),
              semester: semester.trim(),
            }
          : {
              name: name.trim(),
              email: trimmedEmail,
              password,
              role: "teacher",
              employeeId: employeeId.trim(),
              department: department.trim(),
              inviteCode: inviteCode.trim(),
            };

      const { data } = await api.post("/auth/register", payload);

      navigate("/", {
        replace: true,
        state: {
          role,
          email: trimmedEmail,
          successMessage:
            data.message ||
            "Registration successful! Please login to continue.",
        },
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to complete registration. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center items-center gap-3 mb-4">
            <ScanFace size={42} className="text-blue-400" />
            <h1 className="text-4xl font-bold tracking-tight">
              Attend<span className="text-blue-400">AI</span>
            </h1>
          </div>

          <p className="text-slate-400 text-xs tracking-widest">
            SMART ATTENDANCE MANAGEMENT
          </p>

          <h2 className="text-3xl font-semibold mt-8">
            Create Account
          </h2>

          <p className="text-slate-400 mt-2">
            Select your account type to register
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <button
            type="button"
            onClick={() => handleRoleSwitch("student")}
            className={`p-5 rounded-2xl border transition-all ${
              role === "student"
                ? "border-blue-500 bg-blue-500/10"
                : "border-slate-700 bg-slate-900 hover:border-slate-500"
            }`}
          >
            <GraduationCap
              size={32}
              className="mx-auto mb-3 text-blue-400"
            />
            <span className="font-semibold">Student</span>
            <p className="text-xs text-slate-400 mt-1">
              Track attendance
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleRoleSwitch("teacher")}
            className={`p-5 rounded-2xl border transition-all ${
              role === "teacher"
                ? "border-blue-500 bg-blue-500/10"
                : "border-slate-700 bg-slate-900 hover:border-slate-500"
            }`}
          >
            <Presentation
              size={32}
              className="mx-auto mb-3 text-blue-400"
            />
            <span className="font-semibold">Teacher</span>
            <p className="text-xs text-slate-400 mt-1">
              Manage classes
            </p>
          </button>
        </div>

        <form
          onSubmit={handleRegister}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4"
        >
          <div>
            <label className="block text-sm mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password (min 6 characters)"
              className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
            />
          </div>

          {role === "student" ? (
            <>
              <div>
                <label className="block text-sm mb-1.5">Student ID</label>
                <input
                  type="text"
                  required
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. CS2026-042"
                  className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm mb-1.5">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. CSE"
                    className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm mb-1.5">Semester</label>
                  <input
                    type="text"
                    required
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    placeholder="e.g. 6"
                    className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm mb-1.5">Employee ID</label>
                  <input
                    type="text"
                    required
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="e.g. FAC-104"
                    className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm mb-1.5">Department</label>
                  <input
                    type="text"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g. CSE"
                    className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm mb-1.5">
                  Authorized Invitation Code
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Enter invitation code (or leave blank for approval)"
                  className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
                />
                <p className="text-xs text-slate-400 mt-1.5">
                  Teacher accounts require an authorized invitation code for
                  immediate access or administrator approval before login.
                </p>
              </div>
            </>
          )}

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 p-3 rounded-lg font-semibold transition"
          >
            {loading
              ? "Creating Account..."
              : `Register as ${role === "student" ? "Student" : "Teacher"}`}
          </button>

          <div className="pt-2 border-t border-slate-800 text-center text-sm text-slate-400">
            Already have an account?{" "}
            <Link
              to="/"
              state={{ role }}
              className="text-blue-400 hover:text-blue-300 font-semibold transition"
            >
              Login
            </Link>
          </div>
        </form>

        <div className="flex justify-center items-center gap-2 mt-6 text-slate-500 text-xs">
          <ShieldCheck size={15} />
          Secure Attendance Management
        </div>

        <p className="text-center text-slate-600 text-xs mt-6">
          AttendAI © 2026
        </p>
      </div>
    </div>
  );
}
