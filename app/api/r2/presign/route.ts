import { handleR2PresignRequest } from "@/lib/r2-presign";

export async function POST(request: Request) {
  return handleR2PresignRequest(request);
}
