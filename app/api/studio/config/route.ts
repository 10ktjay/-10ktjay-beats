import { connection } from "next/server";
import { publicStudioConfig } from "@/lib/studio/config";
import { loadPublicAgreement, loadStudioConfig, ok } from "@/lib/studio/server-config";

export async function GET(request: Request) {
  await connection();
  const withAgreement = new URL(request.url).searchParams.get("agreement") === "1";
  const [config, agreement] = await Promise.all([loadStudioConfig(), withAgreement ? loadPublicAgreement() : null]);
  return ok({ config: publicStudioConfig(config, Date.now()), ...(agreement ? { agreement } : {}) });
}
