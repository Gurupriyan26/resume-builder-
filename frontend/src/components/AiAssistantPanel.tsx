"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bot, Check, Copy, Lightbulb, Send, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { AssistantMessage, CandidateDetail, CandidateSummary } from "@/lib/types";

const QUICK_PROMPTS = [
  "Give me 5 ideas to make this resume stand out and get shortlisted easily",
  "What exact changes do we need to push the ATS score above 95%?",
  "Suggest 3 strong professional headline and summary variations",
  "How should we frame career gaps or non-IT-to-IT transferable skills honestly?",
];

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
  const [applying, setApplying] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .listCandidates()
      .then((list) => {
        setCandidates(list);
        if (!candidateId && list.length > 0) {
          setCandidateId(list[0].id);
        }
      })
      .catch(() => {});
  }, [candidateId]);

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
            initialVersionId && c.resume_versions.some((v) => v.id === initialVersionId);
          setVersionId(hasRequested ? initialVersionId : c.resume_versions[0].id);
        } else {
          setVersionId("");
        }
      })
      .catch(() => {});
  }, [candidateId, initialVersionId]);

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
          quick_ideas: res.quick_ideas,
          recommended_changes: res.recommended_changes,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach AI Assistant");
    } finally {
      setSending(false);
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
      router.push(`/ats?candidateId=${candidateId}&versionId=${res.improved_version.id}`);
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
        className={`grid gap-2.5 pb-3 border-b border-slate-200/80 ${
          compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-3"
        }`}
      >
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Candidate Context
          </label>
          <select
            value={candidateId}
            onChange={(e) => setCandidateId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium"
          >
            <option value="">General Resume Advice (No Candidate)</option>
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            Resume Version
          </label>
          <select
            value={versionId}
            onChange={(e) => setVersionId(e.target.value)}
            disabled={!candidate || candidate.resume_versions.length === 0}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
          >
            {!candidate || candidate.resume_versions.length === 0 ? (
              <option value="">No generated resume yet</option>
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
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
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
      <div className="flex-1 overflow-y-auto py-4 space-y-4 min-h-[260px]">
        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/30 p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
              <Lightbulb className="h-4 w-4 text-indigo-600" />
              Built-in AI Resume &amp; Ideas Assistant
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Ask anything about resume writing, ATS optimization, headline ideas, project framing,
              or what to change — right here without switching to another tab.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendPrompt(q)}
                  className="text-left px-3 py-1.5 rounded-xl bg-white border border-indigo-200/80 text-xs font-medium text-indigo-700 hover:bg-indigo-50 transition-colors"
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
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-4 py-2.5 text-xs sm:text-sm shadow-xs">
                  {msg.content}
                </div>
              ) : (
                <div className="w-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                      <Bot className="h-4 w-4" /> AI Assistant
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(idx, msg)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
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
                      {versionId && (
                        <button
                          type="button"
                          onClick={() => handleApplyAdvice(msg)}
                          disabled={applying}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 text-white text-[11px] font-semibold hover:bg-indigo-700 disabled:opacity-60"
                        >
                          <Sparkles className="h-3 w-3" />
                          {applying ? "Applying..." : "Apply to Resume"}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </p>

                  {msg.quick_ideas && msg.quick_ideas.length > 0 && (
                    <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mb-1.5">
                        Ideas to Stand Out
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
                        {msg.quick_ideas.map((idea, i) => (
                          <li key={i}>{idea}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {msg.recommended_changes && msg.recommended_changes.length > 0 && (
                    <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                        Recommended Changes
                      </div>
                      <ul className="list-disc list-inside space-y-1 text-xs text-slate-700">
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

        {sending && (
          <div className="text-xs font-medium text-indigo-600 flex items-center gap-2 px-1">
            <span className="h-2 w-2 rounded-full bg-indigo-600 animate-ping" />
            Thinking of ideas...
          </div>
        )}
      </div>

      {error && (
        <div className="mb-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="pt-3 border-t border-slate-200/80 flex items-center gap-2"
      >
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => setMessages([])}
            title="Clear conversation"
            className="p-2.5 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask for resume ideas, headline rewrites, or what to change..."
          className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs sm:text-sm font-semibold hover:from-indigo-700 hover:to-blue-700 disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          Ask
        </button>
      </form>
    </div>
  );
}
