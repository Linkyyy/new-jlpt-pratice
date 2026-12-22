"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import Link from "next/link";
import { useStudyHistory } from "@/lib/study-store";
import { watchLoginActivity } from "@/lib/analytics-client";
import { CloudSync, SESSION_EVENT } from "@/lib/cloud-sync";
import { requestCloudBackup as api, CloudRequestError as RequestError, type CloudState } from "@/lib/cloud-backup-client";
import { CloudSyncPanel, SyncWatcher } from "./cloud-sync-panel";
import { LibraryIcon } from "./library-art";
import HistoryDeletion, { type HistoryDeletionHandle } from "./history-deletion";
import { LoadingSpinner } from "./loading-skeleton";
import type { FeedbackMessage } from "./message-toast";

type AccountMode = "login" | "register";
const AccountContext = createContext<{ id: string; username: string | undefined; sync: CloudSync | null; admin?: boolean; open: () => void } | null>(null);
const field = "mt-1.5 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-500";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-45";
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`;
const secondary = `${button} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

function AccountIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="shrink-0">
    <circle cx="12" cy="8" r="3.25" /><path d="M5.5 20v-1.5a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5V20" />
  </svg>;
}

export function CloudAccountButton({ className, beforeOpen, icon }: {
  className?: string;
  beforeOpen?: () => void;
  icon?: ReactNode;
}) {
  const { t } = useI18n();
  const account = useContext(AccountContext);
  if (!account) return null;
  return <button type="button" data-feature="account.open" aria-haspopup="dialog" aria-controls={account.id}
    onClick={() => { beforeOpen?.(); account.open(); }}
    className={className ?? "inline-flex min-h-11 min-w-0 max-w-52 items-center justify-center gap-2 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"}>
    {icon ?? <AccountIcon />}<span className="truncate">{account.username ?? t("登录")}</span>
  </button>;
}

export function CloudSyncCard() {
  const { t } = useI18n();
  const account = useContext(AccountContext);
  if (!account) return null;
  return <div className="jl-backup-card space-y-3">
    {account.sync ? <CloudSyncPanel key={account.username} sync={account.sync} /> : <>
      <h2 className="flex items-center gap-2 font-semibold"><LibraryIcon symbol="cloud" />{t("云端同步")}</h2>
      <p className="text-sm leading-6 text-slate-600">{t("进度保存在本机。登录后自动同步收藏、学习记录和设置。")}</p>
    </>}
    <CloudAccountButton className="jl-user inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-50 px-3 text-sm font-semibold text-indigo-700" />
    {account.admin && <Link href="/feedback/analytics" prefetch={false} className="flex min-h-11 items-center justify-center text-sm font-semibold text-indigo-600">{t("管理后台 · 站点数据")} →</Link>}
  </div>;
}

function announceSession() {
  try { localStorage.setItem(SESSION_EVENT, String(Date.now())); } catch { /* Session checks also run at the next request. */ }
}

export default function CloudAccountProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const historyDeletion = useRef<HistoryDeletionHandle>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const username = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const confirmPassword = useRef<HTMLInputElement>(null);
  const sessionRequest = useRef<Promise<CloudState> | null>(null);
  const study = useStudyHistory();
  const [state, setState] = useState<CloudState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<FeedbackMessage | null>(null);
  const [mode, setMode] = useState<AccountMode>("login");
  const [showPassword, setShowPassword] = useState(false);
  const sync = useMemo(() => state?.user ? new CloudSync(state.user.username, state.backup, setState) : null, [state]);
  const generation = useRef(0);
  const [reconnect, setReconnect] = useState(0);
  useEffect(() => {
    let active = true, delay = 15_000;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function load() {
      clearTimeout(retry);
      retry = undefined;
      const current = generation.current;
      const request = sessionRequest.current ?? api("/auth");
      sessionRequest.current = request;
      void request.then(next => {
        if (active && current === generation.current) { delay = 15_000; setState(next); }
      }, () => {
        if (active && current === generation.current) {
          retry = setTimeout(load, delay);
          delay = Math.min(300_000, delay * 2);
        }
      }).finally(() => { if (sessionRequest.current === request) sessionRequest.current = null; });
    }
    function changed(event: StorageEvent) {
      if (event.key !== SESSION_EVENT && event.key !== null) return;
      generation.current++;
      sessionRequest.current = null;
      setState(null);
      load();
    }
    function online() { if (retry && !sessionRequest.current) load(); }
    window.addEventListener("storage", changed);
    window.addEventListener("online", online);
    load();
    return () => {
      active = false;
      clearTimeout(retry);
      window.removeEventListener("storage", changed);
      window.removeEventListener("online", online);
    };
  }, [reconnect]);

  async function run(label: string, action: () => Promise<void>) {
    if (busy) return;
    generation.current++;
    setBusy(label);
    setMessage(null);
    try { await action(); }
    catch (error) {
      setMessage({ text: error instanceof RequestError ? error.message : "连接失败，请检查网络后重试。", error: true });
      if (error instanceof RequestError && error.status === 401) {
        setState({ configured: true, user: null, backup: null });
      }
      if (error instanceof RequestError && error.status === 409) {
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
    await run("正在连接账号……", async () => {
      try { setState(await (sessionRequest.current ?? api("/auth"))); }
      catch (error) { setReconnect(index => index + 1); throw error; }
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
      announceSession();
      setMessage({ text: mode === "login" ? "登录成功。" : "账号已创建并登录。", error: false });
    });
  }

  function logout() {
    void run("正在退出……", async () => {
      sync?.stop();
      try { await api("/auth", { action: "logout" }); }
      catch (error) { sync?.start(); throw error; }
      announceSession();
      setState({ configured: true, user: null, backup: null });
      setMode("login");
      setMessage({ text: "已退出云备份账号，本地记录保留。", error: false });
    });
  }

  const signedIn = state?.user;
  useEffect(() => {
    if (signedIn) return watchLoginActivity(() => api("/auth"));
  }, [signedIn]);
  const canAuthenticate = state?.configured === true && !busy;
  const close = t("关闭");
  return <AccountContext.Provider value={{ id, username: signedIn?.username, admin: signedIn?.admin, sync, open }}>
    {sync && <SyncWatcher sync={sync} />}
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
        {!signedIn && <p className="mt-1.5 text-sm leading-6 text-slate-600">{t("进度保存在本机。登录后自动同步收藏、学习记录和设置。")}</p>}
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
          <button type="submit" data-feature={mode === "login" ? "account.login" : "account.register"} className={`${primary} min-h-12 w-full`}>{t(mode === "login" ? "登录" : "创建账号")} <span aria-hidden="true">→</span></button>
        </fieldset>
      </form> : <>
        <div className="rounded-2xl bg-slate-50 p-4">
          <div className="mb-2 break-all text-sm font-semibold text-slate-600">{signedIn.username}</div>
          {sync && <CloudSyncPanel key={signedIn.username} sync={sync} disabled={Boolean(busy)} />}
        </div>
        <p className="mt-3 text-xs leading-6 text-slate-500">{t("云备份包含收藏题、词条收藏与复习进度、学习记录和个人设置；每个账号保留一份最新备份。")}</p>
      </>}
      <div className="mt-3 flex items-center justify-between gap-4">
        {signedIn && <button type="button" data-feature="account.logout" disabled={Boolean(busy)} onClick={logout} className="min-h-11 text-start text-sm font-semibold text-slate-600 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-45">{t("退出账号")}</button>}
        <button data-feature="history.clear" ref={historyButton} type="button" disabled={Boolean(busy) || !study.ready || Boolean(study.error)} onClick={() => { sync?.stop(); historyDeletion.current?.open(); }}
          className="ms-auto min-h-11 rounded-lg text-end text-sm font-semibold text-rose-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-45">{t("清空做题记录")}</button>
      </div>
    </dialog>
    <HistoryDeletion ref={historyDeletion} onClose={feedback => {
      void refresh(feedback).finally(() => historyButton.current?.focus({ preventScroll: true }));
    }} />
  </AccountContext.Provider>;
}
