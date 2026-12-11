import { routeLibrary } from "./library-fixture";
import { selectLibraryPage, openLibraryOptions, openLyricsMaintenance, setPreference } from "./preferences";
import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Source } from "../src/types";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/maintenance/progress", route => route.fulfill({ json: { reports: [], cooldowns: [] } }));
});

const me = { initialized: true, authenticated: true, username: "admin", method: "local", csrf: "test", oidc: false, version: "test" };
const settings = { enabled: true, source: "/music/source", output: "/music/output", encoding: { codec: "opus", mode: "vbr", bitrate: 192, quality: 2 }, concurrency: 1, scan_minutes: 60, lidarr_prefix: "", nav_url: "", nav_user: "", nav_library: 1, oidc_issuer: "", oidc_client_id: "" };
const sources: Source[] = [
  { id: 1, path: "River Ensemble/Night Studies/01.flac", artist: "River Ensemble", album: "Night Studies", title: "First Light", track: 1, disc: 1, duration: 201, artwork_url: "/api/library/1/artwork?v=night", present: true, output: "River Ensemble/Night Studies/01.opus", output_present: true, status: "ready", error: "", size: 100, metadata: {} },
  { id: 2, path: "River Ensemble/Night Studies/Disc 2/01.flac", artist: "River Ensemble", album: "Night Studies", title: "Second Light", track: 1, disc: 2, duration: 183, artwork_url: "/api/library/2/artwork?v=night", present: true, output: "", output_present: false, status: "unverified", error: "", size: 100, metadata: {} },
  { id: 3, path: "River Ensemble/Field Notes/01.mp3", artist: "River Ensemble", album: "Field Notes", title: "Coast Road", track: 1, disc: 1, duration: 175, artwork_url: "/api/library/3/artwork?v=field", present: true, output: "", output_present: false, status: "failed", error: "Synthetic test diagnostic", size: 100, metadata: {} },
  { id: 4, path: "Alma/Morning Set/01.flac", artist: "Alma", album: "Morning Set", title: "Morning Set", track: 1, disc: 1, duration: 220, present: true, output: "Alma/Morning Set/01.opus", output_present: true, status: "ready", error: "", size: 100, metadata: {} },
];
const collection: Source[] = [...sources, ...Array.from({ length: 64 }, (_, index) => ({
  ...sources[0], id: index + 100, artist: `Ensemble ${index % 8 + 1}`,
  album: index === 0 ? "A Long Album Name / 海岸与夜晚的音乐记录 / Complete Sessions" : `Study ${String(index + 1).padStart(2, "0")}`,
  path: `Ensemble ${index % 8 + 1}/Study ${index + 1}/01.flac`,
  artwork_url: `/api/library/${index + 100}/artwork?v=study-${index}`,
  status: index % 7 === 0 ? "needs_rebuild" : "ready",
}))];

async function mockLibrary(page: Page, library = sources) {
  await page.addInitScript(() => { localStorage.setItem("musicforge.language", "en"); if (!localStorage.getItem("musicforge.theme")) localStorage.setItem("musicforge.theme", "light"); });
  await page.route("**/api/auth/me", route => route.fulfill({ json: me }));
  await routeLibrary(page, route => route.fulfill({ json: library }));
  await page.route("**/api/library/*/artwork?*", async route => {
    const id = Number(new URL(route.request().url()).pathname.split("/")[3]);
    const body = await readFile(resolve(process.env.MUSICFORGE_TEST_ROOT || "../.ci", "artwork", `${id % 4}.png`));
    await route.fulfill({ contentType: "image/png", body });
  });
}

async function expectCoverBadgesFit(page: Page) {
  const badges = page.locator(".library-grid .badge:not(.badge-ready)");
  expect(await badges.count()).toBeGreaterThan(0);
  expect(await badges.evaluateAll(nodes => nodes.flatMap(badge => {
    const group = badge.closest(".library-group")!;
    const cover = group.querySelector(".library-cover-open")!.getBoundingClientRect();
    const checkbox = group.querySelector("input")!.getBoundingClientRect();
    const box = badge.getBoundingClientRect();
    const label = badge.querySelector<HTMLElement>(".badge-label-short")!;
    const fits = box.x >= cover.x && box.right <= cover.right + 1 && box.y >= cover.y && box.bottom <= cover.bottom + 1;
    const separate = box.bottom <= checkbox.y || box.y >= checkbox.bottom || box.right <= checkbox.x || box.x >= checkbox.right;
    const readable = parseFloat(getComputedStyle(label).fontSize) >= 12 && label.scrollWidth <= label.clientWidth + 1 && label.getBoundingClientRect().height <= parseFloat(getComputedStyle(label).lineHeight) + 1;
    return fits && separate && readable ? [] : [{ status: badge.textContent, fits, separate, readable }];
  }))).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/lyrics", route => route.fulfill({ json: { options: { auto_search: false }, report: { state: "idle", total: 0, processed: 0, found: 0, not_found: 0, failed: 0, stopping: false } } }));
});

test("artwork, hierarchy, multi-disc tracks, selection and browser history", async ({ page }) => {
  await mockLibrary(page);
  await page.goto("/library?view=artists");
  const artistCard = page.locator(".library-group").filter({ has: page.getByRole("button", { name: "Browse artist River Ensemble", exact: true }) });
  await expect(artistCard.locator(".cover img")).toHaveCount(2);
  await expect(artistCard.getByText("2 albums", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Browse artist River Ensemble", exact: true }).click();
  await expect(page).toHaveURL(/artist=River/);
  await page.getByRole("button", { name: "Browse album Night Studies", exact: true }).click();
  await expect(page.locator(".album-summary .cover img")).toBeVisible();
  await expect(page.getByRole("table").getByText("Disc 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("table").getByText("Disc 2", { exact: true })).toBeVisible();
  await expect(page.locator(".track-duration").filter({ hasText: /^3:21$/ })).toBeVisible();
  await page.getByLabel("Select First Light", { exact: true }).check();
  await page.getByLabel("Search library", { exact: true }).fill("Light");
  await setPreference(page, "theme", "dark");
  await setPreference(page, "language", "zh-CN");
  await expect(page.getByLabel("搜索音乐库", { exact: true })).toHaveValue("Light");
  await expect(page.getByLabel("选择 First Light", { exact: true })).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("table").getByText("第 2 碟", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "浏览专辑 Night Studies", exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("button", { name: "浏览歌手 River Ensemble", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "浏览歌手 River Ensemble", exact: true }).click();
  await page.getByRole("button", { name: "浏览专辑 Night Studies", exact: true }).click();
  await page.getByRole("link", { name: "音乐库", exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await page.getByRole("radio", { name: /^All artists|^全部歌手/ }).click();
  await expect(page.locator(".album-summary")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "浏览歌手 River Ensemble", exact: true })).toBeVisible();
});

test("all-album and list views, unverified filter, missing images and persisted theme", async ({ page }) => {
  const detailed = sources.map(source => ({ ...source, ...(source.id <= 2 ? { source_audio: { codec: "flac", bit_depth: 24, sample_rate: 96000, channels: 2 } } : {}), ...(source.id === 1 ? { output_size: 5242880, lyrics: { state: "ready" as const, output: source.output, signature: "night", checked: 1 } } : {}) }));
  await mockLibrary(page, detailed);
  await page.goto("/library?view=albums");
  await expect(page.locator(".library-group")).toHaveCount(3);
  await openLibraryOptions(page);
  await page.getByRole("radio", { name: "List view", exact: true }).click();
  await expect(page.locator(".library-groups")).toHaveClass(/library-list/);
  const facts = page.locator(".library-group").filter({ has: page.getByRole("button", { name: "Night Studies", exact: true }) }).locator(".group-facts");
  for (const text of ["2 tracks", "6:24", "24 bit / 96 kHz", "OPUS", "5 MiB", "1 / 1"]) await expect(facts).toContainText(text);
  await openLibraryOptions(page);
  await page.getByLabel("Filter by status", { exact: true }).selectOption("unverified");
  await expect(page.locator(".library-group")).toHaveCount(1);
  await setPreference(page, "theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByLabel("Filter by status", { exact: true })).toHaveValue("unverified");
  await expect(page.locator(".library-group")).toHaveCount(1);
  await openLibraryOptions(page);
  await page.getByLabel("Filter by status", { exact: true }).selectOption("all");
  await page.route("**/api/library/*/artwork?*", route => route.fulfill({ status: 404, json: { error: "artwork not found" } }));
  await page.reload();
  await expect(page.locator(".cover-fallback")).toHaveCount(3);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("album and artist lyrics actions use all playable tracks in their scope, independent of search and pagination", async ({ page }) => {
  const album = Array.from({ length: 64 }, (_, index) => ({ ...sources[0], id: index + 100, title: `Song ${String(index + 1).padStart(2, "0")}`, path: `River Ensemble/Night Studies/${index + 1}.flac`, output: `River Ensemble/Night Studies/${index + 1}.opus`, output_present: index < 63 }));
  const otherAlbum = { ...sources[2], output: "River Ensemble/Field Notes/01.opus", output_present: true };
  await mockLibrary(page, [...album, otherAlbum, sources[3]]);
  const searches: unknown[] = [];
  let running = false;
  await page.route("**/api/lyrics/search", route => { searches.push(route.request().postDataJSON()); return route.fulfill({ status: 202, json: { selected: 63 } }); });
  await page.route("**/api/lyrics", route => route.fulfill({ json: { options: { auto_search: false }, report: { state: running ? "running" : "idle", total: 63, processed: 1, found: 1, not_found: 0, failed: 0, stopping: false } } }));
  await page.goto("/library?view=albums&artist=River+Ensemble&album=River+Ensemble%2FNight+Studies");
  await expect(page.locator(".track-table tbody > tr")).toHaveCount(50);
  await page.getByLabel("Search library", { exact: true }).fill("Song 01");
  await expect(page.locator(".track-table tbody > tr")).toHaveCount(1);
  await expect(page).toHaveURL(/q=Song\+01/);
  await page.reload();
  await expect(page.getByLabel("Search library", { exact: true })).toHaveValue("Song 01");
  await expect(page.getByRole("button", { name: "Fill lyrics for all artifacts", exact: true })).toHaveCount(0);
  await openLyricsMaintenance(page);
  await expect(page.locator(".library-scope-summary")).toContainText("64 tracks");
  await expect(page.locator(".lyrics-library-summary")).toContainText("Album checked 0/63 tracks");
  const pending = page.locator("#workbench-panel-lyrics .content-maintenance");
  await expect(pending.locator(".content-maintenance-list > li")).toHaveCount(20);
  await page.locator("#maintenance-workbench").screenshot({ path: "test-results/workbench-lyrics-list-desktop.png", animations: "disabled" });
  await pending.getByRole("button", { name: "Next lyrics page", exact: true }).click();
  await expect(pending.locator(".content-maintenance-list > li").first()).toContainText("Song 21");
  await pending.getByLabel("Find a track", { exact: true }).fill("Song 63");
  await expect(pending.locator(".content-maintenance-list > li")).toHaveCount(1);
  await expect(pending).toContainText("Song 63");
  await pending.getByLabel("Find a track", { exact: true }).fill("");
  await page.getByRole("button", { name: "Fill album lyrics", exact: true }).click();
  await expect.poll(() => searches.length).toBe(1);
  expect(searches[0]).toEqual({ ids: album.slice(0, 63).map(source => source.id), refresh: false });
  await page.getByRole("link", { name: "Select tracks in Library", exact: true }).click();
  await expect(page.getByLabel("Search library", { exact: true })).toHaveValue("Song 01");
  await page.getByLabel("Select Song 01", { exact: true }).check();
  await page.getByRole("button", { name: "Fill lyrics for selected artifacts", exact: true }).click();
  await expect.poll(() => searches.length).toBe(2);
  expect(searches[1]).toEqual({ ids: [100], refresh: false });
  await page.goto("/library?view=albums&artist=River+Ensemble");
  await openLyricsMaintenance(page);
  await page.getByRole("button", { name: "Fill artist lyrics", exact: true }).click();
  await expect.poll(() => searches.length).toBe(3);
  expect(searches[2]).toEqual({ ids: [otherAlbum.id, ...album.slice(0, 63).map(source => source.id)], refresh: false });
  await page.goto("/library?view=albums&artist=River+Ensemble&album=missing");
  await openLyricsMaintenance(page);
  await expect(page.getByRole("button", { name: "Fill album lyrics", exact: true })).toBeDisabled();
  expect(searches).toHaveLength(3);
  running = true;
  await page.goto("/library?view=albums&artist=River+Ensemble&album=River+Ensemble%2FNight+Studies");
  await openLyricsMaintenance(page);
  await expect(page.getByRole("button", { name: "Fill album lyrics", exact: true })).toBeDisabled();
  await expect(page.getByRole("link", { name: "View background lyrics task", exact: true })).toHaveAttribute("href", "/organize#lyrics-maintenance");
  await expect(page.getByRole("button", { name: "Stop lyrics search", exact: true })).toBeEnabled();
});

test("aligned records show all songs with shared filters, pagination, batch lyrics and file facts", async ({ page }) => {
  const library = collection.map(source => ({ ...source, title: source.id >= 100 ? `Song ${source.id}` : source.title }));
  Object.assign(library[0], { title: "First Light · 海岸与夜晚的音乐记录", size: 26214400, source_bitrate: 894123, source_audio: { codec: "flac", bit_depth: 24, sample_rate: 96000, channels: 2 }, output_size: 5242880, lyrics: { state: "not_found", output: library[0].output, signature: "first", checked: 1 } });
  Object.assign(library[3], { lyrics: { state: "not_found", output: library[3].output, signature: "morning", checked: 1 } });
  const searches: unknown[] = [];
  await mockLibrary(page, library);
  await page.route("**/api/lyrics/search", route => { searches.push(route.request().postDataJSON()); return route.fulfill({ status: 202, json: { selected: 2 } }); });
  await page.goto("/library");
  await openLyricsMaintenance(page);
  await expect(page.getByRole("button", { name: "Fill lyrics for all artifacts", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Select tracks in Library", exact: true }).click();
  await page.getByRole("radio", { name: /^All songs/ }).click();
  await expect(page).toHaveURL(/view=tracks/);
  const rows = page.locator(".track-table tbody > tr");
  await expect(rows).toHaveCount(50);
  await expect(page.locator(".album-summary, .disc-heading, .layout-control")).toHaveCount(0);
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(rows).toHaveCount(18);
  await openLibraryOptions(page);
  await page.getByLabel("Filter by lyrics status", { exact: true }).selectOption("not_found");
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("group", { name: "Active filters", exact: true })).toContainText("No match");
  await page.getByRole("button", { name: "Remove filter: No match", exact: true }).click();
  await expect(page.getByLabel("Filter by lyrics status", { exact: true })).toHaveValue("all");
  await expect(rows).toHaveCount(50);
  await openLibraryOptions(page);
  await page.getByLabel("Filter by lyrics status", { exact: true }).selectOption("not_found");
  const first = rows.filter({ has: page.locator("#track-title-1") });
  for (const text of ["3:21", "FLAC · 24 bit / 96 kHz · 2 ch", "894 kbps", "25 MiB", "5 MiB"]) await expect(first.locator(".track-facts")).toContainText(text);
  await expect(first.locator(".track-open")).toBeVisible();
  await expect(first.locator(".track-open")).toHaveAttribute("title", library[0].title);
  await expect(first.locator(".track-byline")).toHaveAttribute("title", `${library[0].artist} · ${library[0].album}`);
  await expect(page.locator(".inline-details")).toHaveCount(0);
  await expect(first.getByRole("button", { name: "Choose lyrics", exact: true })).toBeVisible();
  await expect(first.getByRole("button", { name: "Search again", exact: true })).toBeVisible();
  await expect(first.getByRole("button", { name: "Edit lyrics", exact: true })).toBeVisible();
  await expect(first.locator(".lyrics-details")).not.toHaveAttribute("open", "");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/all-songs-1440-light-en.png", animations: "disabled" });
  await selectLibraryPage(page);
  await page.getByRole("button", { name: "Fill lyrics for selected artifacts", exact: true }).click();
  await expect.poll(() => searches.length).toBe(1);
  expect(searches[0]).toEqual({ ids: [1, 4], refresh: false });
  await page.reload();
  await expect(page.getByRole("radio", { name: /^All songs/ })).toHaveAttribute("aria-checked", "true");
  await openLibraryOptions(page);
  await page.getByLabel("Filter by lyrics status", { exact: true }).selectOption("all");
  await openLibraryOptions(page);
  await page.getByLabel("Filter by status", { exact: true }).selectOption("unverified");
  await expect(rows).toHaveCount(1);
  await expect(rows.locator(".track-facts")).toContainText("3:03");
  await expect(rows.locator(".track-facts")).not.toContainText("Output size");
  await expect(rows.locator(".track-facts")).toContainText("—");
  await openLibraryOptions(page);
  await page.getByLabel("Filter by status", { exact: true }).selectOption("all");
  await openLibraryOptions(page);
  await page.getByLabel("Filter by lyrics status", { exact: true }).selectOption("not_found");
  await setPreference(page, "language", "zh-CN");
  for (const width of [1440, 1101]) {
    await page.setViewportSize({ width, height: 900 });
    const audio = first.locator(".track-fact-audio");
    const layout = await audio.evaluate(element => ({ height: element.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(element).lineHeight) }));
    expect(layout.height).toBeLessThanOrEqual(2 * layout.lineHeight + 1);
    expect((await first.boundingBox())!.height).toBeLessThanOrEqual(80);
    await expect(audio).toContainText("FLAC · 24 bit / 96 kHz · 2 声道");
    await expect(audio).toContainText("894 kbps");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `test-results/all-songs-dense-${width}-light-zh.png`, animations: "disabled" });
  }
  await page.setViewportSize({ width: 320, height: 844 });
  for (const theme of ["light", "dark"]) {
    await setPreference(page, "theme", theme);
    await expect(first.locator(".track-facts")).toContainText("3:21");
    await expect(first.locator(".track-facts")).toContainText("FLAC · 24 bit / 96 kHz · 2 声道");
    const phonePicker = first.getByRole("button", { name: "选择歌词", exact: true });
    await expect(phonePicker).toBeVisible();
    await expect(phonePicker).toHaveAttribute("aria-expanded", "false");
    await expect(first.getByRole("button", { name: "编辑歌词", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(await page.locator(".table-scroll").evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: `test-results/all-songs-320-${theme}-zh.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "清除筛选", exact: true }).click();
  await expect(page.locator(".active-filters")).toHaveCount(0);
  await page.locator(".library-options > summary").click();
  await expect(page.getByLabel("歌词匹配状态", { exact: true })).toHaveValue("all");
});

test("expired session reauthentication keeps unsaved Settings and never replays a write", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("musicforge.language", "en"));
  let authenticated = true;
  let rejectSave = true;
  let saves = 0;
  let checks = 0;
  let reads = 0;
  await page.route("**/api/auth/me", route => { checks++; return route.fulfill({ json: { ...me, authenticated } }); });
  await page.route("**/api/auth/login", route => { authenticated = true; return route.fulfill({ json: { ok: true } }); });
  await page.route("**/api/settings", route => {
    if (route.request().method() === "PUT") {
      saves++;
      if (rejectSave) { authenticated = false; return route.fulfill({ status: 401, json: { error: "login required" } }); }
      return route.fulfill({ json: { encoding_changed: false } });
    }
    reads++;
    return route.fulfill({ json: { settings, configured: { webhook: false, nav_password: false, oidc_secret: false }, public_url: "", allowed_origins: [] } });
  });
  await page.goto("/settings");
  await page.getByLabel("Source audio directory", { exact: true }).fill("/unsaved/source");
  const beforeForeground = checks;
  const loadedReads = reads;
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => checks).toBeGreaterThan(beforeForeground);
  expect(reads).toBe(loadedReads);
  await expect(page.getByLabel("Source audio directory", { exact: true })).toHaveValue("/unsaved/source");
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Session expired", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Username", { exact: true })).toHaveValue("admin");
  await dialog.getByLabel("Password", { exact: true }).fill("test-admin-password");
  rejectSave = false;
  await dialog.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#main-content")).toBeFocused();
  await expect(page.getByLabel("Source audio directory", { exact: true })).toHaveValue("/unsaved/source");
  expect(saves).toBe(1);
  await page.getByRole("button", { name: "Save settings", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Settings saved");
  expect(saves).toBe(2);
});

test("reauthentication retries a non-polling Settings resource that has never loaded", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("musicforge.language", "en"));
  let authenticated = true;
  let reads = 0;
  await page.route("**/api/auth/me", route => route.fulfill({ json: { ...me, authenticated } }));
  await page.route("**/api/auth/login", route => { authenticated = true; return route.fulfill({ json: { ok: true } }); });
  await page.route("**/api/settings", route => {
    reads++;
    if (reads === 1) { authenticated = false; return route.fulfill({ status: 401, json: { error: "login required" } }); }
    return route.fulfill({ json: { settings, configured: { webhook: false, nav_password: false, oidc_secret: false }, public_url: "", allowed_origins: [] } });
  });
  await page.goto("/settings");
  const dialog = page.getByRole("dialog", { name: "Session expired", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Password", { exact: true }).fill("test-admin-password");
  await dialog.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByLabel("Source audio directory", { exact: true })).toHaveValue(settings.source);
  expect(reads).toBe(2);
});

test("a changed browser session refreshes CSRF without automatically replaying a mutation", async ({ page }) => {
  await mockLibrary(page);
  let csrf = "test";
  let writes = 0;
  await page.route("**/api/auth/me", route => route.fulfill({ json: { ...me, csrf } }));
  await page.route("**/api/library/scan", route => {
    writes++;
    if (route.request().headers()["x-csrf-token"] !== csrf) return route.fulfill({ status: 403, json: { error: "invalid request origin or CSRF token" } });
    return route.fulfill({ status: 202, json: { job_id: 1 } });
  });
  await page.goto("/library");
  await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
  csrf = "renewed-in-another-tab";
  await page.getByRole("button", { name: "Scan library", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Session changed; please retry this action");
  expect(writes).toBe(1);
  await page.getByRole("button", { name: "Scan library", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Scan");
  expect(writes).toBe(2);
});

test("failed action diagnostics persist until dismissal while successful notices expire", async ({ page }) => {
  await mockLibrary(page);
  await page.clock.install();
  let fail = true;
  await page.route("**/api/library/scan", route => fail
    ? route.fulfill({ status: 500, headers: { "X-Request-ID": "ci-persistent-error" }, json: { error: "Synthetic scan failure" } })
    : route.fulfill({ status: 202, json: { job_id: 1 } }));
  await page.goto("/library");
  await page.getByRole("button", { name: "Scan library", exact: true }).click();
  const error = page.getByRole("alert");
  await expect(error).toContainText("Synthetic scan failure");
  await expect(error).toContainText("ci-persistent-error");
  await page.clock.fastForward(6500);
  await expect(error).toBeVisible();
  await error.getByRole("button", { name: "Dismiss notification", exact: true }).click();
  await expect(error).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Scan library", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Scan");
  await page.clock.fastForward(6500);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("protected password changes recover authentication without replaying a write", async ({ page }) => {
  await mockLibrary(page);
  let authenticated = true;
  let writes = 0;
  await page.route("**/api/auth/me", route => route.fulfill({ json: { ...me, authenticated } }));
  await page.route("**/api/settings", route => route.fulfill({ json: { settings, configured: { webhook: false, nav_password: false, oidc_secret: false }, public_url: "", allowed_origins: [] } }));
  await page.route("**/api/auth/password", route => {
    writes++; authenticated = false;
    return route.fulfill({ status: 401, json: { error: "login required" } });
  });
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Account & security", exact: true }).click();
  await page.getByLabel("Current password", { exact: true }).fill("test-admin-password");
  await page.getByLabel("New password", { exact: true }).fill("new-admin-password");
  await page.getByRole("button", { name: "Update password", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Session expired", exact: true })).toBeVisible();
  expect(writes).toBe(1);
});

test("system appearance follows the OS and reduced motion disables the toast entrance", async ({ page }) => {
  await mockLibrary(page);
  await page.route("**/api/library/scan", route => route.fulfill({ status: 202, json: { job_id: 1 } }));
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/library?view=artists");
  // Loading feedback is a state cue rather than decorative motion, so it keeps pulsing.
  expect(await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.className = "skeleton-card";
    const child = document.createElement("div");
    probe.append(child);
    document.body.append(probe);
    const name = getComputedStyle(child).animationName;
    probe.remove();
    return name;
  })).toBe("skeleton-pulse");
  await setPreference(page, "theme", "system");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Scan library", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Scan");
  expect(await page.locator(".toast").evaluate(node => getComputedStyle(node).animationName)).toBe("none");
  let transitions = 0;
  await page.exposeFunction("recordTransition", () => { transitions++; });
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (...args: Parameters<typeof start>) => {
      void (window as unknown as { recordTransition: () => Promise<void> }).recordTransition();
      return start(...args);
    };
  });
  await page.getByRole("button", { name: "Browse artist River Ensemble", exact: true }).click();
  await page.getByRole("button", { name: "Browse album Night Studies", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  expect(transitions).toBe(0);
});

test("cover density and list preferences persist, pagination and polling retain artwork and selection", async ({ page }) => {
  await mockLibrary(page, collection);
  await page.setViewportSize({ width: 1440, height: 1000 });
  let reads = 0;
  let library = collection;
  let holdSelection = false;
  let waitingSelections = 0;
  let releaseSelection: () => void = () => {};
  const selectionGate = new Promise<void>(resolve => { releaseSelection = resolve; });
  await routeLibrary(page, async route => {
    reads++;
    if (new URL(route.request().url()).pathname.endsWith("/selection") && holdSelection) {
      waitingSelections++;
      await selectionGate;
    }
    return route.fulfill({ json: library });
  });
  await page.goto("/library?view=albums");
  await expect(page.locator(".library-group")).toHaveCount(50);
  const columns = () => page.locator(".library-groups").evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(await columns()).toBe(6);
  await openLibraryOptions(page);
  await page.getByRole("radiogroup", { name: "Cover size", exact: true }).getByRole("radio", { name: "Small", exact: true }).click();
  expect(await columns()).toBe(10);
  await openLibraryOptions(page);
  await page.getByRole("radiogroup", { name: "Cover size", exact: true }).getByRole("radio", { name: "Large", exact: true }).click();
  expect(await columns()).toBe(5);
  await page.reload();
  await openLibraryOptions(page);
  await expect(page.getByRole("radiogroup", { name: "Cover size", exact: true }).getByRole("radio", { name: "Large", exact: true })).toHaveAttribute("aria-checked", "true");
  await page.locator(".library-options > summary").press("Escape");
  await page.getByLabel("Select album Night Studies", { exact: true }).check();
  const image = page.locator(".cover img").first();
  await expect(image).toHaveClass("cover-loaded");
  await image.evaluate(node => { node.setAttribute("data-poll-identity", "retained"); });
  const loadedReads = reads;
  await expect.poll(() => reads).toBeGreaterThan(loadedReads);
  await expect(image).toHaveAttribute("data-poll-identity", "retained");
  await expect(image).toHaveClass("cover-loaded");
  await expect(page.getByLabel("Select album Night Studies", { exact: true })).toBeChecked();
  const selection = page.locator(".selection-bar");
  const build = page.getByRole("button", { name: "Build selected", exact: true });
  await expect(build).toBeEnabled();
  await selection.evaluate(node => node.setAttribute("data-poll-identity", "retained"));
  const before = await page.locator(".library-groups").boundingBox();
  holdSelection = true;
  library = collection.map(source => source.id === 100 ? { ...source, output_size: 12345 } : source);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => waitingSelections).toBeGreaterThan(0);
  await expect(build).toBeDisabled();
  await expect(selection).toBeVisible();
  await expect(selection).toHaveAttribute("aria-busy", "true");
  await expect(selection).toHaveAttribute("data-poll-identity", "retained");
  await expect(selection).toContainText("Selected: 2");
  expect((await page.locator(".library-groups").boundingBox())!.y).toBe(before!.y);
  holdSelection = false;
  releaseSelection();
  await expect(build).toBeEnabled();
  await expect(selection).toHaveAttribute("data-poll-identity", "retained");
  await expect(page.getByLabel("Select album Night Studies", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(page.locator(".library-group")).toHaveCount(17);
  await page.getByRole("button", { name: "Previous page", exact: true }).click();
  await expect(page.getByLabel("Select album Night Studies", { exact: true })).toBeChecked();
  await openLibraryOptions(page);
  await page.getByRole("radio", { name: "List view", exact: true }).click();
  await page.reload();
  await openLibraryOptions(page);
  await expect(page.getByRole("radio", { name: "List view", exact: true })).toHaveAttribute("aria-checked", "true");
  expect(await columns()).toBe(1);
});

test("album artwork continuity is progressive and keyboard navigation remains focused", async ({ page }) => {
  await mockLibrary(page);
  let transitions = 0;
  await page.exposeFunction("recordTransition", () => { transitions++; });
  await page.goto("/library?view=albums");
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (...args: Parameters<typeof start>) => {
      void (window as unknown as { recordTransition: () => Promise<void> }).recordTransition();
      return start(...args);
    };
  });
  const open = page.getByRole("button", { name: "Browse album Night Studies", exact: true });
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".album-summary")).toBeVisible();
  await expect(page.locator("#library-title")).toBeFocused();
  await expect.poll(() => transitions).toBe(1);
  await page.getByRole("button", { name: "Back to albums", exact: true }).click();
  await expect(page.getByRole("button", { name: "Browse album Night Studies", exact: true })).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(document, "startViewTransition", { configurable: true, value: undefined }); });
  await page.getByRole("button", { name: "Browse album Night Studies", exact: true }).click();
  await expect(page.getByRole("table")).toBeVisible();
  expect(transitions).toBe(1);
});

test("narrow-screen filter and display menu stays usable and inside the viewport", async ({ page }) => {
  const riskStates = ["possibly_damaged", "expired", "missing", "changed", "needs_rebuild", "unverified"];
  await mockLibrary(page, collection.map((source, index) => index >= 4 && index < 10 ? { ...source, status: riskStates[index - 4] } : source));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/library?view=albums");
  const summary = page.locator(".library-options > summary");
  await expect(summary).toBeVisible();
  await summary.focus();
  await page.keyboard.press("Enter");
  const density = page.getByRole("radiogroup", { name: "Cover size", exact: true });
  await expect(density).toBeVisible();
  for (const [label, columns] of [["Small", 4], ["Medium", 2], ["Large", 2]] as const) {
    await density.getByRole("radio", { name: label, exact: true }).click();
    expect(await page.locator(".library-groups").evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(columns);
    await expectCoverBadgesFit(page);
    if (label === "Small") {
      await summary.click();
      await page.screenshot({ path: "test-results/library-small-320-light-en.png", animations: "disabled" });
      await summary.click();
    }
  }
  await expect(page.getByLabel("Sort library", { exact: true })).toBeVisible();
  const menu = await page.locator(".library-options-body").boundingBox();
  expect(menu!.x).toBeGreaterThanOrEqual(0);
  expect(menu!.x + menu!.width).toBeLessThanOrEqual(320);
  await openLibraryOptions(page);
  await page.getByLabel("Sort library", { exact: true }).selectOption("attention");
  await expect(page.locator(".library-options")).not.toHaveAttribute("open", "");
  await expect(summary).toBeFocused();
  await summary.click();
  await openLibraryOptions(page);
  await page.getByLabel("Filter by status", { exact: true }).selectOption("failed");
  await expect(page.locator(".library-group")).toHaveCount(1);
  await expect(page.locator(".library-options")).toHaveAttribute("data-filtered", "true");
  for (const state of ["all", "failed", "all"]) {
    await summary.click();
    await openLibraryOptions(page);
    await page.getByLabel("Filter by status", { exact: true }).selectOption(state);
    await expect(page.locator(".library-group")).toHaveCount(state === "failed" ? 1 : 50);
    await expect(page.locator(".library-options")).not.toHaveAttribute("open", "");
  }
  await summary.click();
  await page.getByLabel("Sort library", { exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  await expect(page.locator(".library-options")).not.toHaveAttribute("open", "");
  await setPreference(page, "language", "zh-CN");
  await expect(summary).toHaveAttribute("aria-label", "筛选与显示选项");
  await summary.click();
  await page.locator('.density-control button').first().click();
  await summary.click();
  await expectCoverBadgesFit(page);
  await setPreference(page, "theme", "dark");
  await page.screenshot({ path: "test-results/library-small-320-dark-zh.png", animations: "disabled" });
});

test("Navidrome waiting is a localized non-error state", async ({ page }) => {
  await mockLibrary(page);
  await page.route("**/api/jobs?*", route => route.fulfill({ json: { jobs: [{
    id: 1, kind: "refresh", state: "pending", attempts: 0, progress: 0, created: 1800000000, updated: 1800000000, args: {},
    counts: { total: 0, done: 0, failed: 0, pending: 0, running: 0, cancelled: 0 }, current: [], scope: [], can_delete: false,
    waiting_reason: "Waiting for Navidrome scan completion", retry_at: 1800000060,
  }], total: 1 } }));
  await page.route("**/api/repair-tasks?*", route => route.fulfill({ json: { tasks: [], total: 0 } }));
  await page.goto("/jobs");
  await page.locator('.task-group[data-kind="refresh"] > summary').click();
  await expect(page.locator(".task-waiting")).toContainText("Waiting for Navidrome scan completion");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await setPreference(page, "language", "zh-CN");
  await expect(page.locator(".task-waiting")).toContainText("等待 Navidrome 完成扫描");
});

for (const width of [1440, 390]) {
  test(`library theme, responsive layout and screenshot evidence at ${width}px`, async ({ page }) => {
    await mockLibrary(page, collection.map(source => ({ ...source, source_audio: { codec: "flac", bit_depth: 24, sample_rate: 96000, channels: 2 }, source_bitrate: 894000, size: 26214400, output_size: source.output_present ? 5242880 : undefined, lyrics: source.output_present ? { state: "ready" as const, output: source.output, signature: "album", checked: 1 } : undefined })));
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
    await page.setViewportSize({ width, height: width > 800 ? 1000 : 844 });
    await page.goto("/library?view=albums");
    await expect(page).toHaveTitle(/MusicForge/);
    await expect(page.getByRole("heading", { name: "Library", exact: true })).toBeVisible();
    await expect(page.locator(".library-group")).toHaveCount(50);
    await expect.poll(() => page.locator(".cover img").first().evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
    await expectCoverBadgesFit(page);
    const ready = page.locator(".library-grid .badge-ready").first();
    await expect(ready.locator(".badge-label-full")).toHaveText("Ready");
    expect(await ready.ariaSnapshot()).toContain("Ready");
    expect((await ready.boundingBox())!.width).toBeLessThanOrEqual(1);
    const failed = page.locator(".library-grid .badge-failed");
    await expect(failed.locator(".badge-label-short")).toHaveText("Failed");
    await expect(failed.locator(".badge-label-full")).toHaveText("Failed");
    const failedGroup = page.locator(".library-group").filter({ has: page.locator(".badge-failed") });
    await failedGroup.hover();
    await failedGroup.getByRole("checkbox").check();
    await expect(failedGroup).toHaveAttribute("data-selected", "true");
    await expectCoverBadgesFit(page);
    await failedGroup.getByRole("checkbox").uncheck();
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (width <= 800) {
      const name = await page.getByRole("button", { name: "Field Notes", exact: true }).boundingBox();
      const navigation = width <= 600 ? await page.locator(".sidebar").boundingBox() : null;
      expect(name!.y + name!.height).toBeLessThan(navigation?.y ?? 844);
    }
    for (const theme of ["light", "dark"]) {
      await setPreference(page, "theme", theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.screenshot({ path: `test-results/library-${width}-${theme}.png`, animations: "disabled" });
    }
    await setPreference(page, "language", "zh-CN");
    await expect(page.getByRole("heading", { name: "音乐库", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await expectCoverBadgesFit(page);
    await page.screenshot({ path: `test-results/library-${width}-dark-zh.png`, animations: "disabled" });
    await setPreference(page, "language", "en");
    await openLibraryOptions(page);
    await page.getByRole("radio", { name: "List view", exact: true }).click();
    expect(await page.locator(".library-groups").evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length)).toBe(1);
    if (width <= 600) {
      const group = page.locator('.library-list .library-group').first();
      const title = group.locator('.library-open strong');
      expect(await title.evaluate(element => element.getBoundingClientRect().height <= 2 * parseFloat(getComputedStyle(element).lineHeight) + 1)).toBe(true);
      expect((await group.boundingBox())!.height).toBeLessThanOrEqual(260);
      for (const fact of ['FLAC', '24 bit / 96 kHz', '2 ch', 'OPUS', '5 MiB', '1 / 1']) await expect(group.locator('.group-facts')).toContainText(fact);
      expect(await group.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      const background = await group.evaluate(element => getComputedStyle(element).backgroundColor);
      await group.getByRole('checkbox').check();
      await expect(group).toHaveAttribute('data-selected', 'true');
      await expect.poll(() => group.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(background);
      await group.getByRole('checkbox').uncheck();
      await page.mouse.move(0, 0);
    }
    await page.screenshot({ path: `test-results/library-list-${width}-dark.png`, animations: "disabled" });
    await openLibraryOptions(page);
    await page.getByRole("radio", { name: "Grid view", exact: true }).click();
    await page.getByRole("button", { name: "Browse album Night Studies", exact: true }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await page.evaluate(() => Promise.allSettled(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    if (width >= 1440) {
      const search = (await page.locator(".album-library .search").boundingBox())!;
      expect(search.width).toBeGreaterThanOrEqual(240);
      expect(search.width).toBeLessThanOrEqual(380);
    }
    await page.screenshot({ path: `test-results/album-${width}-dark.png`, fullPage: true, animations: "disabled" });
    if (width === 1440 || width === 390) {
      await setPreference(page, "theme", "light");
      await page.screenshot({ path: `test-results/album-${width}-light.png`, fullPage: true, animations: "disabled" });
      await setPreference(page, "theme", "dark");
    }
    await page.goto("/library?view=artists");
    await expect(page.getByRole("button", { name: "Browse artist River Ensemble", exact: true })).toBeVisible();
    await expect(page.locator(".cover-mosaic").first().locator("img.cover-loaded")).toHaveCount(4);
    await page.screenshot({ path: `test-results/artists-${width}-dark.png`, animations: "disabled" });
    expect(errors).toEqual([]);
  });
}
