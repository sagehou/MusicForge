import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, ExternalLink, FileMusic, Info, Languages, Music2, Search, Settings2, Square, Play } from "lucide-react";
import { api } from "../api";
import { useI18n, type MessageKey } from "../i18n";
import type { LyricsProvider, LyricsStatus, Source } from "../types";
import type { LyricsInventory } from "../library-data";
import { Loading, ResourceWarning, useResource, type Notice } from "./resource";
import { Button } from "./ui/button";
import { useConfirm } from "./confirm";
import { InfoHint } from "./info-hint";
import { InlineDetails } from "./inline-details";
import { LyricsProviderDiagnostics } from "./lyrics-provider-diagnostics";
import { CandidateAudition } from "./artifact-audition";
import { useRevealPreview } from "./use-reveal-preview";

type LyricsResponse = {
  options: { auto_search: boolean; min_score: number; providers?: OnlineProvider[] };
  report: { state: "idle" | "running" | "complete" | "stopped"; total: number; processed: number; found: number; not_found: number; failed: number; needs_review?: number; current?: string; error?: string; stopping: boolean; mode?: "fill" | "replace" | "inspect" | "simplify"; replaced?: number; unchanged?: number; skipped?: number; remaining?: number; resumable?: boolean };
};

export const lyricsMatchStates = ["ready", "unchecked", "not_found", "instrumental", "needs_review", "failed"] as const;
export type LyricsMatchState = typeof lyricsMatchStates[number];

export function lyricsMatchState(source: Source): LyricsMatchState | undefined {
  if (!source.output || !source.output_present) return undefined;
  if (source.lyrics?.state === "ready" && source.lyrics.instrumental) return "instrumental";
  return source.lyrics?.state || "unchecked";
}

export function LyricsSearchButton({ ids, getIDs, all = false, refresh = false, replaceTraditional = false, simplifyTraditional = false, inspectOnly = false, disabled = false, compact = false, iconOnly = false, label, notify, onStarted }: {
  ids?: number[]; getIDs?: () => Promise<number[]>; all?: boolean; refresh?: boolean; replaceTraditional?: boolean; simplifyTraditional?: boolean; inspectOnly?: boolean; disabled?: boolean; compact?: boolean; iconOnly?: boolean; label: MessageKey; notify: Notice; onStarted?: () => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  async function search() {
    setBusy(true);
    try {
      const selectedIDs = getIDs ? await getIDs() : ids;
      const result = await api<{ selected: number; skipped?: number }>("/lyrics/search", "POST", { ...(all ? { all: true } : { ids: selectedIDs }), refresh, ...(replaceTraditional ? { replace_traditional: true } : {}), ...(simplifyTraditional ? { simplify_traditional: true } : {}), ...(inspectOnly ? { inspect_only: true } : {}) });
      notify(result.selected === 0 ? "lyrics.nothingPending" : simplifyTraditional ? "lyrics.simplifyStarted" : "lyrics.started"); onStarted?.();
    } catch (err) { notify(err as Error, true); }
    finally { setBusy(false); }
  }
  return <Button type="button" variant="outline" size="sm" className={compact ? "lyrics-action" : undefined} aria-label={t(label)} title={t(label)} disabled={disabled || busy || !all && !getIDs && !ids?.length} onClick={() => void search()}>{simplifyTraditional ? <Languages size={13} /> : <Search size={13} />}{!iconOnly && t(compact ? "lyrics.searchShort" : label)}</Button>;
}

export function LyricsMaintenance({ inventory, scopeQuery, scope, notify }: { inventory: LyricsInventory; scopeQuery: string; scope?: "album" | "artist"; notify: Notice }) {
  const { t, number } = useI18n();
  const coverage = scope === "album" ? "lyrics.albumCoverage" : scope === "artist" ? "lyrics.artistCoverage" : "lyrics.coverage";
  const getIDs = scope ? async () => (await api<{ ids: number[] }>("/library/selection", "POST", { query: scopeQuery, ids_only: true, playable: true })).ids : undefined;
  const traditional = new URLSearchParams(scopeQuery);
  traditional.delete("locale");
  traditional.set("view", "tracks");
  traditional.set("lyrics_script", "traditional");
  return <section className="lyrics-panel" id="lyrics-maintenance" aria-label={t("lyrics.manage")}>
    <div className="lyrics-settings">
      <section className="lyrics-library-summary" aria-label={t(scope === "album" ? "lyrics.albumStatus" : scope === "artist" ? "lyrics.artistStatus" : "lyrics.libraryStatus")}>
        <div className="section-heading"><strong>{t(coverage, { done: inventory.checked, total: inventory.total })}</strong><InfoHint>{t("lyrics.inventoryHint")}</InfoHint></div>
        <dl className="lyrics-inventory">{(["ready", "not_found", "instrumental", "needs_review", "failed", "unchecked"] as const).map(state => <div key={state} data-state={state}><dt>{t(`lyrics.state.${state}`)}</dt><dd>{number(inventory.counts[state])}</dd></div>)}</dl>
      </section>
      <LyricsControls notify={notify} disabled={!!scope && inventory.total === 0} getIDs={getIDs} label={scope === "album" ? "lyrics.searchAlbum" : scope === "artist" ? "lyrics.searchArtist" : "lyrics.searchAll"} traditionalHref={`/library?${traditional}`} />
    </div>
  </section>;
}

function LyricsControls({ notify, getIDs, disabled, label, traditionalHref }: { notify: Notice; disabled: boolean; getIDs?: () => Promise<number[]>; label: MessageKey; traditionalHref: string }) {
  const { t, errorMessage } = useI18n();
  const resource = useResource<LyricsResponse>("/lyrics", 2000);
  const [busy, setBusy] = useState(false);
  if (!resource.data) return <Loading error={resource.error} retry={resource.retry} />;
  const { report } = resource.data;
  const running = report.state === "running";
  async function stop() {
    setBusy(true);
    try { await api("/lyrics/search", "DELETE"); resource.retry(); window.dispatchEvent(new Event("lyrics-options-changed")); }
    catch (err) { notify(err as Error, true); } finally { setBusy(false); }
  }
  async function resume() {
    setBusy(true);
    try { const result = await api<{ selected: number }>("/lyrics/resume", "POST"); resource.retry(); notify(result.selected ? report.mode === "simplify" ? "lyrics.simplifyStarted" : "lyrics.started" : "lyrics.nothingPending"); }
    catch (err) { notify(err as Error, true); } finally { setBusy(false); }
  }
  return <div className="lyrics-body" data-running={running}>
    <div className="actions lyrics-quick-actions">
      <LyricsSearchButton all={!getIDs} getIDs={getIDs} label={label} notify={notify} disabled={disabled || busy || running} onStarted={resource.retry} />
      {!getIDs && report.resumable && <Button type="button" size="sm" variant="outline" disabled={busy || running} onClick={() => void resume()}><Play size={13} />{t("lyrics.resume", { count: report.remaining ?? 0 })}</Button>}
      {running && <Button variant="outline" size="sm" disabled={busy || report.stopping} onClick={() => void stop()}><Square size={13} />{t(report.stopping ? "lyrics.stopping" : "lyrics.stop")}</Button>}
      <Button asChild variant="ghost" size="sm"><a href="/settings?section=lyrics"><Settings2 size={14} />{t("lyrics.settings")}</a></Button>
      <details className="lyrics-more-actions">
        <summary>{t("library.moreActions")}</summary>
        <div className="actions">
          <LyricsSearchButton all={!getIDs} getIDs={getIDs} inspectOnly label="lyrics.inspect" notify={notify} disabled={disabled || busy || running} onStarted={resource.retry} />
          <LyricsSearchButton all={!getIDs} getIDs={getIDs} simplifyTraditional label="lyrics.simplifyAll" notify={notify} disabled={disabled || busy || running} onStarted={resource.retry} />
          <Button asChild variant="ghost" size="sm"><a href={traditionalHref}>{t("lyrics.filterTraditional")}</a></Button>
          <InfoHint><p>{t("lyrics.batchHint")}</p><p>{t("lyrics.inspectHint")}</p><p>{t("lyrics.simplifyHint")}</p><p>{t("lyrics.replaceHint")}</p></InfoHint>
        </div>
      </details>
    </div>
    <ResourceWarning error={resource.error} retry={resource.retry} />
    {running && !!getIDs && <a className="lyrics-global-progress" href="/organize#lyrics-maintenance">{t("lyrics.globalProgress")}</a>}
    {report.state !== "idle" && <div role="status" aria-label={t("lyrics.batchProgress")} aria-live="polite">
      <strong>{t(report.total === 0 && report.skipped ? "lyrics.nothingPending" : report.mode === "simplify" ? `lyrics.simplifyReport.${report.state}` : report.mode === "inspect" ? `lyrics.inspectReport.${report.state}` : report.mode === "replace" ? `lyrics.replaceReport.${report.state}` : `lyrics.report.${report.state}`)}</strong>
      {report.total > 0 && <p>{report.mode === "simplify" ? t("lyrics.simplifyProgress", { done: report.processed, total: report.total, converted: report.replaced ?? 0, unchanged: report.unchanged ?? 0, failed: report.failed }) : report.mode === "replace" ? t("lyrics.replaceProgress", { done: report.processed, total: report.total, replaced: report.replaced ?? 0, unchanged: report.unchanged ?? 0, failed: report.failed }) : report.mode === "inspect" ? t("lyrics.inspectProgress", { done: report.processed, total: report.total, found: report.found, failed: report.failed }) : t("lyrics.progress", { done: report.processed, total: report.total, found: report.found, missing: report.not_found, failed: report.failed, review: report.needs_review ?? 0 })}</p>}
      {(report.skipped ?? 0) > 0 && <small>{t("lyrics.skipped", { count: report.skipped ?? 0 })}</small>}
      {report.resumable && <p>{t("lyrics.resumeHint")}</p>}
      {report.current && <code>{report.current}</code>}
      {report.error && <p className="repair-warning">{errorMessage(report.error)}</p>}
    </div>}
  </div>;
}

export function LyricsSettings({ notify, notification, onDirtyChange }: { notify: Notice; notification: ReactNode; onDirtyChange?: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const resource = useResource<LyricsResponse>("/lyrics");
  const [draft, setDraft] = useState<LyricsResponse["options"] & { providers: OnlineProvider[] }>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const refresh = () => { setDraft(old => old && { ...old, auto_search: false }); resource.retry(); };
    window.addEventListener("lyrics-options-changed", refresh);
    return () => window.removeEventListener("lyrics-options-changed", refresh);
  }, [resource.retry]);
  const saved = { ...resource.data?.options, auto_search: resource.data?.options.auto_search ?? false, min_score: resource.data?.options.min_score ?? 96, providers: resource.data?.options.providers ?? [...defaultOnlineProviders] };
  const options = draft ?? saved;
  const dirty = options.auto_search !== saved.auto_search || options.min_score !== saved.min_score || JSON.stringify(options.providers) !== JSON.stringify(saved.providers);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  if (!resource.data) return <Loading error={resource.error} retry={resource.retry} />;
  return <div className="lyrics-settings-page">
    <ResourceWarning error={resource.error} retry={resource.retry} />
    <form id="lyrics-options-form" className="settings-form" onSubmit={event => {
      event.preventDefault(); setBusy(true);
      void api<LyricsResponse["options"]>("/lyrics/options", "PUT", options).then(result => { resource.update(data => ({ ...data, options: result })); setDraft(undefined); notify("notice.saved"); }).catch(err => notify(err as Error, true)).finally(() => setBusy(false));
    }}>
      <section className="panel settings-panel"><div className="settings-title"><FileMusic /><div><h2>{t("lyrics.settings")}</h2><InfoHint><p>{t("lyrics.hint")}</p><p>{t("lyrics.thresholdHint")}</p><p>{t("lyrics.privacy")}</p><p>{t("lyrics.stopHint")}</p></InfoHint></div></div>
        <label className="check-field switch-field"><input type="checkbox" checked={options.auto_search} disabled={busy} onChange={event => setDraft({ ...options, auto_search: event.target.checked })} /><span>{t("lyrics.automatic")}</span></label>
        <div className="lyrics-threshold"><label className="field field-label"><span>{t("lyrics.threshold")}</span><input type="number" min={0} max={100} step={1} required value={options.min_score} disabled={busy} onChange={event => setDraft({ ...options, min_score: event.target.valueAsNumber })} /></label><div className="actions" role="group" aria-label={t("lyrics.presets")}>{([100, 96, 90] as const).map(score => <Button key={score} type="button" variant="outline" size="sm" aria-pressed={options.min_score === score} disabled={busy} onClick={() => setDraft({ ...options, min_score: score })}>{t(`lyrics.preset.${score}`)}</Button>)}</div></div>
        <LyricsProviderOptions providers={options.providers} disabled={busy} change={providers => setDraft({ ...options, providers })} />
      </section>

      <div className="settings-save" data-dirty={dirty}>{notification}<span>{t(dirty ? "settings.unsaved" : "settings.savedIn")}</span><Button type="button" variant="ghost" disabled={busy || !dirty} onClick={() => { void (async () => { if (!dirty || await confirm({ message: "app.unsavedConfirm", tone: "danger", confirm: "settings.discard" })) setDraft(undefined); })(); }}>{t("settings.discard")}</Button><Button type="submit" form="lyrics-options-form" disabled={busy || !dirty}><Check size={16} />{t("settings.save")}</Button></div>
    </form>
    <div className="actions"><Button asChild variant="outline" size="sm"><a href="/organize#lyrics-maintenance"><FileMusic size={15} />{t("lyrics.manage")}</a></Button></div>
    <LyricsProviderDiagnostics notify={notify} />
  </div>;
}

function LyricsProviderOptions({ providers, disabled, change }: { providers: OnlineProvider[]; disabled: boolean; change: (providers: OnlineProvider[]) => void }) {
  const { t } = useI18n();
  const order = [...providers, ...onlineProviders.filter(provider => !providers.includes(provider))];
  function move(index: number, direction: number) {
    const next = [...providers];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    change(next);
  }
  return <fieldset className="lyrics-provider-options" disabled={disabled}>
    <legend>{t("lyrics.sourcesTitle")}</legend><InfoHint>{t("lyrics.sourcesHint")}</InfoHint>
    <ol>{order.map(provider => {
      const index = providers.indexOf(provider), enabled = index >= 0, name = t(`lyrics.name.${provider}`);
      return <li key={provider} data-enabled={enabled}>
        <span className="lyrics-provider-rank" aria-hidden="true">{enabled ? index + 1 : "—"}</span>
        <label className="check-field"><input type="checkbox" checked={enabled} aria-label={name} onChange={event => change(event.target.checked ? [...providers, provider] : providers.filter(item => item !== provider))} /><span>{name}</span></label>
        <div className="actions"><Button type="button" variant="ghost" size="icon" aria-label={t("lyrics.sourceUp", { name })} disabled={disabled || !enabled || index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></Button><Button type="button" variant="ghost" size="icon" aria-label={t("lyrics.sourceDown", { name })} disabled={disabled || !enabled || index === providers.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></Button></div>
      </li>;
    })}</ol>
    {!providers.length && <p>{t("lyrics.noSources")}</p>}
  </fieldset>;
}

// Compact mark for the lyrics state; the full label stays in the tooltip.
function stateMark(state: string) {
  return ({ ready: "词", unchecked: "未", not_found: "无", instrumental: "纯", needs_review: "审", failed: "错" } as Record<string, string>)[state] ?? "?";
}

// Compact mark for the lyrics script; the full label stays in the tooltip.
function scriptMark(script: string) {
  return ({ simplified: "简", traditional: "繁", japanese: "日", korean: "韩", english: "英", french: "法", unknown: "?", unidentified: "—" } as Record<string, string>)[script] ?? "?";
}

export function LyricsTrack({ source, notify, onChoose, onEdit, expanded = false, editing = false, disabled = false }: { source: Source; notify: Notice; onChoose: () => void; onEdit: () => void; expanded?: boolean; editing?: boolean; disabled?: boolean }) {
  const { t, errorMessage } = useI18n();
  if (!source.output_present || !source.output) return null;
  const state = lyricsMatchState(source) || "unchecked";
  const provider = source.lyrics?.provider || source.lyrics?.additional_provider || source.lyrics?.community_provider;
  const attempts = [...(source.lyrics?.attempts || []), ...(source.lyrics?.additional_attempts || []), ...(source.lyrics?.community_attempts || [])].sort((a, b) => onlineProviders.findIndex(provider => provider === a.provider) - onlineProviders.findIndex(provider => provider === b.provider));
  return <div className="lyrics-track" data-state={state}>
    <div className="lyrics-track-label"><span className="lyrics-marks"><span className="lyrics-state" data-state={state} aria-label={t(`lyrics.state.${state}`)} title={t(`lyrics.state.${state}`)}><span className="lyrics-glyph" aria-hidden="true" />{stateMark(state)}</span>{source.lyrics_script && !source.lyrics?.instrumental && <span className="lyrics-script" data-script={source.lyrics_script} aria-label={t(`lyrics.script.${source.lyrics_script}`)} title={t(`lyrics.script.${source.lyrics_script}`)}>{scriptMark(source.lyrics_script)}</span>}</span><Button type="button" variant="ghost" size="sm" className="lyrics-edit-action" id={`lyrics-edit-trigger-${source.id}`} aria-expanded={editing} aria-controls={editing ? `audition-${source.id}` : undefined} disabled={disabled} onClick={onEdit}>{t("lyricsEdit.open")}</Button></div>
    <div className="lyrics-actions">
      <LyricsSearchButton ids={[source.id]} refresh compact iconOnly disabled={disabled} label="lyrics.searchAgain" notify={notify} />
      <Button type="button" variant="outline" size="sm" className="lyrics-action lyrics-choose-inline" id={`track-lyrics-trigger-${source.id}`} aria-label={t("lyrics.choose")} title={t("lyrics.choose")} aria-expanded={expanded} aria-controls={expanded ? `track-lyrics-${source.id}` : undefined} disabled={disabled} onClick={onChoose}><FileMusic size={15} /></Button>
    {source.lyrics && <details className="lyrics-details"><summary aria-label={t("lyrics.details")} title={t("lyrics.details")}><Info size={14} /></summary><div className="lyrics-status-popover">
    {source.lyrics?.path && <small>{source.lyrics.path}</small>}
    {source.lyrics?.instrumental ? <small>{t("lyrics.instrumentalConfirmed")}</small> : provider && <small>{t(`lyrics.provider.${provider}`)}</small>}
    {source.lyrics?.error && <p>{errorMessage(source.lyrics.error)}</p>}
    {attempts.length > 0 && <details><summary>{t("lyrics.attempts")}</summary>{attempts.map(attempt => <p key={attempt.provider}>{t(`lyrics.provider.${attempt.provider}`)} · {t(`lyrics.state.${attempt.state}`)}{attempt.error && <> · {errorMessage(attempt.error)}</>}</p>)}</details>}
    </div></details>}
    </div>
  </div>;
}

const defaultOnlineProviders = ["qq", "kugou", "netease", "petitlyrics", "lrclib", "kuwo", "migu"] as const;
const onlineProviders = [...defaultOnlineProviders, "amll", "unison"] as const;
type OnlineProvider = Exclude<LyricsProvider, "source">;
type Candidate = { index: number; provider: OnlineProvider; title: string; artist: string; album: string; duration: number; high_confidence: boolean; identity_match?: boolean; match_score: number; duration_delta?: number; match_reasons?: ("version" | "title" | "artist" | "duration_unknown" | "duration" | "album")[]; script: string; translation_script?: string };
type CandidateGroup = { provider: OnlineProvider; token?: string; candidates: Candidate[]; cached?: boolean; searched?: number; loading: boolean; error?: string };
type CandidateText = { original: string; translation?: string; romanization?: string; script?: string; translation_script?: string };
type CandidateDiagnostic = { error: string; fields: { name: string; text: string; truncated?: boolean }[]; instrumental?: boolean; uncollected?: boolean };
type CandidateChoice = { token: string; candidate: { index: number }; instrumental?: boolean };
type InstrumentalChoice = { token: string; candidates: { index: number }[] };

function candidateDuration(value: number) {
  const seconds = Math.round(value);
  return seconds > 0 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "—";
}

export function LyricsPicker({ source, notify, close, saved, previous, next, onBusyChange, standalone = false, returnFocusID = `track-lyrics-trigger-${source.id}`, panelID = `track-lyrics-${source.id}` }: { source: Source; notify: Notice; close: () => void | Promise<unknown>; saved: (lyrics: LyricsStatus, advance: boolean) => void; previous?: () => void; next?: () => void; onBusyChange: (busy: boolean) => void; standalone?: boolean; returnFocusID?: string; panelID?: string }) {
  const { t, errorMessage, locale } = useI18n();
  const options = useResource<LyricsResponse>("/lyrics");
  const providers = useMemo(() => options.data?.options.providers ?? [...defaultOnlineProviders], [options.data?.options.providers]);
  const searchController = useRef<AbortController | null>(null);
  const previewController = useRef<AbortController | null>(null);
  const autoSelect = useRef(true);
  const [query, setQuery] = useState(`${source.title} ${source.artist}`.trim());
  const [groups, setGroups] = useState<CandidateGroup[]>([]);
  const [instrumental, setInstrumental] = useState<InstrumentalChoice>();
  const [selected, setSelected] = useState<CandidateChoice>();
  const [preview, setPreview] = useState<CandidateText>();
  const [diagnostic, setDiagnostic] = useState<CandidateDiagnostic>();
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [manualPreview, setManualPreview] = useState(false);
  const previewPane = useRevealPreview<HTMLDivElement>(!standalone && manualPreview && (preview || diagnostic || previewError));
  const [translation, setTranslation] = useState(false);
  const [romanization, setRomanization] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedSelection, setSavedSelection] = useState(false);
  const [providerFilter, setProviderFilter] = useState("all");
  const [restoring, setRestoring] = useState(true);
  const [restoreError, setRestoreError] = useState("");
  const [restoreVersion, setRestoreVersion] = useState(0);
  const base = `/library/${source.id}/lyrics`;
  useEffect(() => {
    const controller = new AbortController();
    void api<{ query: string; groups: CandidateGroup[]; instrumental?: InstrumentalChoice }>(`${base}/candidates`, "GET", undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) { setQuery(result.query); setGroups(result.groups.map(group => ({ ...group, loading: false }))); setInstrumental(result.instrumental); }
    }).catch((err: Error) => { if (!controller.signal.aborted) setRestoreError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setRestoring(false); });
    return () => { controller.abort(); searchController.current?.abort(); previewController.current?.abort(); };
  }, [base, restoreVersion]);
  function reloadCandidates() {
    searchController.current?.abort(); previewController.current?.abort();
    autoSelect.current = true;
    setSelected(undefined); setPreview(undefined); setDiagnostic(undefined); setPreviewing(false); setPreviewError("");
    setSavedSelection(false); setRestoreError(""); setRestoring(true);
    setRestoreVersion(value => value + 1);
  }
  useEffect(() => {
    if (!saving) return;
    const protect = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", protect);
    return () => window.removeEventListener("beforeunload", protect);
  }, [saving]);
  async function search(refresh = false) {
    if (!options.data || !providers.length) return;
    searchController.current?.abort(); previewController.current?.abort();
    autoSelect.current = true;
    const controller = new AbortController(); searchController.current = controller;
    setSelected(undefined); setPreview(undefined); setDiagnostic(undefined); setPreviewError(""); setPreviewing(false); setSavedSelection(false);
    setRestoreError("");
    setGroups(providers.map(provider => ({ provider, candidates: [], loading: true })));
    await Promise.allSettled(providers.map(async provider => {
      try {
        const result = await api<CandidateGroup>(`${base}/candidates`, "POST", { provider, query, refresh }, controller.signal);
        if (!controller.signal.aborted) setGroups(old => old.map(group => group.provider === provider ? { ...result, provider, loading: false } : group));
      } catch (err) {
        if (!controller.signal.aborted) setGroups(old => old.map(group => group.provider === provider ? { provider, candidates: [], loading: false, error: (err as Error).message } : group));
      }
    }));
  }
  function cancelSearch() {
    autoSelect.current = false;
    searchController.current?.abort();
    setGroups(old => old.map(group => ({ ...group, loading: false })));
  }
  const choose = useCallback(async (choice: CandidateChoice, manual = false) => {
    autoSelect.current = false;
    setManualPreview(manual);
    previewController.current?.abort();
    const controller = new AbortController(); previewController.current = controller;
    setSavedSelection(false); setSelected(choice); setPreview(undefined); setDiagnostic(undefined); setPreviewing(true); setPreviewError(""); setTranslation(false); setRomanization(false);
    try {
      if (choice.instrumental) {
        // Local choices must work after a save, token expiry or repeated searches.
        // Capture the current target again; publication still checks for conflicts.
        const result = await api<{ instrumental: InstrumentalChoice }>(`${base}/candidates`, "GET", undefined, controller.signal);
        if (controller.signal.aborted) return;
        setInstrumental(result.instrumental);
        choice = { token: result.instrumental.token, candidate: result.instrumental.candidates[0], instrumental: true };
        setSelected(choice);
      }
      const result = await api<CandidateText & { diagnostic?: CandidateDiagnostic }>(`${base}/preview`, "POST", { token: choice.token, index: choice.candidate.index }, controller.signal);
      if (!controller.signal.aborted) {
        if (result.diagnostic) {
          setDiagnostic(result.diagnostic);
          return;
        }
        setPreview(result);
        setGroups(old => old.map(group => ({ ...group, candidates: group.candidates.map(candidate => group.token === choice.token && candidate.index === choice.candidate.index ? { ...candidate, script: result.script || "unknown", translation_script: result.translation_script } : candidate) })));
      }
    } catch (err) { if (!controller.signal.aborted) setPreviewError((err as Error).message); }
    finally { if (!controller.signal.aborted) setPreviewing(false); }
  }, [base]);
  async function save(advance = false) {
    if (!selected || !preview) return;
    setPreviewError(""); setSaving(true); onBusyChange(true);
    try {
      const lyrics = await api<LyricsStatus>(base, "PUT", { token: selected.token, index: selected.candidate.index, translation, romanization });
      // Every old choice captured the LRC before this write. New selections
      // need a fresh search/target instead of presenting stale save tokens.
      searchController.current?.abort(); setGroups([]);
      notify("lyrics.saved"); setSavedSelection(true); saved(lyrics, advance);
    } catch (err) { setPreviewError((err as Error).message); }
    finally { setSaving(false); onBusyChange(false); }
  }
  const loading = groups.some(group => group.loading);
  const choices = useMemo(() => groups.filter(group => providers.includes(group.provider)).flatMap(group => group.candidates.map(candidate => ({ token: group.token, candidate })))
    .sort((a, b) => (b.candidate.match_score || 0) - (a.candidate.match_score || 0) || providers.indexOf(a.candidate.provider) - providers.indexOf(b.candidate.provider) || Number(b.candidate.script === "simplified") - Number(a.candidate.script === "simplified") || Number(b.candidate.translation_script === "simplified") - Number(a.candidate.translation_script === "simplified")), [groups, providers]);
  const minScore = options.data?.options.min_score ?? 96;
  const recommended = options.data && choices.find(({ token, candidate }) => token && (candidate.identity_match ?? candidate.high_confidence) && candidate.duration > 0 && (candidate.duration_delta !== undefined ? candidate.duration_delta <= 10 : candidate.high_confidence) && candidate.match_score >= minScore);
  useEffect(() => {
    if (autoSelect.current && !restoring && !loading && !selected && recommended?.token) void choose({ token: recommended.token, candidate: recommended.candidate });
  }, [restoring, loading, selected, recommended, choose]);
  return <InlineDetails id={panelID} returnFocusID={returnFocusID} className="lyrics-picker" title={t("lyrics.choose")} subtitle={`${source.title} · ${source.artist}${source.duration ? ` · ${t("lyrics.targetDuration", { seconds: source.duration })}` : ""}`} close={close} closeLabel={t("lyrics.close")} busy={saving} actions={<><Button type="button" variant="ghost" size="icon" aria-label={t("library.previousTrack")} title={t("library.previousTrack")} disabled={saving || !previous} onClick={previous}><ChevronLeft size={17} /></Button><Button type="button" variant="ghost" size="icon" aria-label={t("library.nextTrack")} title={t("library.nextTrack")} disabled={saving || !next} onClick={next}><ChevronRight size={17} /></Button></>}>
    <div className="lyrics-picker-results"><div className="lyrics-search-pane">

    <ResourceWarning error={options.error} retry={options.retry} />
    {restoring && <p role="status">{t("lyrics.restoring")}</p>}
    {restoreError && <div role="alert"><p>{errorMessage(restoreError)}</p><Button type="button" variant="outline" size="sm" onClick={reloadCandidates}>{t("app.retry")}</Button></div>}
    {options.data && !providers.length && <p>{t("lyrics.noSources")} <a href="/settings?section=lyrics">{t("lyrics.settings")}</a></p>}
    <form className="lyrics-query" onSubmit={event => { event.preventDefault(); if (standalone) event.currentTarget.querySelector("input")?.blur(); void search(); }}>
      <label><span>{t("lyrics.query")}</span><input maxLength={500} value={query} disabled={saving || restoring} onChange={event => setQuery(event.target.value)} /></label>
      <Button type="submit" variant="outline" disabled={!options.data || !providers.length || saving || restoring || loading || !query.trim()}><Search size={15} />{t("lyrics.findCandidates")}</Button>
      {loading && <Button type="button" variant="ghost" onClick={cancelSearch}>{t("lyrics.cancelSearch")}</Button>}
    </form>
    <CandidateAudition source={source} />
    <details className="lyrics-guidance" open={groups.some(group => !!group.error) || undefined}><summary>{t("lyrics.recommendationInfo")}</summary><p>{t("lyrics.recommendationHint")}</p><p>{t("lyrics.cacheHint")}</p>
      <Button type="button" variant="ghost" disabled={!options.data || !providers.length || saving || restoring || loading || !query.trim()} onClick={() => void search(true)}>{t("lyrics.forceSearch")}</Button>
      {!standalone && <Button asChild type="button" variant="ghost" size="sm"><a href={saving ? undefined : (() => { const params = new URLSearchParams(location.search); params.set("lyrics_track", String(source.id)); return `/library?${params}`; })()} target="_blank" rel="noopener" aria-disabled={saving || undefined}><ExternalLink size={15} />{t("lyrics.chooseNewTab")}</a></Button>}
      <div className="lyrics-provider-status" aria-label={t("lyrics.providerStatus")}>{groups.filter(group => providers.includes(group.provider)).map(group => <fieldset key={group.provider} disabled={saving}><legend>{t(`lyrics.name.${group.provider}`)}{group.provider === providers[0] && <> <span className="provider-priority">{t("lyrics.preferredSource")}</span></>}</legend>{group.cached && <small>{t("lyrics.cached")}{group.searched ? <> · {new Date(group.searched * 1000).toLocaleString(locale)}</> : null}</small>}{group.loading && <p role="status">{t("app.loading")}</p>}{group.error && <p role="alert">{errorMessage(group.error)}</p>}{!group.loading && !group.error && group.candidates.length === 0 && <p>{t("lyrics.noCandidates")}</p>}</fieldset>)}</div></details>
    </div>
    <div className="lyrics-candidate-groups">
    {instrumental && <div className="lyrics-candidate-row"><label className="lyrics-candidate lyrics-instrumental" data-selected={!!selected?.instrumental}>
      <input type="radio" name={`lyrics-candidate-${source.id}`} aria-label={t("lyrics.chooseInstrumental")} disabled={saving || restoring || !instrumental?.token} checked={!!selected?.instrumental} onChange={() => instrumental && instrumental.candidates[0] && void choose({ token: instrumental.token, candidate: instrumental.candidates[0], instrumental: true }, true)} />
      <Music2 size={18} aria-hidden="true" /><span><strong>{t("lyrics.instrumental")}</strong></span>
    </label><InfoHint label={t("lyrics.chooseInstrumental")}>{t("lyrics.instrumentalHint")}</InfoHint></div>}
    <label className="candidate-source-filter"><span>{t("lyrics.sourceFilter")}</span><select value={providerFilter} disabled={saving} onChange={event => setProviderFilter(event.target.value)}><option value="all">{t("lyrics.allCandidates")}</option>{providers.map(provider => <option key={provider} value={provider}>{t(`lyrics.name.${provider}`)}</option>)}</select></label>{choices.filter(choice => providerFilter === "all" || choice.candidate.provider === providerFilter).map(({ token, candidate }) => <div className="lyrics-candidate-row" key={`${token}:${candidate.index}`}><label className="lyrics-candidate" data-recommended={recommended?.token === token && recommended?.candidate.index === candidate.index} data-selected={selected?.token === token && selected?.candidate.index === candidate.index}>
      <input type="radio" name={`lyrics-candidate-${source.id}`} aria-label={t("lyrics.previewCandidate", { title: candidate.title, artist: candidate.artist, provider: t(`lyrics.name.${candidate.provider}`) })} disabled={saving || !token} checked={!!selected && selected.token === token && selected.candidate.index === candidate.index} onChange={() => token && void choose({ token, candidate }, true)} />
      <span><strong dir="auto">{candidate.title}{recommended?.token === token && recommended?.candidate.index === candidate.index && <em className="lyrics-recommended">{t("lyrics.recommended")}</em>}</strong><span dir="auto">{candidate.artist} · {candidate.album || "—"} · {candidateDuration(candidate.duration)}</span><span className="candidate-source">{t(`lyrics.name.${candidate.provider}`)}</span><small className="candidate-confidence" data-high={candidate.high_confidence}>{t(candidate.high_confidence ? "lyrics.matchHigh" : "lyrics.matchReview")}{candidate.match_score !== undefined && <> · {t("lyrics.matchScore", { score: candidate.match_score })}</>}{candidate.duration_delta !== undefined && <> · {t("lyrics.durationDelta", { seconds: Math.round(candidate.duration_delta * 100) / 100 })}</>}</small>{candidate.script === "simplified" && <small className="script-chip">{t("lyrics.simplified")}</small>}{candidate.script === "traditional" && <small className="script-chip">{t("lyrics.traditional")}</small>}{candidate.translation_script === "simplified" && <small className="script-chip">{t("lyrics.simplifiedTranslation")}</small>}</span>
    </label>{(!!candidate.match_reasons?.length || candidate.match_score < minScore) && <InfoHint label={t("lyrics.matchDetails", { title: candidate.title })}>{candidate.match_reasons?.map(reason => <p key={reason}>{t(`lyrics.reason.${reason}`)}</p>)}{candidate.match_score < minScore && <p>{t("lyrics.reason.threshold", { score: minScore })}</p>}</InfoHint>}</div>)}</div>
    <div ref={previewPane} className="lyrics-preview-pane preview-reveal">
    {previewing && <p role="status">{t("lyrics.loadingPreview")}</p>}
    {previewError && <div className="repair-warning" role="alert"><p>{errorMessage(previewError)}</p><Button type="button" variant="ghost" size="sm" disabled={saving} onClick={reloadCandidates}>{t("lyrics.reloadCandidates")}</Button></div>}
    {preview && <section className="lyrics-preview" aria-label={t("lyrics.preview")}>
      <h3>{t(selected?.instrumental ? "lyrics.instrumentalPreview" : "lyrics.preview")}</h3>
      <div className="lyrics-preview-content" tabIndex={0} role="region" aria-label={t("lyrics.previewText")}>
      {!selected?.instrumental && preview.script === "simplified" && <p>{t("lyrics.simplified")}</p>}{!selected?.instrumental && preview.script === "traditional" && <p>{t("lyrics.traditional")}</p>}<pre dir="auto">{preview.original}</pre>
      {preview.translation && <><label className="check-field"><input type="checkbox" checked={translation} disabled={saving} onChange={event => setTranslation(event.target.checked)} /><span>{t("lyrics.includeTranslation")}</span></label>{translation && <pre dir="auto">{preview.translation}</pre>}</>}
      {preview.romanization && <><label className="check-field"><input type="checkbox" checked={romanization} disabled={saving} onChange={event => setRomanization(event.target.checked)} /><span>{t("lyrics.includeRomanization")}</span></label>{romanization && <pre dir="auto">{preview.romanization}</pre>}</>}
      </div>
    </section>}
    {diagnostic && <section className="lyrics-preview lyrics-raw-preview" aria-label={t("lyrics.rawPreview")}>
      <h3>{t("lyrics.rawPreview")}</h3>
      <div className="lyrics-preview-content" tabIndex={0} role="region" aria-label={t("lyrics.rawText")}>
        <p role="alert">{errorMessage(diagnostic.error)}</p><p>{t("lyrics.rawHint")}</p>
        {diagnostic.instrumental && <p>{t("lyrics.rawInstrumental")}</p>}
        {diagnostic.uncollected && <p>{t("lyrics.rawUncollected")}</p>}
        {diagnostic.fields.length === 0 && <p>{t("lyrics.rawEmpty")}</p>}
        {diagnostic.fields.map(field => <div key={field.name}><h4>{field.name}</h4><pre dir="auto">{field.text || t(field.truncated ? "lyrics.rawTruncated" : "lyrics.rawEmpty")}</pre>{field.truncated && field.text && <p>{t("lyrics.rawTruncated")}</p>}</div>)}
      </div>
    </section>}
    {!preview && !diagnostic && !previewing && <div className="lyrics-preview-empty"><FileMusic size={24} /><p>{t("lyrics.selectToPreview")}</p><Button type="button" variant="outline" size="sm" disabled={saving || restoring || loading || !options.data || !providers.length || !query.trim()} onClick={() => { const choice = choices.find(choice => choice.token); if (choice?.token) void choose({ token: choice.token, candidate: choice.candidate }); else void search(); }}>{t(choices.length ? "lyrics.previewFirst" : "lyrics.startSearch")}</Button></div>}
    <div className="lyrics-save">{savedSelection && <p className="saved-feedback" role="status">{t("lyrics.savedNext")}</p>}<div className="lyrics-save-actions"><Button type="button" variant={next ? "outline" : "default"} disabled={saving || savedSelection || !preview || previewing} onClick={() => void save()}>{t(selected?.instrumental ? "lyrics.saveInstrumental" : "lyrics.saveCandidate")}</Button>{next && <Button type="button" disabled={saving || !preview || previewing} onClick={() => savedSelection ? next() : void save(true)}>{t(savedSelection ? "lyrics.next" : "lyrics.saveNext")}<ChevronRight size={15} /></Button>}<InfoHint>{t(selected?.instrumental ? "lyrics.instrumentalSaveHint" : "lyrics.saveHint")}</InfoHint></div></div>
    </div></div>
  </InlineDetails>;
}
