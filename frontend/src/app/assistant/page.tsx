"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import AppShell from "@/components/AppShell";
import AiAssistantPanel from "@/components/AiAssistantPanel";

function AssistantContent() {
  const searchParams = useSearchParams();
  return (
    <AppShell
      title="AI Resume Ideas Assistant"
      subtitle="Built-in conversational assistant for resume ideas, bullet rewrites, and shortlisting strategy"
    >
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm h-[calc(100vh-11rem)] min-h-[540px] flex flex-col">
        <AiAssistantPanel
          initialCandidateId={searchParams.get("candidateId") || ""}
          initialVersionId={searchParams.get("versionId") || ""}
        />
      </div>
    </AppShell>
  );
}

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading AI Assistant...</div>}>
      <AssistantContent />
    </Suspense>
  );
}
