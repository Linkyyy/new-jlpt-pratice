import { ToolLinks } from "@/components/home-resources";
import SettingsPage from "../settings-page";

export default function Page() {
  return <SettingsPage title="更多的工具" subpage>
    <ToolLinks />
  </SettingsPage>;
}
