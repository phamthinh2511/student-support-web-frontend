import { Suspense } from "react"
import { PagePlaceholder } from "@/components/workspace/page-placeholder"

export default function Page({ params }: PageProps<"/tickets/[id]">) {
  return (
    <Suspense fallback={<PagePlaceholder title="Sự kiện" />}>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<PageProps<"/tickets/[id]">, "params">) {
  const { id } = await params
  return <PagePlaceholder title={`Sự kiện #${id}`} />
}
