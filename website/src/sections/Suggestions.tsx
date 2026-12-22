import { useEffect, useReducer, useRef } from 'react';
import { Icon } from '../components/Icon';
import { TRAVELLERS, initialOf } from '../demo/friends';
import { INITIAL, REASON_IDS, THINK_MS, mapsUrl, reduce } from '../demo/rebuild';
import type { Dict } from '../i18n/pl';

// The evening is for these three; Kuba is the organizer
const EVENING_FOR = TRAVELLERS.filter((t) => ['anna', 'marek', 'tomek'].includes(t.id));

// Gradient for the AI sparkle: CSS strokes reference it as url(#ai-stroke)
function AiStrokeDefs() {
  return (
    <svg className="svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="ai-stroke" gradientUnits="userSpaceOnUse" x1="2" y1="12" x2="22" y2="12">
          <stop offset="0" stopColor="var(--brand-emerald)" />
          <stop offset="0.48" stopColor="var(--ai-teal)" />
          <stop offset="1" stopColor="var(--ai-violet)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

type CardProps = { dict: Dict; id: string; name: string; address: string; why: string; query: string; names: string };

function EveningCard({ dict, id, name, address, why, query, names }: CardProps) {
  const s = dict.home.suggestions;
  return (
    <>
      <article className="ai-card plan-card" aria-labelledby={id}>
        <span className="ai-badge">
          <Icon name="spark" size={16} className="ai-spark" />
          {s.aiLabel}
        </span>
        <h4 id={id} className="d-h4">
          {name}
        </h4>
        <p className="d-caption d-muted addr">
          <Icon name="pin" size={14} />
          {address}
        </p>
        <div className="why">
          <p className="d-body d-muted">{why}</p>
          <a className="icon-btn" href={mapsUrl(query)} target="_blank" rel="noopener noreferrer" aria-label={s.openInMaps.replace('{place}', name)}>
            <Icon name="out" />
          </a>
        </div>
      </article>
      <div className="av-row">
        <span className="av-stack" role="img" aria-label={s.forPeople.replace('{names}', names)}>
          {EVENING_FOR.map((t) => (
            <span key={t.id} className="pav pav--sm">
              {initialOf(t.name)}
            </span>
          ))}
        </span>
      </div>
    </>
  );
}

export function Suggestions({ dict }: { dict: Dict }) {
  const s = dict.home.suggestions;
  const r = s.rebuild;
  const [state, dispatch] = useReducer(reduce, INITIAL);
  const { step, reasons, asked } = state;
  const acts = useRef<HTMLDivElement>(null);
  const askBtn = useRef<HTMLButtonElement>(null);
  const replaceBtn = useRef<HTMLButtonElement>(null);
  const resetBtn = useRef<HTMLButtonElement>(null);
  const names = EVENING_FOR.map((t) => t.name).join(', ');
  const thinking = step === 'thinking';
  const noReason = !REASON_IDS.some((id) => reasons[id]);

  // The AI "works" for one pulse; leaving the step (reset, unmount) clears the timer, so a late one never fires
  useEffect(() => {
    if (!thinking) return;
    const t = window.setTimeout(() => dispatch({ type: 'thought' }), THINK_MS);
    return () => window.clearTimeout(t);
  }, [thinking]);

  // The button that was pressed leaves the screen: focus moves to the one that takes its place, but only
  // if focus was on an action button. A chip or anything outside the card keeps its focus.
  const prevStep = useRef(step);
  useEffect(() => {
    if (prevStep.current === step) return;
    prevStep.current = step;
    if (!acts.current?.contains(document.activeElement)) return;
    const next = step === 'preview' ? replaceBtn : step === 'done' ? resetBtn : step === 'form' ? askBtn : null;
    next?.current?.focus({ preventScroll: true });
  }, [step]);

  const alt = step === 'preview' || step === 'done';
  const status = thinking ? r.thinking : step === 'preview' ? r.preview : step === 'done' ? r.done : '';
  const askedAnswer = asked ? s.reasons[asked].answer : '';

  return (
    <section id="suggestions" className="wrap sec suggest" aria-labelledby="suggestions-title" data-alt={alt} data-thinking={thinking}>
      <AiStrokeDefs />
      <div className="sec-head">
        <h2 id="suggestions-title" className="h-sec">
          <span className="h-line">{s.title1}</span> <span className="h-line">{s.title2}</span>
        </h2>
        <p className="lead">{s.lead}</p>
      </div>
      <div className="day">
        <h3 className="d-label d-muted slotname">{s.evening}</h3>
        <div className="trow">
          <div className="rail" aria-hidden="true">
            <i className="node-ai" />
          </div>
          <div className="tcol">
            <div className="swap">
              <div className="st st-old">
                <EveningCard dict={dict} id="evening-old" name={s.goldenRoof.name} address={s.goldenRoof.address} why={s.goldenRoof.why} query="Goldenes Dachl Innsbruck" names={names} />
              </div>
              <div className="st st-new">
                <EveningCard dict={dict} id="evening-new" name={s.treibhaus.name} address={s.treibhaus.address} why={askedAnswer} query="Treibhaus Innsbruck" names={names} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="replan" role="group" aria-labelledby="replan-title">
        <div className="re-head">
          <Icon name="redo" />
          <h4 id="replan-title" className="d-h4">
            {r.title}
          </h4>
          <span className="pro d-caption">{dict.nav.pro}</span>
        </div>
        <p className="d-body d-muted stack">
          <span data-on={step === 'form' || thinking}>{r.changing}</span>
          <span data-on={step === 'preview'}>{r.confirm}</span>
          <span data-on={step === 'done'}>{r.done}</span>
        </p>
        <div className="re-why" role="group" aria-labelledby="replan-why">
          <span id="replan-why" className="d-label">
            {r.whatChanged}
          </span>
          <div>
            {REASON_IDS.map((id) => (
              <button key={id} type="button" className="chip-hit" aria-pressed={reasons[id]} aria-disabled={thinking} onClick={() => dispatch({ type: 'toggle', reason: id })}>
                <span className="dchip reason">
                  <Icon name="check" size={14} />
                  <span>{s.reasons[id].label}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
        <span className="sr" role="status">
          {status}
        </span>
        <div ref={acts} className="re-acts">
          <div data-on={step === 'form' || thinking}>
            <button ref={askBtn} type="button" className="btn-ai" aria-disabled={thinking || noReason} data-none={noReason} onClick={() => dispatch({ type: 'ask' })}>
              <span>
                <Icon name="spark" size={18} className="ai-spark" />
                <span className="stack">
                  <span data-on={!thinking}>{r.show}</span>
                  <span data-on={thinking}>{r.thinking}</span>
                </span>
              </span>
            </button>
          </div>
          <div data-on={step === 'preview'}>
            <button ref={replaceBtn} type="button" className="btn btn-primary take" onClick={() => dispatch({ type: 'replace' })}>
              {r.replace}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => dispatch({ type: 'keep' })}>
              {r.keep}
            </button>
          </div>
          <div data-on={step === 'done'}>
            <button ref={resetBtn} type="button" className="btn btn-secondary" onClick={() => dispatch({ type: 'reset' })}>
              {r.reset}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
