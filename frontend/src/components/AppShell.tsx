"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bot,
  Briefcase,
  FileCheck2,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import AiAssistantPanel from "@/components/AiAssistantPanel";
import { api, clearAuthSession, getToken, getUsername } from "@/lib/api";

const NAV_GROUPS = [
  {
    heading: "Workspace",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/candidates", label: "Candidates", icon: Users },
    ],
  },
  {
    heading: "Resume Studio",
    items: [
      { href: "/builder", label: "Resume Builder", icon: FilePlus2 },
      { href: "/ats", label: "ATS Analyzer & Coach", icon: BarChart3 },
      { href: "/assistant", label: "AI Ideas Assistant", icon: Bot },
    ],
  },
  {
    heading: "Output & Profiles",
    items: [
      { href: "/naukri", label: "Naukri Profile", icon: Briefcase },
      { href: "/preview", label: "Preview & Export", icon: FileCheck2 },
    ],
  },
];

export default function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState<string>("admin");
  const [aiMode, setAiMode] = useState<string>("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const isAssistantPage = pathname.startsWith("/assistant");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("ats_copilot_open");
    if (saved !== null) {
      setCopilotOpen(saved === "1");
    } else {
      setCopilotOpen(window.innerWidth >= 1280);
    }
  }, []);

  const toggleCopilot = () => {
    setCopilotOpen((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("ats_copilot_open", next ? "1" : "0");
      }
      return next;
    });
  };

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    setUsername(getUsername() || "admin");
    api
      .me()
      .then((res) => {
        setUsername(res.username);
        setAiMode(res.ai_mode);
        setReady(true);
      })
      .catch(() => {
        clearAuthSession();
        router.replace("/login");
      });
  }, [router]);

  const handleLogout = () => {
    clearAuthSession();
    router.push("/login");
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f6fb]">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
          <span className="h-2.5 w-2.5 rounded-full bg-indigo-600 animate-pulse" />
          Loading ATS Resume Studio...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#f4f6fb] text-slate-900">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-white border-r border-slate-200/80 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
        style={{ width: "16.5rem" }}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 leading-tight">
                ATS Resume Studio
              </div>
              <div className="text-[11px] font-medium text-slate-400">
                Personal Talent Suite
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3.5 py-5 space-y-6 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {group.heading}
              </div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
                        active
                          ? "bg-indigo-50 text-indigo-700 shadow-[inset_3px_0_0_#4f46e5]"
                          : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-colors ${
                          active
                            ? "text-indigo-600"
                            : "text-slate-400 group-hover:text-slate-700"
                        }`}
                      />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3 bg-slate-50/60">
          <div className="rounded-xl bg-white border border-slate-200/80 p-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>AI Engine</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  aiMode === "openai"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    aiMode === "openai" ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                />
                {aiMode === "openai" ? "LLM Active" : "Fallback"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
              {aiMode === "openai"
                ? "Connected via backend env. Candidate records remain isolated."
                : "Add OPENAI_API_KEY in backend/.env to enable LLM generation."}
            </p>
          </div>

          <div className="flex items-center justify-between px-1 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-7 w-7 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center text-[11px] uppercase shrink-0">
                {username.slice(0, 2)}
              </div>
              <span className="truncate font-semibold text-slate-700">{username}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600 font-medium transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-slate-500 truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {!isAssistantPage && (
              <button
                type="button"
                onClick={toggleCopilot}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  copilotOpen
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                {copilotOpen ? "Hide Copilot" : "AI Copilot"}
              </button>
            )}
            <Link
              href="/builder"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
              Quick Convert Resume
            </Link>
            <Link
              href="/candidates?new=1"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold shadow-sm hover:from-indigo-700 hover:to-blue-700 transition-all"
            >
              <Plus className="h-3.5 w-3.5" />
              New Candidate
            </Link>
          </div>
        </header>

        <div className="flex-1 flex min-w-0">
          <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto min-w-0">{children}</main>

          {/* Docked Right-Hand Antigravity-Style AI Copilot on Desktop */}
          {copilotOpen && !isAssistantPage && (
            <aside className="hidden lg:flex w-[380px] xl:w-[410px] shrink-0 bg-white border-l border-slate-200/90 flex-col h-[calc(100vh-4rem)] sticky top-16 no-print">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-900">AI Resume Copilot</div>
                    <div className="text-[10px] text-slate-500">
                      Build, edit &amp; fix directly in-place
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={toggleCopilot}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  aria-label="Collapse AI Copilot"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 p-4 overflow-hidden">
                <AiAssistantPanel compact />
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Mobile Slide-over Copilot */}
      {copilotOpen && !isAssistantPage && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs lg:hidden no-print">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-indigo-600" />
                <span className="text-sm font-bold text-slate-900">AI Resume Copilot</span>
              </div>
              <button
                type="button"
                onClick={toggleCopilot}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close AI Copilot"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 p-4 overflow-hidden">
              <AiAssistantPanel compact />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
