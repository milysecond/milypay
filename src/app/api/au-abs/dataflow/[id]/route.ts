import { NextResponse } from "next/server";
import { getDataflow, absErrorResponse, absCacheHeaders } from "@/lib/abs";
import { withX402 } from "@/lib/x402";

export const dynamic = "force-dynamic";

/** GET /au-abs/dataflow/{id} — ABS dataflow structure/metadata */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return withX402(
    req,
    { price: "0.002", description: `ABS dataflow metadata: ${id}` },
    async () => {
      try {
        const result = await getDataflow(id);
        return NextResponse.json(result, {
          headers: absCacheHeaders(result, 3600),
        });
      } catch (e) {
        return absErrorResponse(e);
      }
    },
  );
}
