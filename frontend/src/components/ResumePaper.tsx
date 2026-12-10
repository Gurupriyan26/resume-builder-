"use client";

import React from "react";
import { PagePreference, ResumeContent, TemplateName } from "@/lib/types";

const TEMPLATE_STYLES: Record<
  TemplateName,
  { accent: string; fontClass: string; uppercase: boolean }
> = {
  classic_ats: {
    accent: "text-slate-800 border-slate-800",
    fontClass: "font-sans",
    uppercase: true,
  },
  modern_minimal: {
    accent: "text-[#0F4C81] border-[#0F4C81]",
    fontClass: "font-sans",
    uppercase: true,
  },
  executive_single: {
    accent: "text-gray-900 border-gray-900",
    fontClass: "font-serif",
    uppercase: false,
  },
};

export default function ResumePaper({
  content,
  templateName,
  pagePreference,
  editable = false,
  onChange,
}: {
  content: ResumeContent;
  templateName: TemplateName;
  pagePreference: PagePreference;
  editable?: boolean;
  onChange?: (updated: ResumeContent) => void;
}) {
  const cfg = TEMPLATE_STYLES[templateName] || TEMPLATE_STYLES.classic_ats;
  const compact = pagePreference === "one_page";

  const SectionHeading = ({ title }: { title: string }) => (
    <h2
      className={`font-bold border-b pb-0.5 mt-4 mb-1.5 ${
        compact ? "text-xs" : "text-sm"
      } ${cfg.accent} ${cfg.uppercase ? "uppercase tracking-wide" : ""}`}
    >
      {title}
    </h2>
  );

  const update = (patch: Partial<ResumeContent>) => {
    if (onChange) onChange({ ...content, ...patch });
  };

  return (
    <div
      className={`bg-white border border-slate-300 shadow-sm mx-auto max-w-[820px] ${
        compact ? "p-7 text-[12.5px] leading-snug" : "p-10 text-[13.5px] leading-relaxed"
      } ${cfg.fontClass} text-slate-900`}
    >
      {/* Single-column Header */}
      <div className="mb-3">
        {editable ? (
          <input
            type="text"
            value={content.full_name}
            onChange={(e) => update({ full_name: e.target.value })}
            className={`w-full font-bold bg-slate-50 border border-slate-200 rounded px-2 py-1 ${
              compact ? "text-xl" : "text-2xl"
            }`}
          />
        ) : (
          <h1 className={`font-bold ${compact ? "text-xl" : "text-2xl"} ${cfg.accent.split(" ")[0]}`}>
            {content.full_name || "Candidate Name"}
          </h1>
        )}

        {editable ? (
          <input
            type="text"
            value={content.professional_headline}
            onChange={(e) => update({ professional_headline: e.target.value })}
            className="mt-1 w-full font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs"
            placeholder="Professional Headline"
          />
        ) : (
          content.professional_headline && (
            <div className="font-semibold text-slate-700 mt-0.5">
              {content.professional_headline}
            </div>
          )
        )}

        <div className="text-xs text-slate-600 mt-1">
          {[content.email, content.phone, content.location].filter(Boolean).join("  |  ")}
        </div>
      </div>

      {/* Summary */}
      {(content.professional_summary || editable) && (
        <section>
          <SectionHeading title="Professional Summary" />
          {editable ? (
            <textarea
              rows={3}
              value={content.professional_summary}
              onChange={(e) => update({ professional_summary: e.target.value })}
              className="w-full rounded border border-slate-200 bg-slate-50 p-2 text-xs"
            />
          ) : (
            <p className="text-slate-800">{content.professional_summary}</p>
          )}
        </section>
      )}

      {/* Technical Skills */}
      {(Object.keys(content.technical_skills || {}).length > 0 ||
        (content.soft_skills && content.soft_skills.length > 0)) && (
        <section>
          <SectionHeading title="Technical Skills" />
          <div className="space-y-1">
            {Object.entries(content.technical_skills || {}).map(([group, skills]) =>
              skills && skills.length > 0 ? (
                <div key={group}>
                  <span className="font-semibold">{group}: </span>
                  <span>{skills.join(", ")}</span>
                </div>
              ) : null
            )}
            {content.soft_skills && content.soft_skills.length > 0 && (
              <div>
                <span className="font-semibold">Soft Skills: </span>
                <span>{content.soft_skills.join(", ")}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Professional Experience */}
      {content.professional_experience && content.professional_experience.length > 0 && (
        <section>
          <SectionHeading title="Professional Experience" />
          <div className="space-y-3">
            {content.professional_experience.map((exp, idx) => (
              <div key={idx}>
                <div className="font-semibold text-slate-900">
                  {[exp.role, exp.company, exp.dates, exp.location].filter(Boolean).join(" | ")}
                </div>
                {editable ? (
                  <textarea
                    rows={Math.max(2, exp.bullets.length)}
                    value={exp.bullets.join("\n")}
                    onChange={(e) => {
                      const next = [...content.professional_experience];
                      next[idx] = {
                        ...exp,
                        bullets: e.target.value.split("\n").filter((b) => b.trim().length > 0),
                      };
                      update({ professional_experience: next });
                    }}
                    className="mt-1 w-full rounded border border-slate-200 bg-slate-50 p-2 text-xs"
                  />
                ) : (
                  <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-800">
                    {exp.bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Career Timeline Note */}
      {(content.career_gap_note || editable) && content.career_gap_note && (
        <section>
          <SectionHeading title="Career Timeline Note" />
          {editable ? (
            <textarea
              rows={2}
              value={content.career_gap_note}
              onChange={(e) => update({ career_gap_note: e.target.value })}
              className="w-full rounded border border-slate-200 bg-slate-50 p-2 text-xs"
            />
          ) : (
            <p className="text-slate-800">{content.career_gap_note}</p>
          )}
        </section>
      )}

      {/* Projects */}
      {content.project_experience && content.project_experience.length > 0 && (
        <section>
          <SectionHeading title="Projects" />
          <div className="space-y-2.5">
            {content.project_experience.map((proj, idx) => (
              <div key={idx}>
                <div className="font-semibold text-slate-900">
                  {[
                    proj.name,
                    proj.role_or_context,
                    proj.technologies?.join(", "),
                  ]
                    .filter(Boolean)
                    .join(" | ")}
                </div>
                {editable ? (
                  <textarea
                    rows={Math.max(2, proj.bullets.length)}
                    value={proj.bullets.join("\n")}
                    onChange={(e) => {
                      const next = [...content.project_experience];
                      next[idx] = {
                        ...proj,
                        bullets: e.target.value.split("\n").filter((b) => b.trim().length > 0),
                      };
                      update({ project_experience: next });
                    }}
                    className="mt-1 w-full rounded border border-slate-200 bg-slate-50 p-2 text-xs"
                  />
                ) : (
                  <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-800">
                    {proj.bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Internships */}
      {content.internships && content.internships.length > 0 && (
        <section>
          <SectionHeading title="Internships" />
          <ul className="list-disc list-inside space-y-0.5">
            {content.internships.map((intern, i) => (
              <li key={i}>{intern}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Education */}
      {content.education && content.education.length > 0 && (
        <section>
          <SectionHeading title="Education" />
          <div className="space-y-1">
            {content.education.map((edu, i) => (
              <div key={i}>
                {[edu.degree, edu.institution, edu.graduation_year].filter(Boolean).join(" | ")}
                {edu.details && <div className="text-slate-600 text-xs">{edu.details}</div>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Certifications */}
      {content.certifications && content.certifications.length > 0 && (
        <section>
          <SectionHeading title="Certifications" />
          <ul className="list-disc list-inside space-y-0.5">
            {content.certifications.map((cert, i) => (
              <li key={i}>{cert}</li>
            ))}
          </ul>
        </section>
      )}

      {/* Achievements */}
      {content.achievements && content.achievements.length > 0 && (
        <section>
          <SectionHeading title="Achievements" />
          <ul className="list-disc list-inside space-y-0.5">
            {content.achievements.map((ach, i) => (
              <li key={i}>{ach}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
