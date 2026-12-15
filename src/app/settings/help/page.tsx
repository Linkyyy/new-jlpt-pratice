import { BankHelp } from "@/components/home-resources";
import SettingsPage from "../settings-page";

export default function Page() {
  return <SettingsPage title="题库说明与记录帮助" subpage>
    <BankHelp />
  </SettingsPage>;
}
