import { BankHelp } from "@/components/home-resources";
import SettingsPage from "@/app/settings/settings-page";

export default function Page() {
  return <SettingsPage title="说明与帮助" subpage>
    <BankHelp />
  </SettingsPage>;
}
