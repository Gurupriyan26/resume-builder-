"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Paperclip,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/lib/api";
import { AssistantMessage, CandidateDetail, CandidateSummary } from "@/lib/types";

const QUICK_PROMPTS = [
  "Optimize the active resume toward 95%+ ATS compatibility",
  "Give me 5 ideas to make this candidate get shortlisted easily",
  "Create a new ATS resume tailored for this candidate's target role",
  "Diagnose what is missing or lowering the ATS score right now",
];

const ACTION_LABELS: Record<string, string> = {
  create_candidate_and_resume: "Created Candidate & ATS Resume",
  update_candidate: "Updated Candidate Profile",
  generate_resume: "Generated ATS Resume",
  improve_or_edit_resume: "Optimized Resume & Updated Score",
  upload_and_generate: "Converted Uploaded Resume to ATS",
};

export default function AiAssistantPanel({
  initialCandidateId = "",
  initialVersionId = "",
  compact = false,
}: {
  initialCandidateId?: string;
  initialVersionId?: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<CandidateSummary[]>([]);
  const [candidateId, setCandidateId] = useState(initialCandidateId);
  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [versionId, setVersionId] = useState(initialVersionId);
  const [targetRole, setTargetRole] = useState("");

  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [error, setError] = useState("");

  // Sync with URL query params if present when opened in docked sidebar
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const urlCand = sp.get("candidateId");
    const urlVer = sp.get("versionId");
    if (urlCand && !initialCandidateId) setCandidateId(urlCand);
    if (urlVer && !initialVersionId) setVersionId(urlVer);
  }, [initialCandidateId, initialVersionId]);

  const refreshCandidates = () =>
    api
      .listCandidates()
      .then((list) => {
        setCandidates(list);
        if (!candidateId && list.length > 0) {
          setCandidateId(list[0].id);
        }
      })
      .catch(() => {});

  useEffect(() => {
    refreshCandidates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!candidateId) {
      setCandidate(null);
      setVersionId("");
      return;
    }
    api
      .getCandidate(candidateId)
      .then((c) => {
        setCandidate(c);
        setTargetRole(c.target_job_role || "");
        if (c.resume_versions.length > 0) {
          const hasRequested =
            versionId && c.resume_versions.some((v) => v.id === versionId);
          if (!hasRequested) {
            setVersionId(c.resume_versions[0].id);
          }
        } else {
          setVersionId("");
        }
      })
      .catch(() => {});
  }, [candidateId, versionId]);

  const sendPrompt = async (promptText: string) => {
    const text = promptText.trim();
    if (!text || sending) return;
    setError("");
    const userMsg: AssistantMessage = { role: "user", content: text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await api.assistantChat({
        candidate_id: candidateId || undefined,
        resume_version_id: versionId || undefined,
        target_job_role: targetRole || undefined,
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          action_executed: res.action_executed,
          ats_score: res.ats_score,
          navigate_to: res.navigate_to,
          quick_ideas: res.quick_ideas,
          recommended_changes: res.recommended_changes,
        },
      ]);

      if (res.candidate_id) setCandidateId(res.candidate_id);
      if (res.resume_version_id) setVersionId(res.resume_version_id);
      if (res.action_executed && res.action_executed !== "reply_only") {
        await refreshCandidates();
        if (res.navigate_to) {
          router.push(res.navigate_to);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach AI Copilot");
    } finally {
      setSending(false);
    }
  };

  const handleAttachResume = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;
    setError("");
    setUploading(true);
    setMessages((prev) => [
      ...prev,
      { role: "user", content: `Uploaded resume file: ${file.name} — convert to ATS format.` },
    ]);

    try {
      const res = await api.uploadAndGenerate({
        file,
        target_job_role: targetRole,
      });
      const score = res.resume_version.ats_reports?.[0]?.overall_score ?? null;
      const dest = `/preview?candidateId=${res.candidate_id}&versionId=${res.resume_version.id}`;
      setCandidateId(res.candidate_id);
      setVersionId(res.resume_version.id);
      await refreshCandidates();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Converted ${file.name} into an ATS-formatted resume (${res.resume_version.title}) and opened the preview.`,
          action_executed: "upload_and_generate",
          ats_score: score,
          navigate_to: dest,
          quick_ideas: res.missing_info_questions.length
            ? [
                `Optional: ${res.missing_info_questions.length} detail(s) were missing in the upload and left blank. Ask me if you want to fill them in.`,
              ]
            : ["All core sections were extracted cleanly."],
          recommended_changes: [],
        },
      ]);
      router.push(dest);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to convert uploaded resume");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleApplyAdvice = async (msg: AssistantMessage) => {
    if (!versionId || !candidateId) return;
    setApplying(true);
    setError("");
    try {
      const instruction = [
        msg.content,
        ...(msg.quick_ideas || []),
        ...(msg.recommended_changes || []),
      ]
        .join(" ")
        .slice(0, 1200);
      const res = await api.improveResume(versionId, {
        custom_instruction: instruction,
      });
      setVersionId(res.improved_version.id);
      router.push(`/preview?candidateId=${candidateId}&versionId=${res.improved_version.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply ideas to resume");
    } finally {
      setApplying(false);
    }
  };

  const handleCopy = async (idx: number, msg: AssistantMessage) => {
    const text = [
      msg.content,
      msg.quick_ideas?.length ? `\nIdeas:\n- ${msg.quick_ideas.join("\n- ")}` : "",
      msg.recommended_changes?.length
        ? `\nRecommended Changes:\n- ${msg.recommended_changes.join("\n- ")}`
        : "",
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1600);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Context Bar */}
      <div
        className={`grid gap-2 pb-3 border-b border-slate-200/80 ${
          compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-3"
        }`}
      >
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Candidate Context
          </label>
          <select
            value={candidateId}
            onChange={(e) => setCandidateId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium"
          >
            <option value="">New / General Workspace</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Active Resume Version
          </label>
          <select
            value={versionId}
            onChange={(e) => setVersionId(e.target.value)}
            disabled={!candidate || candidate.resume_versions.length === 0}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
          >
            {!candidate || candidate.resume_versions.length === 0 ? (
              <option value="">No resume version yet</option>
            ) : (
              candidate.resume_versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title} (v{v.version_number})
                </option>
              ))
            )}
          </select>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Target Role Focus
          </label>
          <input
            type="text"
            value={targetRole}
            onChange={(e) => setTargetRole(e.target.value)}
            placeholder="e.g., Python Backend Developer"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto py-3.5 space-y-3.5 min-h-[240px]">
        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
              <Lightbulb className="h-4 w-4 text-indigo-600" />
              Antigravity-Style AI Resume Copilot
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Attach a PDF/DOCX resume using the paperclip below, paste candidate notes or a job
              description, ask doubts, or tell me what to change — I can build, edit, and optimize
              the resume directly without copy-pasting.
            </p>
            <div className="flex flex-col gap-1.5 pt-1">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendPrompt(q)}
                  className="text-left px-3 py-2 rounded-xl bg-white border border-indigo-200/80 text-xs font-medium text-indigo-700 hover:bg-indigo-50 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            >
              {msg.role === "user" ? (
                <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-3.5 py-2.5 text-xs shadow-xs">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                      <Bot className="h-4 w-4" /> AI Copilot
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(idx, msg)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                      {versionId && msg.action_executed === "reply_only" && (
                        <button
                          type="button"
                          onClick={() => handleApplyAdvice(msg)}
                          disabled={applying}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-60"
                        >
                          <Sparkles className="h-3 w-3" />
                          {applying ? "Applying..." : "Apply"}
                        </button>
                      )}
                    </div>
                  </div>

                  {msg.action_executed && msg.action_executed !== "reply_only" && (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {ACTION_LABELS[msg.action_executed] || msg.action_executed}
                        {msg.ats_score !== null && msg.ats_score !== undefined
                          ? ` (${msg.ats_score}/100)`
                          : ""}
                      </span>
                      {msg.navigate_to && (
                        <Link
                          href={msg.navigate_to}
                          className="text-[11px] font-bold text-emerald-700 underline"
                        >
                          View Updated →
                        </Link>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </p>

                  {msg.quick_ideas && msg.quick_ideas.length > 0 && (
                    <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 mb-1">
                        Ideas
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-700">
                        {msg.quick_ideas.map((idea, i) => (
                          <li key={i}>{idea}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.recommended_changes && msg.recommended_changes.length > 0 && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                        Next Changes
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-[11px] text-slate-700">
                        {msg.recommended_changes.map((chg, i) => (
                          <li key={i}>{chg}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {(sending || uploading) && (
          <div className="text-xs font-semibold text-indigo-600 flex items-center gap-2 px-1">
            <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping" />
            {uploading ? "Extracting & creating ATS resume..." : "Executing & thinking..."}
          </div>
        )}
      </div>

      {error && (
        <div className="mb-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Input Bar with Direct Resume Upload */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="pt-3 border-t border-slate-200/80 flex items-center gap-1.5"
      >
        <label
          title="Attach PDF or DOCX resume to convert directly to ATS format"
          className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer shrink-0"
        >
          <Paperclip className="h-4 w-4" />
          <input
            type="file"
            accept=".pdf,.docx"
            onChange={handleAttachResume}
            disabled={uploading}
            className="hidden"
          />
        </label>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            title="Clear conversation"
            className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask doubts, paste details/JD, or tell me what to change..."
          className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={sending || uploading || !input.trim()}
          className="inline-flex items-center gap-1 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-semibold hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60 shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </div>
  );
}
