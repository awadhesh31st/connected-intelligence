import {
  getPublicChatIp,
  publicChatQuota,
  QuotaUnavailableError,
  quotaHeaders,
} from "@/lib/public-chat-quota";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const quota = await publicChatQuota(getPublicChatIp(request), false);
    return Response.json(quota, { headers: quotaHeaders(quota) });
  } catch (error) {
    if (!(error instanceof QuotaUnavailableError))
      console.error("[chat/quota] Unexpected failure");
    return Response.json(
      { error: "Demo availability cannot be checked right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
