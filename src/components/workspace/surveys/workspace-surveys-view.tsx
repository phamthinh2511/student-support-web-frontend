"use client"

import { ClipboardCheck, ClipboardList } from "lucide-react"
import { PageHeader, useSearchParamState } from "@/components/common/ui"
import { SurveyCatalogView } from "@/components/surveys/survey-catalog-view"
import { SurveyResultsView } from "@/components/surveys/survey-results-view"
import { cn } from "@/lib/utils"
import { useCounselorReady } from "../workspace-providers"

type SurveyTab = "catalog" | "results"

export function WorkspaceSurveysView() {
  const ready = useCounselorReady()
  const { params, set } = useSearchParamState()
  const rawTab = params.get("tab")
  const tab: SurveyTab = rawTab === "results" ? "results" : "catalog"

  return (
    <>
      <PageHeader
        title="Khảo sát tâm lý"
        actions={
          <div
            role="tablist"
            aria-label="Chế độ xem khảo sát"
            className="inline-flex rounded-lg border border-line bg-surface-low p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "catalog"}
              onClick={() => set({ tab: "catalog" })}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors",
                tab === "catalog"
                  ? "bg-card text-primary shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ClipboardCheck aria-hidden className="size-4" />
              Bộ khảo sát & Phê duyệt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "results"}
              onClick={() => set({ tab: "results" })}
              className={cn(
                "inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors",
                tab === "results"
                  ? "bg-card text-primary shadow-card"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ClipboardList aria-hidden className="size-4" />
              Kết quả sinh viên
            </button>
          </div>
        }
      />

      {tab === "catalog" ? (
        <SurveyCatalogView role="COUNSELOR" ready={ready} />
      ) : (
        <SurveyResultsView ready={ready} />
      )}
    </>
  )
}
