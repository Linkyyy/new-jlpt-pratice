import PaperScreen from "@/app/practice/paper-screen";

export default function PracticePage(props: PageProps<"/v1.1/practice">) {
  return <PaperScreen {...props} prefix="/v1.1" />;
}
