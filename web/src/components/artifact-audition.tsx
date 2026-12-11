import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, RotateCcw, Pencil } from "lucide-react";
import { api } from "../api";
import { useI18n } from "../i18n";
import { activeLyric, audioTime, lyricsTimeline } from "../lyrics-timeline";
import type { Source } from "../types";
import { InlineDetails } from "./inline-details";
import { Button } from "./ui/button";
import { useConfirm } from "./confirm";
import { LyricsEditor } from "./lyrics-editor";

type Audition = { audio_url: string; format: string; size: number; lyrics: string; lyrics_state: "ready" | "missing" | "unavailable" };

export function CandidateAudition({ source }: { source: Source }) {
  const { t, errorMessage } = useI18n();
  const audio = useRef<HTMLAudioElement>(null);
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Audition>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open) { audio.current?.pause(); return; }
    if (data) return;
    const controller = new AbortController();
    setError("");
    void api<Audition>(`/library/${source.id}/audition`, "GET", undefined, controller.signal)
      .then(value => { if (!controller.signal.aborted) setData(value); })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [source.id, open, attempt, data]);
  useEffect(() => {
    const element = audio.current;
    const stop = () => element?.pause();
    const session = (event: Event) => { if (!(event as CustomEvent<{ authenticated: boolean }>).detail.authenticated) stop(); };
    window.addEventListener("session-expired", stop);
    window.addEventListener("session-updated", session);
    return () => {
      window.removeEventListener("session-expired", stop);
      window.removeEventListener("session-updated", session);
      element?.pause(); element?.removeAttribute("src"); element?.load();
    };
  }, [data]);
  return <details className="candidate-audition" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Play size={14} aria-hidden="true" />{t("audition.title")}</summary>
    {open && !data && !error && <p role="status">{t("audition.loading")}</p>}
    {data && <audio ref={audio} src={data.audio_url} controls preload="metadata" playsInline aria-label={t("audition.title")} onError={() => setError(t("audition.failed"))} />}
    {error && <div className="audition-error" role="alert"><p>{errorMessage(error)}</p><Button type="button" size="sm" variant="outline" onClick={() => { setData(undefined); setAttempt(value => value + 1); }}>{t("audition.reload")}</Button></div>}
    {source.possibly_damaged && <p className="audition-warning">{t("audition.damaged")}</p>}
  </details>;
}

export function ArtifactAudition({ source, close, editLyrics = false, onBusyChange, onDirtyChange }: { source: Source; close: () => void | Promise<unknown>; editLyrics?: boolean; onBusyChange: (busy: boolean) => void; onDirtyChange: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { onBusyChange(busy); return () => onBusyChange(false); }, [busy, onBusyChange]);
  return <InlineDetails id={`audition-${source.id}`} title={t(editLyrics ? "lyricsEdit.title" : "audition.title")} subtitle={[source.title || source.output.split("/").pop(), source.artist].filter(Boolean).join(" · ")} close={close} returnFocusID={`${editLyrics ? "lyrics-edit" : "audition"}-trigger-${source.id}`} className="artifact-audition" busy={busy}>
    <LoadAudition key={attempt} busy={busy} onBusyChange={setBusy} onDirtyChange={onDirtyChange} source={source} editLyrics={editLyrics} reload={() => setAttempt(value => value + 1)} />
  </InlineDetails>;
}

function LoadAudition({ source, reload, editLyrics, busy, onBusyChange, onDirtyChange }: { source: Source; reload: () => void; editLyrics: boolean; busy: boolean; onBusyChange: (busy: boolean) => void; onDirtyChange: (dirty: boolean) => void }) {
  const { t, errorMessage } = useI18n();
  const [data, setData] = useState<Audition>();
  const [error, setError] = useState<Error>();
  useEffect(() => {
    const controller = new AbortController();
    void api<Audition>(`/library/${source.id}/audition`, "GET", undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err); });
    return () => controller.abort();
  }, [source.id]);
  if (error) return <div className="audition-error" role="alert"><p>{errorMessage(error.message)}</p><Button size="sm" variant="outline" onClick={reload}><RotateCcw size={14} />{t("audition.reload")}</Button></div>;
  if (!data) return <p className="audition-loading" role="status"><Loader2 size={16} className="animate-spin" />{t("audition.loading")}</p>;
  return <AudioPreview data={data} source={source} reload={reload} editLyrics={editLyrics} busy={busy} onBusyChange={onBusyChange} onDirtyChange={onDirtyChange} />;
}

function AudioPreview({ data, source, reload, editLyrics, busy, onBusyChange, onDirtyChange }: { data: Audition; source: Source; reload: () => void; editLyrics: boolean; busy: boolean; onBusyChange: (busy: boolean) => void; onDirtyChange: (dirty: boolean) => void }) {
  const { t } = useI18n();
  const confirm = useConfirm();
  const audio = useRef<HTMLAudioElement>(null);
  const lyrics = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [follow, setFollow] = useState(true);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [editing, setEditing] = useState(editLyrics);
  const [lyricsDirty, setLyricsDirty] = useState(false);
  useEffect(() => {
    onDirtyChange(lyricsDirty);
    return () => onDirtyChange(false);
  }, [lyricsDirty, onDirtyChange]);
  const [savedLyrics, setSavedLyrics] = useState(data.lyrics);
  const [previewLyrics, setPreviewLyrics] = useState(data.lyrics);
  const cues = useMemo(() => lyricsTimeline(editing ? previewLyrics : savedLyrics), [editing, previewLyrics, savedLyrics]);
  const current = activeLyric(cues, position);
  useEffect(() => {
    mounted.current = true;
    const element = audio.current;
    const frame = requestAnimationFrame(() => element?.closest(".artifact-audition")?.scrollIntoView({ block: "nearest" }));
    const stop = () => element?.pause();
    const session = (event: Event) => { if (!(event as CustomEvent<{ authenticated: boolean }>).detail.authenticated) stop(); };
    window.addEventListener("session-updated", session);
    window.addEventListener("session-expired", stop);
    return () => {
      mounted.current = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("session-updated", session);
      window.removeEventListener("session-expired", stop);
      element?.pause();
      element?.removeAttribute("src");
      element?.load();
    };
  }, []);
  useEffect(() => {
    const container = lyrics.current;
    const line = container?.querySelector<HTMLElement>('[aria-current="true"]');
    if (follow && container && line) {
      container.scrollTo({ top: line.offsetTop - Math.max(0, (container.clientHeight - line.clientHeight) / 2), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches || !playing ? "auto" : "smooth" });
    }
  }, [current, follow, playing]);
  async function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) { element.pause(); return; }
    setBlocked(false);
    setFollow(true);
    try { await element.play(); }
    catch (err) {
      if (!mounted.current || err instanceof DOMException && err.name === "AbortError") return;
      setLoading(false);
      if (err instanceof DOMException && err.name === "NotAllowedError") setBlocked(true);
      else setFailed(true);
    }
  }
  function updateDuration() {
    const seconds = audio.current?.duration;
    setDuration(seconds && Number.isFinite(seconds) && seconds > 0 ? seconds : 0);
  }
  function seekTo(time: number) {
    const element = audio.current;
    if (!element || !duration || failed) return;
    const seconds = Math.min(Math.max(time, 0), duration);
    element.currentTime = seconds;
    setPosition(seconds);
    setFollow(true);
  }
  async function toggleEditor() {
    if (editing && lyricsDirty && !await confirm({ message: "app.unsavedConfirm", tone: "danger", confirm: "settings.discard" })) return;
    if (editing) setLyricsDirty(false);
    setPreviewLyrics(savedLyrics); setEditing(value => !value);
  }
  return <div className="audition-body" data-editing={editing}>
    <audio ref={audio} src={data.audio_url} preload="metadata" playsInline onLoadedMetadata={updateDuration} onDurationChange={updateDuration} onTimeUpdate={() => setPosition(audio.current?.currentTime || 0)} onPlay={() => setPlaying(true)} onPlaying={() => { setPlaying(true); setLoading(false); }} onPause={() => { setPlaying(false); setLoading(false); }} onWaiting={() => setLoading(true)} onCanPlay={() => setLoading(false)} onSeeked={() => { setPosition(audio.current?.currentTime || 0); setLoading(false); }} onEnded={() => { setPlaying(false); setLoading(false); }} onError={() => { audio.current?.pause(); setFailed(true); setPlaying(false); setLoading(false); }} />
    <div className="audition-playback">
      <div className="audition-controls" role="group" aria-label={t("audition.controls")}>
        <Button size="icon" aria-label={t(playing ? "audition.pause" : "audition.play")} title={t(playing ? "audition.pause" : "audition.play")} disabled={failed} onClick={() => void toggle()}>{loading ? <Loader2 size={18} className="animate-spin" /> : playing ? <Pause size={18} /> : <Play size={18} />}</Button>
        <span className="audition-time">{audioTime(position)}</span>
        <input type="range" min={0} max={duration || 1} step={0.01} value={Math.min(position, duration || 0)} disabled={!duration || failed} aria-label={t("audition.seek")} aria-valuetext={`${audioTime(position)} / ${audioTime(duration)}`} onChange={event => seekTo(Number(event.target.value))} />
        <span className="audition-time">{duration ? audioTime(duration) : "—"}</span><span className="audition-format">{data.format.slice(1).toUpperCase()}</span>
      </div>
      {source.possibly_damaged && <p className="audition-warning">{t("audition.damaged")}</p>}
      {!source.possibly_damaged && !["ready", "expired"].includes(source.status) && <p className="audition-note">{t("audition.existing")}</p>}
      {failed ? <div className="audition-error" role="alert"><p>{t("audition.failed")}</p><Button size="sm" variant="outline" onClick={reload}><RotateCcw size={14} />{t("audition.reload")}</Button></div> : blocked && <p role="status" className="audition-note">{t("audition.blocked")}</p>}
    </div>
    <div className="audition-transcript">
      {editing && <LyricsEditor onBusyChange={onBusyChange} onDirtyChange={setLyricsDirty} id={source.id} position={position} canAudition={duration > 0 && !failed} audition={time => { seekTo(time); if (audio.current?.paused) void toggle(); }} preview={setPreviewLyrics} saved={text => { setSavedLyrics(text); setLyricsDirty(false); setEditing(false);  }} close={toggleEditor} />}
      <div className="audition-lyrics-heading"><span>{t("audition.outputLyrics")}{cues.length > 0 && <small>{t("audition.seekHint")}</small>}</span><div className="actions">{cues.length > 0 && <Button size="sm" variant="ghost" aria-pressed={follow} onClick={() => setFollow(value => !value)}>{t("audition.follow")}</Button>}<Button size="sm" variant="outline" aria-expanded={editing} disabled={busy} onClick={() => void toggleEditor()}><Pencil size={14} />{t("lyricsEdit.title")}</Button></div></div>
      <div className="audition-lyrics" ref={lyrics} role="region" aria-label={t("audition.outputLyrics")} tabIndex={0}>
        {cues.length ? cues.map((cue, index) => <button type="button" key={cue.time} className="audition-line" aria-current={current === index ? "true" : undefined} disabled={!duration || failed || cue.time > duration} aria-label={t("audition.seekLyric", { time: audioTime(cue.time), text: cue.text || "♪" })} onClick={() => seekTo(cue.time)}><time>{audioTime(cue.time)}</time><span dir="auto">{cue.text || "♪"}</span></button>) : <p className="audition-empty">{t(data.lyrics_state === "unavailable" ? "audition.lyricsUnavailable" : "audition.noLyrics")}</p>}
      </div>
    </div>
  </div>;
}
