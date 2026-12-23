import { NextResponse } from "next/server";
import results from "../../../../docs/benchmark-results.json";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(results);
}
