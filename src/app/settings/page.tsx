import { CloudAccountButton } from "@/components/cloud-account";
import { AppPreferenceFields } from "@/components/display-settings";
import MobileSettingsResources from "./mobile-settings-resources";
import SettingsPage from "./settings-page";

export default function Page() {
  return <SettingsPage title="设置" headerAction={<CloudAccountButton />}>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <AppPreferenceFields />
    </section>
    <MobileSettingsResources />
  </SettingsPage>;
}
