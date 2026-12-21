import { AppPreferenceFields } from "@/components/display-settings";
import MobileSettingsResources from "@/app/settings/mobile-settings-resources";
import SettingsPage from "@/app/settings/settings-page";

export default function Page() {
  return <SettingsPage title="设置">
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <AppPreferenceFields />
    </section>
    <MobileSettingsResources />
  </SettingsPage>;
}
