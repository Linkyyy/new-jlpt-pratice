"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { useFavorites } from "@/lib/favorites-store";
import { useStudyHistory } from "@/lib/study-store";
import { createLearningBackup, importLearningBackup } from "@/lib/learning-backup";
import { requestCloudBackup as api, CloudRequestError as RequestError, type CloudState } from "@/lib/cloud-backup-client";
import ActionLabel from "./action-label";
import HistoryDeletion, { type HistoryDeletionHandle } from "./history-deletion";
import { LoadingSpinner } from "./loading-skeleton";
import type { FeedbackMessage } from "./message-toast";

type AccountMode = "login" | "register";
const AccountContext = createContext<{ id: string; username: string | undefined; open: () => void } | null>(null);
const field = "mt-1.5 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-500";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-45";
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`;
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

function AccountIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0">
    <circle cx="12" cy="8" r="3.25" /><path d="M5.5 20v-1.5a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5V20" />
  </svg>;
}

export function CloudAccountButton({ className, beforeOpen }: { className?: string; beforeOpen?: () => void }) {
  const { t } = useI18n();
  const account = useContext(AccountContext);
  if (!account) return null;
  return <button type="button" aria-haspopup="dialog" aria-controls={account.id}
    onClick={() => { beforeOpen?.(); account.open(); }}
    className={className ?? "inline-flex min-h-11 min-w-0 max-w-52 items-center justify-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"}>
    <AccountIcon /><span className="truncate">{account.username ?? t("登录")}</span>
  </button>;
}

export default function CloudAccountProvider({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const historyDeletion = useRef<HistoryDeletionHandle>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const confirmPassword = useRef<HTMLInputElement>(null);
  const sessionRequest = useRef<Promise<CloudState> | null>(null);
  const favorites = useFavorites();
  const study = useStudyHistory();
  const disabled = !favorites.ready || !study.ready || Boolean(favorites.error || study.error);
  const [state, setState] = useState<CloudState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  const [mode, setMode] = useState<AccountMode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [confirm, setConfirm] = useState<"backup" | "restore" | null>(null);

  useEffect(() => {
    let active = true;
    const request = sessionRequest.current ?? api("/auth");
    sessionRequest.current = request;
    void request.then(next => { if (active) setState(next); }, () => {
      // The dialog offers a retry when the initial status request fails.
    }).finally(() => { if (sessionRequest.current === request) sessionRequest.current = null; });
    return () => { active = false; };
  }, []);

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setMessage(null);
    try { await action(); }
    catch (error) {
      setMessage({ text: error instanceof RequestError ? error.message : "连接失败，请检查网络后重试。", error: true });
      if (error instanceof RequestError && error.status === 401) {
        setState({ configured: true, user: null, backup: null });
        setConfirm(null);
      }
      if (error instanceof RequestError && error.status === 409) {
        setConfirm(null);
        try { setState(await api("/auth")); } catch { /* Keep the original conflict message. */ }
      }
    } finally { setBusy(null); }
  }

  function clearPasswords() {
    if (password.current) password.current.value = "";
    if (confirmPassword.current) confirmPassword.current.value = "";
    setShowPassword(false);
  }

  async function refresh(feedback: FeedbackMessage | null = null) {
    setConfirm(null);
    await run("正在连接账号……", async () => {
      try { setState(await (sessionRequest.current ?? api("/auth"))); }
      catch (error) { setState(null); throw error; }
      if (feedback) setMessage(feedback);
    });
  }

  function open() {
    setMode("login");
    clearPasswords();
    dialog.current?.showModal();
    void refresh();
  }

  function changeMode(next: AccountMode) {
    if (next === mode) return;
    setMode(next);
    clearPasswords();
    setMessage(null);
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state?.configured || busy) return;
    if (mode === "register" && confirmPassword.current?.value !== password.current?.value) {
      setMessage({ text: "两次输入的密码不一致。", error: true });
      confirmPassword.current?.focus();
      return;
    }
    const credentials = { action: mode, username: username.current?.value, password: password.current?.value, ...(mode === "register" ? { confirmPassword: confirmPassword.current?.value } : {}) };
    void run(mode === "login" ? "正在登录……" : "正在创建账号……", async () => {
      const next = await api("/auth", credentials);
      clearPasswords();
      setState(next);
      setMessage({ text: mode === "login" ? "登录成功。" : "账号已创建并登录。", error: false });
    });
  }

  function upload() {
    void run("正在备份……", async () => {
      const backup = createLearningBackup();
      if (!backup.ok) throw new RequestError(400, backup.error);
      const result = await api("", { data: backup.data, expectedRevision: state?.backup?.revision ?? null, expectedUsername: state?.user?.username });
      setState(previous => previous ? { ...previous, backup: result.backup } : null);
      setConfirm(null);
      setMessage({ text: "云备份成功，收藏、学习记录和设置已保存。", error: false });
    });
  }

  function restore() {
    void run("正在恢复……", async () => {
      const result = await api(`?account=${encodeURIComponent(state?.user?.username ?? "")}`);
      const merged = importLearningBackup(result.data);
      if (!merged.ok) throw new RequestError(422, merged.error);
      setState(previous => previous ? { ...previous, backup: result.backup } : null);
      setConfirm(null);
      setMessage({ text: "云备份已导入，收藏和学习记录已合并，设置已恢复。", error: false });
    });
  }

  function logout() {
    void run("正在退出……", async () => {
      await api("/auth", { action: "logout" });
      setState({ configured: true, user: null, backup: null });
      setConfirm(null);
      setMode("login");
      setMessage({ text: "已退出云备份账号，本地记录保留。", error: false });
    });
  }

  const signedIn = state?.user;
  const canAuthenticate = state?.configured === true && !busy;
  const close = t("关闭");
  return <AccountContext.Provider value={{ id, username: signedIn?.username, open }}>
    {children}
    <dialog ref={dialog} id={id} aria-labelledby={`${id}-title`} onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (!dialog.current?.open) clearPasswords(); }}
      className="mobile-drawer fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl sm:p-7">
      <header className="mb-5">
        <div className="mb-3 flex items-start justify-between gap-4">
          <span className="grid size-11 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><AccountIcon /></span>
          <button type="button" autoFocus disabled={Boolean(busy)} onClick={() => dialog.current?.close()} aria-label={close}
            className="grid size-11 place-items-center rounded-full bg-slate-50 text-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-45">×</button>
        </div>
        <h2 id={`${id}-title`} className="text-2xl font-bold tracking-tight">{t(signedIn ? "我的账号" : mode === "login" ? "登录 JLPT Practice" : "注册 JLPT Practice")}</h2>
        {!signedIn && <p className="mt-1.5 text-sm leading-6 text-slate-600">{t("登录后可备份收藏和学习记录，并在其他设备导入。")}</p>}
      </header>
      {busy && <p role="status" className="mb-3 flex items-center gap-2 text-sm text-indigo-600"><LoadingSpinner />{t(busy)}</p>}
      {message && <p role={message.error ? "alert" : "status"} className={`mb-4 rounded-xl px-3 py-2.5 text-sm leading-6 ${message.error ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>{t(message.text)}</p>}
      {!state?.configured && !busy && <div className="mb-4 rounded-xl bg-slate-100 px-3 py-2.5 text-sm text-slate-600">
        {state ? <p>{t("账号服务尚未启用。")}</p> : <button type="button" onClick={() => void refresh()} className={secondary}>{t("重新加载")}</button>}
      </div>}
      {!signedIn ? <form onSubmit={authenticate}>
        <div role="group" aria-label={t("账号操作")} className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["login", "register"] as const).map(value => <button key={value} type="button" disabled={!canAuthenticate} aria-pressed={mode === value} onClick={() => changeMode(value)}
            className={`${button} aria-pressed:bg-white aria-pressed:text-indigo-700 aria-pressed:shadow-sm`}>{t(value === "login" ? "登录" : "注册")}</button>)}
        </div>
        <fieldset disabled={!canAuthenticate} className="space-y-4 disabled:opacity-65">
          <label className="block text-sm font-semibold">{t("用户名")}
            <input ref={username} name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={32} pattern="[A-Za-z0-9_]{3,32}" aria-describedby={mode === "register" ? `${id}-help` : undefined} placeholder={t("输入用户名")} className={field} />
          </label>
          <div>
            <label className="text-sm font-semibold" htmlFor={`${id}-password`}>{t("密码")}</label>
            <div className="mt-1.5 flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-1 focus-within:outline-2 focus-within:outline-indigo-500">
              <input ref={password} id={`${id}-password`} type={showPassword ? "text" : "password"} name="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={8} maxLength={128} placeholder={t("输入密码")}
                className="min-h-11 min-w-0 flex-1 bg-transparent px-2 py-2 text-base text-slate-900 outline-none placeholder:text-slate-500" />
              <button type="button" onClick={() => setShowPassword(value => !value)} className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-indigo-500">{t(showPassword ? "隐藏密码" : "显示密码")}</button>
            </div>
          </div>
          {mode === "register" && <>
            <label className="block text-sm font-semibold">{t("确认密码")}
              <input ref={confirmPassword} type="password" name="confirmPassword" autoComplete="new-password" required minLength={8} maxLength={128} className={field} />
            </label>
            <p id={`${id}-help`} className="text-xs leading-5 text-slate-500">{t("账号需为 3–32 位字母、数字或下划线，密码需为 8–128 位。")}</p>
          </>}
          <button type="submit" className={`${primary} min-h-12 w-full`}>{t(mode === "login" ? "登录" : "创建账号")} <span aria-hidden="true">→</span></button>
        </fieldset>
      </form> : <>
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="break-all text-sm font-semibold">{signedIn.username}</p>
          <p className="mt-2 text-xs leading-6 text-slate-500">{state.backup ? `${t("上次备份")} · ${new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tokyo" }).format(state.backup.savedAt)} (JST)` : t("这个账号还没有云备份。")}</p>
        </div>
        {confirm ? <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4">
          <p className="text-sm leading-7">{t(confirm === "backup" ? "将用当前设备的收藏、学习记录和个人设置替换云备份。建议先导入合并其他设备的记录。" : "将云备份合并到当前浏览器，保留本地已有收藏和已完成成绩，个人设置采用备份中的设置。")}</p>
          <div className="mt-4 grid gap-2 sm:flex">
            <button type="button" disabled={Boolean(busy) || disabled} onClick={confirm === "backup" ? upload : restore} className={primary}>{t(confirm === "backup" ? "确认备份" : "确认导入")}</button>
            <button type="button" disabled={Boolean(busy)} onClick={() => setConfirm(null)} className={secondary}>{t("取消")}</button>
          </div>
        </div> : <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={Boolean(busy) || disabled} onClick={() => state.backup ? setConfirm("backup") : upload()} className={primary}><ActionLabel icon="import" alwaysShowText>{t("备份到云端")}</ActionLabel></button>
          <button type="button" disabled={Boolean(busy) || disabled || !state.backup} onClick={() => setConfirm("restore")} className={secondary}><ActionLabel icon="export" alwaysShowText>{t("从云端导入")}</ActionLabel></button>
        </div>}
        <p className="mt-3 text-xs leading-6 text-slate-500">{t("云备份包含收藏题、词条收藏与复习进度、学习记录和个人设置；每个账号保留一份最新备份。")}</p>
        {disabled && <p className="mt-3 text-xs leading-6 text-amber-800">{t("本地记录尚未就绪或无法读取，请检查存储权限后重试。")}</p>}
        <button type="button" disabled={Boolean(busy)} onClick={logout} className="mt-2 min-h-11 text-sm font-semibold text-slate-600 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-45">{t("退出账号")}</button>
      </>}
      <section aria-label={t("账号与数据")} className="mt-5">
        <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm leading-6 text-slate-600">
          <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-slate-700">{t("备份与估分说明")}</summary>
          <p className="pb-3">{t("登录云备份账号，可保存全部收藏与做题记录，并在其他设备导入。词汇与语法合计 60 分，阅读、听力各 60 分，整卷满分 180，均为练习估分。")}</p>
        </details>
        <button ref={historyButton} type="button" disabled={Boolean(busy) || !study.ready || Boolean(study.error)} onClick={() => historyDeletion.current?.open()}
          className="mt-1 min-h-11 rounded-lg text-sm font-semibold text-rose-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-45">{t("清空做题记录")}</button>
      </section>
    </dialog>
    <HistoryDeletion ref={historyDeletion} onClose={feedback => {
      void refresh(feedback).finally(() => historyButton.current?.focus({ preventScroll: true }));
    }} />
  </AccountContext.Provider>;
}
