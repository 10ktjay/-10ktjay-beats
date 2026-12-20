import { handleR2PresignRequest } from "@/lib/r2-presign";

/** @deprecated Prefer /api/r2/presign — kept for older admin clients. */
export async function POST(request: Request) {
  return handleR2PresignRequest(request);
}
