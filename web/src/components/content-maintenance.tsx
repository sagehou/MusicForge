import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImagePlus, PencilLine, Search } from "lucide-react";
import { useI18n } from "../i18n";
import type { LyricsStatus, Source } from "../types";
import { ArtworkEditor } from "./artwork-editor";
import { InlineDetails } from "./inline-details";
import { LyricsEditor } from "./lyrics-editor";
import { LyricsPicker, lyricsMatchState } from "./lyrics";
import { isComposing, radioGroupKeys } from "../lib/utils";
import { useConfirm } from "./confirm";
import { Button } from "./ui/button";
import type { Notice } from "./resource";
import { InfoHint } from "./info-hint";

export function ContentMaintenance({ kind, sources, notify, refresh, onBusyChange, onDirtyChange, busy, openEditor }: {
  kind: "lyrics" | "covers"; sources: Source[]; notify: Notice; refresh: (saved?: { id: number; lyrics: LyricsStatus }) => void;
  onBusyChange: (busy: boolean) => void; onDirtyChange: (dirty: boolean) => void; busy: boolean; openEditor: (confirmed?: boolean) => boolean | Promise<boolean>;
}) {
  const { t, number } = useI18n();
  const confirm = useConfirm();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<{ source: Source; action: "search" | "edit" | "cover"; trigger: string }>();
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  const savedFocus = useRef<{ id?: string; top?: number }>(null);
  const headingID = `maintenance-${kind}-heading`;
  useLayoutEffect(() => {
    if (editor || busy || !savedFocus.current) return;
    const { id, top } = savedFocus.current;
    savedFocus.current = null;
    const trigger = id ? document.getElementById(id) : null;
    const target = trigger?.getClientRects().length ? trigger : document.getElementById(headingID);
    if (!target?.getClientRects().length) return;
    target.focus({ preventScroll: true });
    if (target === trigger && top !== undefined) {
      window.scrollBy({ top: target.getBoundingClientRect().top - top, behavior: "instant" });
    } else target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  }, [busy, editor, headingID]);
  const albums = new Map<string, Source>();
  if (kind === "covers") for (const source of sources) {
    if (!source.present && !source.output_present) continue;
    const directory = source.path.split("/").slice(0, -1).join("/");
    const current = albums.get(directory);
    if (!current || !current.artwork_url && source.artwork_url) albums.set(directory, source);
  }
  const available = kind === "lyrics" ? sources.filter(source => source.output_present && source.output) : [...albums.values()];
  const missing = (source: Source) => kind === "lyrics" ? !["ready", "instrumental"].includes(lyricsMatchState(source) || "unchecked") : !source.artwork_url;
  const matching = available.filter(source => `${source.title} ${source.artist} ${source.album} ${source.path}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (all || missing(source) || editor?.source.id === source.id));
  const offset = Math.min(page * 20, Math.max(0, Math.floor((matching.length - 1) / 20) * 20));
  const shown = matching.slice(offset, offset + 20);
  async function open(source: Source, action: "search" | "edit" | "cover", trigger: string) {
    if (busy) return;
    if (dirty && !await confirm({ message: "app.unsavedConfirm", tone: "danger", confirm: "settings.discard" })) return;
    if (!openEditor()) return;
    setDirty(false); setEditor({ source, action, trigger });
  }
  async function close(confirmed = false) {
    if (busy) return;
    if (!confirmed && dirty && !await confirm({ message: "app.unsavedConfirm", tone: "danger", confirm: "settings.discard" })) return;
    setDirty(false);
    const trigger = editor?.trigger;
    setEditor(undefined);
    requestAnimationFrame(() => {
      const target = trigger ? document.getElementById(trigger) : null;
      (target?.getClientRects().length ? target : document.getElementById(headingID))?.focus({ preventScroll: true });
    });
  }
  function saveLyrics(source: Source, lyrics: LyricsStatus) {
    setDirty(false);
    const index = matching.findIndex(item => item.id === source.id);
    const neighbor = all ? source : matching[index + 1] ?? matching[index - 1];
    const origin = document.getElementById(`maintenance-search-${source.id}`)?.getBoundingClientRect();
    savedFocus.current = {
      id: neighbor && `maintenance-search-${neighbor.id}`,
      top: origin && origin.top >= 0 && origin.bottom <= window.innerHeight ? origin.top : undefined,
    };
    refresh({ id: source.id, lyrics });
    setEditor(undefined);
  }
  return <section className="content-maintenance" aria-labelledby={headingID}>
    <div className="section-heading"><h3 id={headingID} tabIndex={-1}>{t(kind === "lyrics" ? "workbench.lyricsList" : "workbench.coversList")}</h3><InfoHint>{t(kind === "lyrics" ? "workbench.lyricsHint" : "workbench.coversHint")}</InfoHint></div>
    <div className="content-maintenance-filters">
      <label className="field"><span>{t(kind === "lyrics" ? "workbench.findTrack" : "workbench.findAlbum")}</span><input type="search" value={query} disabled={busy || !!editor} onChange={event => { if (isComposing(event)) return; setQuery(event.target.value); setPage(0); }} onCompositionEnd={event => setQuery(event.currentTarget.value)} /></label>
      <div className="segmented" role="radiogroup" aria-label={t("workbench.listScope")} onKeyDown={radioGroupKeys}><button type="button" role="radio" aria-checked={!all} tabIndex={!all ? 0 : -1} disabled={busy || !!editor} onClick={() => { setAll(false); setPage(0); }}>{t("workbench.pending")} <span>{number(available.filter(missing).length)}</span></button><button type="button" role="radio" aria-checked={all} tabIndex={all ? 0 : -1} disabled={busy || !!editor} onClick={() => { setAll(true); setPage(0); }}>{t("workbench.showAll")} <span>{number(available.length)}</span></button></div>
    </div>
    {!matching.length ? <div className="content-maintenance-empty"><p>{t(!available.length ? kind === "lyrics" ? "workbench.noLyricsTracks" : "workbench.noAlbums" : query ? "library.noMatch" : "workbench.nothingPending")}</p>{available.length ? <Button variant="outline" size="sm" onClick={() => { setQuery(""); setAll(true); }}>{t("workbench.showAll")}</Button> : <Button asChild variant="outline" size="sm"><a href="/library">{t("app.browse")}</a></Button>}</div> : <ul className="content-maintenance-list" role="list">{shown.map(source => {
      const searchID = `maintenance-search-${source.id}`, editID = `maintenance-edit-${source.id}`, coverID = `maintenance-cover-${source.id}`;
      const editing = editor?.source.id === source.id;
      return <li key={source.id}><div className="content-maintenance-row">
        {kind === "covers" && <span className="content-maintenance-cover">{source.artwork_url ? <img src={source.artwork_url} width={56} height={56} alt="" loading="lazy" /> : <ImagePlus size={24} aria-hidden="true" />}</span>}
        <div className="content-maintenance-identity"><strong id={`maintenance-identity-${kind}-${source.id}`} dir="auto">{(kind === "lyrics" ? source.title : source.album) || source.path}</strong><small dir="auto">{source.artist || t("library.unknownArtist")}{kind === "lyrics" && source.album && ` · ${source.album}`}</small>{kind === "covers" && <code>{source.path.split("/").slice(0, -1).join("/") || "."}</code>}</div>
        <span className="content-maintenance-state" data-pending={missing(source)}>{kind === "lyrics" ? t(`lyrics.state.${lyricsMatchState(source) || "unchecked"}`) : t(source.artwork_url ? "workbench.coverReady" : "workbench.coverMissing")}</span>
        <div className="actions">{kind === "lyrics" ? <>
          <Button id={searchID} aria-describedby={`maintenance-identity-${kind}-${source.id}`} size="sm" variant="ghost" disabled={busy} aria-expanded={editing && editor.action === "search"} aria-controls={editing && editor.action === "search" ? `maintenance-picker-${source.id}` : undefined} onClick={() => open(source, "search", searchID)}><Search size={14} />{t("workbench.searchLyrics")}</Button>
          <Button id={editID} aria-describedby={`maintenance-identity-${kind}-${source.id}`} size="sm" variant="ghost" disabled={busy} aria-expanded={editing && editor.action === "edit"} aria-controls={editing && editor.action === "edit" ? `maintenance-lyrics-editor-${source.id}` : undefined} onClick={() => open(source, "edit", editID)}><PencilLine size={14} />{t(source.lyrics?.state === "ready" ? "lyricsEdit.open" : "workbench.addLyrics")}</Button>
        </> : <Button id={coverID} aria-describedby={`maintenance-identity-${kind}-${source.id}`} size="sm" variant="outline" disabled={busy} aria-expanded={editing} aria-controls={editing ? `maintenance-artwork-${source.id}` : undefined} onClick={() => open(source, "cover", coverID)}><ImagePlus size={14} />{t(source.artwork_url ? "workbench.changeCover" : "workbench.addCover")}</Button>}</div>
      </div>{editing && editor && <Fragment key={`${source.id}:${editor.action}`}>
        {editor.action === "search" && <LyricsPicker panelID={`maintenance-picker-${source.id}`} returnFocusID={editor.trigger} source={editor.source} notify={notify} close={close} saved={lyrics => saveLyrics(source, lyrics)} onBusyChange={onBusyChange} />}
        {editor.action === "edit" && <InlineDetails id={`maintenance-lyrics-editor-${source.id}`} title={t("workbench.manualLyrics")} subtitle={source.title || source.path} returnFocusID={editor.trigger} close={close} busy={busy} actions={<InfoHint>{t("lyricsEdit.hint")}</InfoHint>}><LyricsEditor embedded id={source.id} position={0} audition={() => {}} canAudition={false} preview={() => {}} onBusyChange={onBusyChange} onDirtyChange={setDirty} close={close} saved={() => { setDirty(false); refresh(); notify("lyrics.saved"); close(true); }} /></InlineDetails>}
        {editor.action === "cover" && <ArtworkEditor panelID={`maintenance-artwork-${source.id}`} source={editor.source} saved={refresh} close={close} returnFocusID={editor.trigger} onBusyChange={onBusyChange} onDirtyChange={setDirty} />}
      </Fragment>}</li>;
    })}</ul>}
    {matching.length > 20 && <div className="pagination"><span>{t("library.pagination", { start: offset + 1, end: Math.min(offset + 20, matching.length), total: matching.length })}</span><Button size="icon" variant="ghost" disabled={busy || !!editor || offset === 0} aria-label={t(kind === "lyrics" ? "workbench.previousLyrics" : "workbench.previousCovers")} onClick={() => setPage(Math.max(0, page - 1))}><ChevronLeft size={16} /></Button><Button size="icon" variant="ghost" disabled={busy || !!editor || offset + 20 >= matching.length} aria-label={t(kind === "lyrics" ? "workbench.nextLyrics" : "workbench.nextCovers")} onClick={() => setPage(Math.floor(offset / 20) + 1)}><ChevronRight size={16} /></Button></div>}
  </section>;
}
