import {
  isEligibleView,
  readShowcaseViews,
  recordShowcaseView,
  ViewCounterUnavailableError,
} from "@/lib/showcase-views";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const views = await readShowcaseViews();
    return Response.json(
      { views },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=30",
        },
      },
    );
  } catch (error) {
    if (!(error instanceof ViewCounterUnavailableError))
      console.error("[showcase/views] Unexpected read failure");
    return Response.json(
      { error: "View count unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(request: Request) {
  if (!isEligibleView(request))
    return Response.json(
      { error: "View not eligible." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  try {
    const views = await recordShowcaseView(request);
    return Response.json(
      { views },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (!(error instanceof ViewCounterUnavailableError))
      console.error("[showcase/views] Unexpected write failure");
    return Response.json(
      { error: "View count unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
