import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Disc3, Link2, Search } from "lucide-react";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/space-mono/400.css";
import { discogsCollection, discogsRelease, parseUsername, sortOptions, validUsername } from "../shared/collection.js";
import { exampleRecords } from "./demo.js";
import "./styles.css";

const CrateScene = lazy(() => import("./CrateScene.jsx"));
const number = value => new Intl.NumberFormat().format(value);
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
      <a href="/" className="brand"><img src="/crate.svg" alt="" />Crate Room</a>
      {collection && <UsernameForm compact />}
      {!collection && <a href="/?demo=1" className="header-link mono">Example crate <ArrowUpRight size={15} /></a>}
    </div>
  </header>;
}

function Attribution() {
  return <footer className="site-footer wrap">
    <span className="mono"><Disc3 size={15} /> CRATE ROOM</span>
    <p>This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.</p>
  </footer>;
}

function Stage({ records, active, onStep, start = 0, total = records.length }) {
  const startTouch = useRef(null);
  return <section className="stage" aria-label="Record crate">
    <div className="stage-label mono"><span className="red-dot" /> Record crate</div>
    <div className="stage-scene" onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      startTouch.current = event.clientX;
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerUp={event => {
      if (startTouch.current === null) return;
      const delta = startTouch.current - event.clientX;
      startTouch.current = null;
      if (Math.abs(delta) >= 28) onStep(Math.sign(delta));
    }} onPointerCancel={() => { startTouch.current = null; }}>
      <Suspense fallback={<div className="stage-loading mono">Setting up the crate…</div>}>
        <CrateScene records={records} active={active} />
      </Suspense>
    </div>
    <div className="stage-controls">
      <button onClick={() => onStep(-1)} disabled={active <= 0} aria-label="Previous record"><ChevronLeft size={23} /></button>
      <span className="mono stage-count">{records.length ? pad(start + active + 1) : "00"} <i>/</i> {pad(total)}</span>
      <button onClick={() => onStep(1)} disabled={active >= records.length - 1} aria-label="Next record"><ChevronRight size={23} /></button>
    </div>
  </section>;
}

function Landing() {
  const [active, setActive] = useState(0);
  return <><Header /><main className="wrap landing">
    <div className="landing-copy">
      <p className="mono kicker"><Disc3 size={17} /> A COLLECTION YOU CAN DIG THROUGH</p>
      <h1>Out of the sleeves.</h1>
      <p className="intro">Turn any public Discogs collection into a wooden crate you can flip through and share with one link.</p>
      <UsernameForm />
      <a className="landing-demo" href="/?demo=1">Explore the example crate <ArrowDownRight size={17} /></a>
    </div>
    <Stage records={exampleRecords} active={active} onStep={step => setActive(index => Math.min(exampleRecords.length - 1, Math.max(0, index + step)))} />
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
  const [failed, setFailed] = useState(false);
  return <div className="cover">
    {record.cover && !failed
      ? <img src={record.cover} alt={record.title + " cover"} onError={() => setFailed(true)} />
      : <div className="cover-placeholder" style={{ backgroundColor: record.color }}>
        <Disc3 size={34} strokeWidth={1} /><span>{record.title}</span>
      </div>}
  </div>;
}

function RecordDetails({ record }) {
  return <article className="record-details">
    <div className="record-heading">
      <Cover record={record} />
      <div>
        <p className="mono kicker">{[record.format, record.year].filter(Boolean).join(" / ") || "RELEASE"}</p>
        <h2>{record.title}</h2>
        <p className="artist">{record.artist || "Unknown artist"}</p>
      </div>
    </div>
    <div className="record-meta">
      {[record.label, record.catno].filter(Boolean).length > 0 &&
        <p className="pressing mono">{[record.label, record.catno].filter(Boolean).join(" · ")}</p>}
      {record.genres.length > 0 && <ul className="genres">{record.genres.map(genre => <li key={genre}>{genre}</li>)}</ul>}
      {record.id && <a className="source-link" href={discogsRelease(record.id)} target="_blank" rel="noopener">Data provided by Discogs <ArrowUpRight size={14} /></a>}
    </div>
    {record.id && <a className="button primary release-button"
      href={"https://music.apple.com/us/search?" + new URLSearchParams({ term: [record.artist, record.title].filter(Boolean).join(" ") })}
      target="_blank" rel="noopener noreferrer">
      Find on Apple Music <ArrowUpRight size={16} />
    </a>}
  </article>;
}

function Collection({ username, demo }) {
  const [sort, setSort] = useState("added");
  const [query, setQuery] = useState("");
  const [vinylOnly, setVinylOnly] = useState(false);
  const [selected, setSelected] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const { records, page, pages, total, busy, error, request } = useCollection(username, demo, sort);
  const filter = query.trim().toLowerCase();
  const matches = records.filter(record =>
    (!vinylOnly || record.vinyl) && [record.artist, record.title, record.label, record.catno, ...record.genres]
      .some(value => value.toLowerCase().includes(filter)));
  const active = Math.max(0, matches.findIndex(record => record.key === selected));
  const record = matches[active];

  function step(delta) {
    const next = matches[active + delta];
    if (next) setSelected(next.key);
  }

  useEffect(() => {
    function handle(event) {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey ||
        event.target.closest?.("input, textarea, select, audio, [contenteditable]")) return;
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  });

  useEffect(() => {
    document.title = demo ? "Example crate | Crate Room" : "@" + username + " | Crate Room";
  }, [username, demo]);

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
      setShareStatus("Link copied");
    } catch {
      setShareStatus("Copy the URL from your address bar.");
    }
  }

  return <><Header collection /><main className="wrap collection">
    <section className="collection-heading">
      <div>
        <a className="mono back-link" href="/"><ArrowLeft size={14} /> Find a crate</a>
        <h1>{demo ? "Example crate" : "@" + username}</h1>
        <div className="collection-meta">
          {page > 0 && <span className="mono">{number(total)} {total === 1 ? "record" : "records"}</span>}
          {demo ? <span className="mono demo-badge">Sample collection</span>
            : validUsername(username) && <a href={discogsCollection(username)} target="_blank" rel="noopener" className="source-link">
              Data provided by Discogs <ArrowUpRight size={14} />
            </a>}
        </div>
      </div>
      {!demo && page > 0 && <div className="share">
        <button className="button quiet" onClick={share}><Link2 size={17} /> Copy crate link</button>
        <span role="status">{shareStatus}</span>
      </div>}
    </section>

    {error && <div className="notice error" role="alert"><p>{error}</p><div className="actions">
      {validUsername(username) && <button className="button quiet" onClick={() => request(page + 1)}>Try again</button>}
      <a className="button quiet" href="/?demo=1">Open example crate</a>
    </div></div>}
    {busy && page === 0 && <p className="notice" role="status">Opening the collection…</p>}
    {page > 0 && <>
      <div className="crate-layout">
        <Stage records={matches} active={active} onStep={step} total={matches.length} />
        {record ? <RecordDetails key={record.key} record={record} />
          : <div className="record-details empty"><Disc3 size={30} /><h2>{total ? "No matching records" : "An empty crate"}</h2>
            <p>{total ? "Try a different search or load more records below." : "This collection has no records to display."}</p>
          </div>}
      </div>
      {total > 0 && <section className="catalog" aria-labelledby="catalog">
        <div className="catalog-head"><div><h2 id="catalog">In the crate</h2><p>{number(records.length)} of {number(total)} loaded</p></div>
          <div className="catalog-controls">
            <label className="search-field"><Search size={17} /><span className="sr">Search loaded records</span>
              <input type="search" value={query} placeholder="Search loaded records" onChange={event => setQuery(event.target.value)} />
            </label>
            {!demo && <label><span className="sr">Sort records</span><select value={sort} onChange={event => {
              setSelected(""); setSort(event.target.value);
            }}>{Object.entries(sortOptions).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}</select></label>}
            <label className="vinyl"><input type="checkbox" checked={vinylOnly} onChange={event => setVinylOnly(event.target.checked)} /> Vinyl only</label>
          </div>
        </div>
        {matches.length > 0 && <ol className="tracklist">
          {matches.map((item, index) => <li key={item.key}>
            <button className="track" aria-current={index === active ? "true" : undefined} onClick={() => {
              setSelected(item.key);
              document.querySelector(".crate-layout").scrollIntoView({ block: "start" });
            }}>
              <span className="mono track-no">{pad(index + 1)}</span>
              <span className="track-title">{item.title}</span>
              <span className="track-artist">{item.artist}</span>
              <span className="track-year mono">{item.year}</span>
              <span className="track-format mono">{item.format}</span>
              <ChevronRight size={15} />
            </button>
          </li>)}
        </ol>}
        {page < pages && <button className="button load-more" disabled={busy} onClick={() => request(page + 1)}>
          {busy ? "Loading…" : "Load more records"} <ArrowDownRight size={17} />
        </button>}
      </section>}
    </>}
  </main><Attribution /></>;
}

const username = currentUsername();
const demo = !username && new URLSearchParams(location.search).get("demo") === "1";
createRoot(document.getElementById("root")).render(username || demo ? <Collection username={username} demo={demo} /> : <Landing />);
