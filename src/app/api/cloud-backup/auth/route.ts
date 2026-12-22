import { after, connection } from "next/server";
import { loginObserver } from "@/lib/login-analytics.server";
import { cloudAuth, cloudStatus } from "@/lib/cloud-backup.server";

export async function GET(request: Request) {
  await connection();
  return cloudStatus(request, loginObserver(request, after));
}
export async function POST(request: Request) {
  return cloudAuth(request, loginObserver(request, after));
}
