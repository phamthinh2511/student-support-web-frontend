import { Suspense } from "react"
import { PagePlaceholder } from "@/components/workspace/page-placeholder"

export default function Page({ params }: PageProps<"/students/[id]">) {
  return (
    <Suspense fallback={<PagePlaceholder title="Sinh viên" />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<PageProps<"/students/[id]">, "params">) {
  const { id } = await params
  return <PagePlaceholder title={`Sinh viên #${id}`} />
}
