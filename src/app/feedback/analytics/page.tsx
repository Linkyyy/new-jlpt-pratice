import type { Metadata } from "next";
import AnalyticsDashboard from "./dashboard";

export const metadata: Metadata = { title: "站点数据 | JLPT Practice", robots: { index: false, follow: false } };
export default function AnalyticsPage() { return <AnalyticsDashboard />; }
