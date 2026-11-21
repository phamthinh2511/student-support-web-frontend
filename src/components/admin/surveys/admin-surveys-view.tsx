"use client"

import { PageHeader } from "@/components/common/ui"
import { SurveyCatalogView } from "@/components/surveys/survey-catalog-view"
import { useAdminReady } from "../admin-providers"

export function AdminSurveysView() {
  const ready = useAdminReady()

  return (
    <>
      <PageHeader title="Quản lý bộ khảo sát" />
      <SurveyCatalogView role="ADMIN" ready={ready} />
    </>
  )
}
