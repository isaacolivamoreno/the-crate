import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Disc3, Link2 } from "lucide-react";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/space-mono/400.css";
import { discogsCollection, discogsRelease, parseUsername, sortOptions, validUsername } from "../shared/collection.js";
import { exampleRecords } from "./demo.js";
import { artworkSources } from "./artwork.js";
import { useCrateScrub } from "./useCrateScrub.js";
import "./styles.css";

const CrateScene = lazy(() => import("./CrateScene.jsx"));
const pad = value => String(value).padStart(2, "0");

function currentUsername() {
  try {
    return decodeURIComponent(location.pathname.replace(/^\/|\/$/g, ""));
  } catch {
    return "!";
  }
}

function UsernameForm({ compact = false }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const id = compact ? "header-username" : "username";
  function submit(event) {
    event.preventDefault();
    const username = parseUsername(input);
    if (!username) return setError(true);
    location.assign("/" + encodeURIComponent(username));
  }
  return <form className={compact ? "username-form compact" : "username-form"} onSubmit={submit}>
    <label htmlFor={id} className={compact ? "sr" : "mono"}>Discogs username</label>
    <div className="lookup">
      <input id={id} placeholder={compact ? "Another username" : "Username or Discogs collection link"}
        autoCapitalize="none" autoComplete="off" spellCheck="false" value={input}
        aria-invalid={error || undefined} aria-describedby={error ? id + "-error" : undefined}
        onChange={event => { setInput(event.target.value); setError(false); }} />
      <button aria-label="Open crate" type="submit">{!compact && "Open crate"}<ArrowRight size={19} /></button>
    </div>
    {error && <p className="field-error" id={id + "-error"} role="alert">Enter a Discogs username or collection link.</p>}
  </form>;
}

function Header({ collection }) {
  return <header className="site-header">
    <div className="wrap header-content">
      <a href="/" className="brand"><img src="/crate.svg" alt="" />The Crate</a>
      {collection && <UsernameForm compact />}
      {!collection && <a href="/?demo=1" className="header-link mono">Example crate <ArrowUpRight size={15} /></a>}
    </div>
  </header>;
}

function Attribution() {
  return <footer className="site-footer wrap">
    <span className="mono"><Disc3 size={15} /> THE CRATE</span>
    <p>This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.</p>
  </footer>;
}

function Stage({ records, scrub, preview = false }) {
  return <section className="stage" aria-label="3D record crate">
    {preview && <div className="stage-label mono"><span className="red-dot" /> Record crate</div>}
    <div className="stage-scene" ref={scrub.setSurface}>
      <Suspense fallback={<div className="stage-loading mono">Opening the crate…</div>}>
        <CrateScene records={records} active={scrub.active} motion={scrub.motion} draw={scrub.draw} select={scrub.select} />
      </Suspense>
    </div>
    {preview && <div className="stage-controls">
      <button onClick={() => scrub.step(-1)} disabled={scrub.active <= 0} aria-label="Previous record"><ChevronLeft size={23} /></button>
      <span className="mono stage-count">{pad(scrub.active + 1)} <i>/</i> {pad(records.length)}</span>
      <button onClick={() => scrub.step(1)} disabled={scrub.active >= records.length - 1} aria-label="Next record"><ChevronRight size={23} /></button>
    </div>}
  </section>;
}

function Landing() {
  const scrub = useCrateScrub(exampleRecords);
  return <><Header /><main className="wrap landing">
    <div className="landing-copy">
      <p className="mono kicker"><Disc3 size={17} /> A COLLECTION YOU CAN DIG THROUGH</p>
      <h1>Out of the sleeves.</h1>
      <p className="intro">Turn any public Discogs collection into a wooden crate you can flip through and share with one link.</p>
      <UsernameForm />
      <a className="landing-demo" href="/?demo=1">Explore the example crate <ArrowDownRight size={17} /></a>
    </div>
    <Stage records={exampleRecords} scrub={scrub} preview />
  </main><Attribution /></>;
}

function useCollection(username, demo, sort) {
  const [state, setState] = useState({ records: [], page: 0, pages: 0, total: 0, busy: false, error: "" });
  const pending = useRef(null);

  async function request(page) {
    if (demo || !validUsername(username)) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setState(current => ({
      ...current, busy: true, error: "",
      ...(page === 1 ? { records: [], page: 0, pages: 0, total: 0 } : {}),
    }));
    try {
      const response = await fetch("/api/collections/" + encodeURIComponent(username) + "?" + new URLSearchParams({ page, sort }), {
        signal: controller.signal,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "The collection could not be opened.");
      if (!controller.signal.aborted) setState(current => ({
        records: page === 1 ? body.records : [...current.records, ...body.records],
        page: body.page, pages: body.pages, total: body.total, busy: false, error: "",
      }));
    } catch (error) {
      if (!controller.signal.aborted) setState(current => ({ ...current, busy: false, error: error.message }));
    }
  }

  useEffect(() => {
    request(1);
    return () => pending.current?.abort();
  }, [username, demo, sort]);

  if (demo) return { ...state, records: exampleRecords, page: 1, pages: 1, total: exampleRecords.length, request };
  return { ...state, error: validUsername(username) ? state.error : "Enter a valid Discogs username.", request };
}

function Cover({ record }) {
  const [attempt, setAttempt] = useState(0);
  const src = artworkSources(record)[attempt];
  return <div className="crate-cover-wrap">
    {src
      ? <img className="crate-cover" src={src} alt={record.title + " cover"} onError={() => setAttempt(attempt + 1)} />
      : <div className="crate-cover placeholder" style={{ backgroundColor: record.color }} aria-hidden="true"><Disc3 size={32} /></div>}
  </div>;
}

function RecordDetails({ record }) {
  return <article className="crate-active">
    <Cover record={record} />
    <div className="crate-meta">
      <h2>{record.title}</h2>
      <p className="crate-artist">{record.artist || "Unknown artist"}</p>
      <p className="crate-details">{[record.year, record.format].filter(Boolean).join(" / ")}</p>
      {(record.label || record.catno) && <p className="crate-label">{[record.label, record.catno].filter(Boolean).join(" / ")}</p>}
      {record.genres.length > 0 && <div className="crate-tags">{record.genres.slice(0, 4).map(genre => <span key={genre}>{genre}</span>)}</div>}
    </div>
  </article>;
}

function Collection({ username, demo }) {
  const [sort, setSort] = useState("artist");
  const [query, setQuery] = useState("");
  const [vinylOnly, setVinylOnly] = useState(false);
  const [shareStatus, setShareStatus] = useState("");
  const { records, page, pages, total, busy, error, request } = useCollection(username, demo, sort);
  const filter = query.trim().toLowerCase();
  const matches = useMemo(() => records.filter(record =>
    (!vinylOnly || record.vinyl) && [record.artist, record.title, record.label, record.catno, ...record.genres]
      .some(value => value.toLowerCase().includes(filter))), [records, filter, vinylOnly]);
  const scrub = useCrateScrub(matches);
  const record = matches[scrub.active];
  const list = useRef(null);

  useEffect(() => {
    function handle(event) {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey ||
        event.target.closest?.("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      scrub.step(event.key === "ArrowLeft" ? -1 : 1);
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });

  useEffect(() => {
    document.title = demo ? "Example crate | The Crate" : "@" + username + " | The Crate";
  }, [username, demo]);

  useEffect(() => {
    const active = list.current?.querySelector('button[aria-current="true"]');
    if (!active) return;
    const row = active.getBoundingClientRect();
    const pane = list.current.getBoundingClientRect();
    if (row.top < pane.top) list.current.scrollTop -= pane.top - row.top;
    if (row.bottom > pane.bottom) list.current.scrollTop += row.bottom - pane.bottom;
  }, [scrub.active, matches]);

  useEffect(() => {
    if (!filter && !vinylOnly && page > 0 && page < pages && !busy && !error &&
      scrub.active >= matches.length - 4) request(page + 1);
  }, [scrub.active, matches.length, page, pages, busy, error, filter, vinylOnly]);

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
      setShareStatus("Link copied");
    } catch {
      setShareStatus("Copy the URL from your address bar.");
    }
  }

  const status = error ? <div className="notice error" role="alert"><p>{error}</p><div className="actions">
    {validUsername(username) && <button className="button quiet" onClick={() => request(page + 1)}>Try again</button>}
    {page === 0 && <a className="button quiet" href="/?demo=1">Open example crate</a>}
  </div></div> : null;

  return <div className="dig-page"><Header collection />
    {page === 0 ? <main className="wrap collection-status">
      <h1>{demo ? "Example crate" : "@" + username}</h1>
      {status || <p role="status">Opening the collection…</p>}
    </main> : <main className="crate-layout">
      <Stage records={matches} scrub={scrub} />
      <aside className="crate-hud" aria-label="Vinyl crate browser">
        <div className="crate-hud-head">
          <div><h1 className="crate-kicker">{demo ? "Example crate" : "@" + username}</h1>
            <strong>{matches.length ? (scrub.active + 1) + " / " + matches.length : total ? "No matching records" : "Empty crate"}</strong></div>
          {!demo && <button className="crate-btn" onClick={share}><Link2 size={14} /> Copy link</button>}
        </div>
        {shareStatus && <span className="crate-foot" role="status">{shareStatus}</span>}
        <div className="crate-search-row">
          <label className="sr" htmlFor="crate-search">Search loaded records</label>
          <input id="crate-search" type="search" value={query} placeholder="Filter artist, album, label, genre…" onChange={event => setQuery(event.target.value)} />
        </div>
        <div className="crate-filters">
          {!demo && <label><span className="sr">Sort records</span><select value={sort} onChange={event => {
            scrub.select(0);
            setSort(event.target.value);
          }}>{Object.entries(sortOptions).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}</select></label>}
          <label className="vinyl"><input type="checkbox" checked={vinylOnly} onChange={event => setVinylOnly(event.target.checked)} /> Vinyl only</label>
        </div>
        {record ? <RecordDetails key={record.key} record={record} /> :
          <p className="crate-empty">{total ? "Try a different search or load more records." : "This collection has no records to display."}</p>}
        <div className="crate-controls">
          <button className="crate-btn" disabled={scrub.active <= 0} onClick={() => scrub.step(-1)} aria-label="Previous record">Prev</button>
          <button className="crate-btn" disabled={scrub.active >= matches.length - 1} onClick={() => scrub.step(1)} aria-label="Next record">Next</button>
          {record?.id && <>
            <a className="crate-btn" href={discogsRelease(record.id)} target="_blank" rel="noopener">Discogs</a>
            <a className="crate-btn" href={"https://music.apple.com/us/search?" + new URLSearchParams({ term: [record.artist, record.title].filter(Boolean).join(" ") })}
              target="_blank" rel="noopener noreferrer">Apple Music</a>
          </>}
        </div>
        {matches.length > 0 && <ol className="crate-list" ref={list} aria-label="Records in crate">
          {matches.map((item, index) => <li key={item.key}><button className={index === scrub.active ? "on" : ""}
            aria-current={index === scrub.active ? "true" : undefined} onClick={() => scrub.select(index)}>
            <span className="crate-list-num">{pad(index + 1)}</span>
            <span className="crate-list-text"><strong>{item.title}</strong><small>{item.artist || "Unknown artist"}{item.year ? " (" + item.year + ")" : ""}</small></span>
          </button></li>)}
        </ol>}
        {status}
        {page < pages && <button className="crate-btn" disabled={busy} onClick={() => request(page + 1)}>
          {busy ? "Loading records…" : "Load more records"}
        </button>}
        <div className="crate-foot">
          {record?.id ? <a href={discogsRelease(record.id)} target="_blank" rel="noopener">Data provided by Discogs</a>
            : !demo && <a href={discogsCollection(username)} target="_blank" rel="noopener">Data provided by Discogs</a>}
          <span className="crate-tip">Scroll, drag, or swipe the crate to flip through records.</span>
        </div>
      </aside>
    </main>}
    <Attribution />
  </div>;
}

const username = currentUsername();
const demo = !username && new URLSearchParams(location.search).get("demo") === "1";
createRoot(document.getElementById("root")).render(username || demo ? <Collection username={username} demo={demo} /> : <Landing />);
