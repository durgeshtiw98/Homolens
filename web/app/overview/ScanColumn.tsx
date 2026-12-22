'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { listXrays, type XrayStored } from '../xray/storage';

const MAX_XRAYS = 3;
const day = (iso: string) => {
  const d = new Date(iso);
  return isNaN(+d) ? 'Date unknown' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Every scan in one column: saved X-rays by date, then the public CT and MRI samples, which have no date. */
export default function ScanColumn() {
  const [xrays, setXrays] = useState<XrayStored[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [newest, setNewest] = useState(true);
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    void listXrays().then((rows) => { if (alive) setXrays(rows); }).catch(() => { if (alive) { setFailed(true); setXrays([]); } });
    return () => { alive = false; };
  }, []);

  // The latest few are always the ones shown; the toggle only changes their order.
  const shown = useMemo(() => {
    const latest = (xrays ?? []).slice(0, MAX_XRAYS);
    return newest ? latest : [...latest].reverse();
  }, [xrays, newest]);

  useEffect(() => {
    const made = Object.fromEntries((xrays ?? []).slice(0, MAX_XRAYS).map((x) => [x.id, URL.createObjectURL(x.file)]));
    setUrls(made);
    return () => Object.values(made).forEach((u) => URL.revokeObjectURL(u));
  }, [xrays]);

  return (
    <aside className="ov-card ov-scans" aria-labelledby="ov-scans-title">
      <header className="ov-card-head">
        <h2 id="ov-scans-title">Scans</h2>
        {shown.length > 1 && <button type="button" className="ov-text-btn" onClick={() => setNewest(!newest)}>{newest ? 'Newest first' : 'Oldest first'}</button>}
      </header>

      {xrays === null && <div className="ov-scan ov-scan-empty"><p>Loading X-rays…</p></div>}
      {xrays?.length === 0 && (
        <Link href="/xray" className="ov-scan ov-scan-empty">
          <b>Chest X-ray</b>
          <p>{failed ? 'Saved X-rays could not be opened in this browser.' : 'No X-ray saved yet.'}</p>
          <span className="ov-scan-go">Analyze an X-ray</span>
        </Link>
      )}
      {shown.map((x) => (
        <Link key={x.id} href="/xray" className="ov-scan">
          <span className="ov-scan-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {urls[x.id] && <img src={urls[x.id]} alt="" />}
            <i>Your scan</i>
          </span>
          <span className="ov-scan-body">
            <b>Chest X-ray</b>
            <small>{day(x.savedAt)}</small>
            <span className="ov-scan-out">Model output: {x.result.classification} {(x.result.classification === 'Pneumonia' ? x.result.pneumonia : x.result.normal).toFixed(0)}%</span>
          </span>
        </Link>
      ))}

      <Link href="/ct" className="ov-scan">
        <span className="ov-scan-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/scan-previews/ct.jpg" alt="" />
          <i className="is-sample">Public sample</i>
        </span>
        <span className="ov-scan-body"><b>CT, chest</b><small>Not your scan. TotalSegmentator, CC BY 4.0</small></span>
      </Link>
      <Link href="/mri" className="ov-scan">
        <span className="ov-scan-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/scan-previews/mri.jpg" alt="" />
          <i className="is-sample">Public sample</i>
        </span>
        <span className="ov-scan-body"><b>MRI, brain</b><small>Not your scan. MNI152 reference template</small></span>
      </Link>
      <p className="ov-fine">The X-ray output comes from a research model. It is not a diagnosis.{(xrays?.length ?? 0) > MAX_XRAYS && <> Showing the latest {MAX_XRAYS} of {xrays!.length}. <Link href="/xray">See all</Link></>}</p>
    </aside>
  );
}
