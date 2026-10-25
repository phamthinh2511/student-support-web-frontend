import { redirect } from "next/navigation"
import { Suspense } from "react"
import { db } from "@/mocks"

/** Liên kết cũ /tickets/:id (thông báo, bàn làm việc) -> màn danh sách + chi tiết. */
export default function TicketRedirect({ params }: PageProps<"/tickets/[id]">) {
  return (
    <Suspense>
      <Resolved params={params} />
    </Suspense>
  )
}

async function Resolved({ params }: Pick<PageProps<"/tickets/[id]">, "params">) {
  const { id } = await params
  // Khi có BE: GET /requests/:id để biết nguồn. Yêu cầu thường mở ở màn phân loại.
  const source = db.supportRequests.find((r) => r.requestId === Number(id))?.source
  redirect(source === "NORMAL" ? `/requests?id=${id}` : `/tickets?id=${id}`)
  return null
}
