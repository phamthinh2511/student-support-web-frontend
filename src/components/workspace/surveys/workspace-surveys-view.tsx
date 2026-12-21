"use client"

import { Tabs } from "@base-ui/react/tabs"
import { ClipboardCheck, ClipboardList } from "lucide-react"
import { PageHeader, useSearchParamState } from "@/components/common/ui"
import { SurveyCatalogView } from "@/components/surveys/survey-catalog-view"
import { SurveyResultsView } from "@/components/surveys/survey-results-view"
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
          <Tabs.Root
            value={tab}
            onValueChange={(next) => {
              if (next === "catalog" || next === "results") set({ tab: next })
            }}
          >
            <Tabs.List
              aria-label="Chế độ xem khảo sát"
              className="relative isolate inline-flex rounded-lg border border-white/35 bg-surface-low/92 p-1 shadow-card backdrop-blur-md"
            >
              <Tabs.Indicator
                renderBeforeHydration
                className="ui-tabs-indicator pointer-events-none z-0 rounded-md bg-card shadow-card"
              />
              <Tabs.Tab
                value="catalog"
                className="relative z-10 inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
              >
                <ClipboardCheck aria-hidden className="size-4" />
                Bộ khảo sát & Phê duyệt
              </Tabs.Tab>
              <Tabs.Tab
                value="results"
                className="relative z-10 inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold text-muted-foreground transition-colors duration-150 ease-[var(--ease-out)] hover:text-foreground data-[active]:text-primary"
              >
                <ClipboardList aria-hidden className="size-4" />
                Kết quả sinh viên
              </Tabs.Tab>
            </Tabs.List>
          </Tabs.Root>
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
