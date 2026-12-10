"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, CheckCircle2, FileUp, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { api, setAuthSession } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setAuthSession(res.access_token, res.username);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden bg-white border border-slate-200/80 shadow-xl shadow-slate-200/60">
        {/* Left Feature Panel */}
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-blue-950 text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-blue-300" />
              </div>
              <span className="text-sm font-bold tracking-tight">ATS Resume Studio</span>
            </div>

            <h2 className="mt-8 text-2xl sm:text-3xl font-bold leading-snug">
              Build high-scoring ATS resumes for every candidate.
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed">
              Your private workspace to convert resumes, match job descriptions truthfully, and
              push Estimated ATS scores past 95%.
            </p>

            <div className="mt-8 space-y-4">
              <div className="flex items-start gap-3">
                <FileUp className="h-4 w-4 text-blue-300 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">
                  Instant PDF &amp; DOCX extraction into clean single-column ATS templates
                </span>
              </div>
              <div className="flex items-start gap-3">
                <BarChart3 className="h-4 w-4 text-emerald-300 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">
                  Transparent 100-point rubric + AI Shortlisting Coach for 95%+ readiness
                </span>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-4 w-4 text-indigo-300 shrink-0 mt-0.5" />
                <span className="text-xs text-slate-200">
                  One-click Naukri profile copy fields &amp; consistent PDF/DOCX exports
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10 text-[11px] text-slate-400 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>API keys remain strictly server-side in backend/.env</span>
          </div>
        </div>

        {/* Right Sign-in Form */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <h1 className="text-xl font-bold text-slate-900">Welcome back</h1>
          <p className="text-xs text-slate-500 mt-1">
            Sign in to access your personal candidate workspace.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Username
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                placeholder="admin"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                placeholder="Enter your password"
              />
            </div>

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 transition-all"
            >
              <Lock className="h-4 w-4" />
              {loading ? "Signing in..." : "Sign In to Studio"}
            </button>
          </form>

          <div className="mt-6 rounded-xl bg-slate-50 border border-slate-200/70 p-3 text-[11px] text-slate-500">
            Default local login: <code>admin</code> / <code>changeme123</code> (editable in{" "}
            <code>backend/.env</code>).
          </div>
        </div>
      </div>
    </div>
  );
}
