"use client";

import ClassicLink from "next/link";
import Link from "@/components/v11-link";
import { AppPreferenceFields } from "@/components/display-settings";
import { CloudAccountButton } from "@/components/cloud-account";
import { useI18n } from "@/lib/i18n";
import { Icon } from "../icons";

export default function Settings() {
  const { t } = useI18n();
  return (
    <main className="jl-wrap jl-preferences">
      <h1>{t("设置")}</h1>
      <div className="jl-config">
        <section>
          <AppPreferenceFields />
        </section>
        <aside>
          <div>
            <h2>{t("云备份")}</h2>
            <p>{t("进度与收藏保存在当前浏览器，登录后可手动备份。")}</p>
            <CloudAccountButton className="jl-user" />
          </div>
          <nav>
            <Link href="/settings/help">
              <Icon name="help" />
              {t("说明与帮助")}
              <Icon name="next" size={17} />
            </Link>
            <Link href="/settings/tools">
              <Icon name="tools" />
              {t("更多的工具")}
              <Icon name="next" size={17} />
            </Link>
            <ClassicLink href="/" prefetch={false}>
              <Icon name="back" />
              {t("返回旧版")}
              <Icon name="external" size={17} />
            </ClassicLink>
          </nav>
        </aside>
      </div>
    </main>
  );
}
