import { useState } from "react";

const papers = [
  { title: "Deterministic Nonperiodic Flow", journal: "Journal of the Atmospheric Sciences", year: 1963,
    topic: "Chaos theory", doi: "10.1175/1520-0469(1963)020<0130:DNF>2.0.CO;2" },
  { title: "The predictability of a flow which possesses many scales of motion", journal: "Tellus", year: 1969,
    topic: "Predictability", doi: "10.1111/j.2153-3490.1969.tb00444.x" },
];

export default function Byline({ full = false }: { full?: boolean }) {
  const [topic, setTopic] = useState("");
  const visible = full ? papers.filter(p => !topic || p.topic === topic) : papers.slice(0, 1);
  return <section aria-label="Historical portfolio example" className="folio">
    <small>Historical example · Atmospheric science</small>
    {full && <>
      <h1>Edward N. Lorenz</h1>
      <p>How far ahead can we forecast the weather? Lorenz studied how small differences in initial conditions change the course of a forecast.</p>
      <div className="topics" aria-label="Filter papers by topic" role="group">
        {["", ...papers.map(p => p.topic)].map(t =>
          <button key={t} aria-pressed={topic === t} onClick={() => setTopic(topic === t ? "" : t)}>{t || "All papers"}</button>)}
      </div>
    </>}
    {visible.map(p => <article key={p.doi}>
      <h2><a href={"https://doi.org/" + encodeURI(p.doi)} target="_blank" rel="noopener noreferrer">{p.title} ↗</a></h2>
      {full ? <strong>Edward N. Lorenz</strong> :
        <a className="byline" href="/demo" aria-label="View Edward N. Lorenz’s example portfolio">Edward N. Lorenz</a>}
      <p><i>{p.journal}</i> · {p.year}</p>
      {full && <span>DOI {p.doi}</span>}
    </article>)}
    {!full && <><a href="/demo">View example portfolio →</a>
      <p>Sample conference listing<br/><strong>Edward N. Lorenz</strong> · lorenz.scholar.name</p></>}
    <span>Illustration based on published work. No affiliation or endorsement.</span>
  </section>;
}
