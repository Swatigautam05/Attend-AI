import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  GraduationCap,
  Presentation,
  ScanFace,
  ShieldCheck,
} from "lucide-react";
import api from "../services/api";

export default function Login() {
  const location = useLocation();
  const navigate = useNavigate();

  const [role, setRole] = useState(location.state?.role || "student");
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(location.state?.successMessage || "");

  useEffect(() => {
    const token = localStorage.getItem("attendai_token");
    try {
      const storedUser = JSON.parse(
        localStorage.getItem("attendai_user") || "null"
      );
      if (token && storedUser?.role) {
        navigate(storedUser.role === "student" ? "/student" : "/teacher", {
          replace: true,
        });
      }
    } catch {
      localStorage.removeItem("attendai_user");
    }
  }, [navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", {
        email: email.trim(),
        password,
        role,
      });

      const { token, user } = response.data;

      // Save authentication details
      localStorage.setItem("attendai_token", token);
      localStorage.setItem("attendai_user", JSON.stringify(user));

      navigate(user.role === "student" ? "/student" : "/teacher", {
        replace: true,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to connect to the server. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md">

        <div className="text-center mb-10">
          <div className="flex justify-center items-center gap-3 mb-4">
            <ScanFace size={42} className="text-blue-400" />
            <h1 className="text-4xl font-bold tracking-tight">
              Attend<span className="text-blue-400">AI</span>
            </h1>
          </div>

          <p className="text-slate-400 text-xs tracking-widest">
            SMART ATTENDANCE MANAGEMENT
          </p>

          <h2 className="text-3xl font-semibold mt-10">
            Welcome Back!
          </h2>

          <p className="text-slate-400 mt-2">
            Select your account type to continue
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">

          <button
            type="button"
            onClick={() => {
              setRole("student");
              setError("");
            }}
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
              View attendance
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setRole("teacher");
              setError("");
            }}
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
              Manage attendance
            </p>
          </button>

        </div>

        <form
          onSubmit={handleLogin}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div>
            <label className="block text-sm mb-2">
              Email Address
            </label>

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
            <label className="block text-sm mb-2">
              Password
            </label>

            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full p-3 rounded-lg bg-slate-800 border border-slate-700 outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm">
              {error}
            </p>
          )}

          {success && (
            <p className="text-green-400 text-sm">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 p-3 rounded-lg font-semibold transition"
          >
            {loading
              ? "Logging in..."
              : `Login as ${role === "student" ? "Student" : "Teacher"}`}
          </button>

          <div className="pt-2 border-t border-slate-800 text-center text-sm text-slate-400">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              state={{ role }}
              className="text-blue-400 hover:text-blue-300 font-semibold transition"
            >
              Create Account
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
