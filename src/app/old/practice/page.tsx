import type { Metadata } from "next";
import PaperScreen from "@/app/practice/paper-screen";

export const metadata: Metadata = { title: "日语题库练习 | JLPT Practice" };

export default function PracticePage(props: PageProps<"/old/practice">) {
  return <PaperScreen {...props} prefix="/old" />;
}
