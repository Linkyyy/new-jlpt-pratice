import { DisplayPreferenceFields, SettingsDestinations } from "@/components/display-settings";
import DictionaryLookupSetting from "@/components/dictionary-lookup-setting";
import SettingsPage from "./settings-page";

export default function Page() {
  return <SettingsPage title="设置">
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <DisplayPreferenceFields />
      <div className="mt-2 border-t border-slate-200 pt-1"><DictionaryLookupSetting /></div>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-2"><SettingsDestinations /></section>
  </SettingsPage>;
}
