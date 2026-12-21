import type { Metadata } from "next";
import PaperScreen from "@/app/practice/paper-screen";

export const metadata: Metadata = { title: "日语题库练习 | JLPT Practice" };

export default function PracticePage(props: PageProps<"/practice">) {
  return <PaperScreen {...props} />;
}
