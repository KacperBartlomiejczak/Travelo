import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../components/Icon';
import {
  DEMO_CODE,
  GROUP_IDS,
  GROUPS,
  TONE,
  TRAVELLERS,
  cleanCode,
  cleanName,
  initialOf,
  shownName,
  summarize,
  toggleTag,
  type GroupId,
  type TagId,
} from '../demo/friends';
import type { Dict } from '../i18n/pl';

const GROUP_ICON: Record<GroupId, IconName> = { fun: 'night', nature: 'nature', culture: 'culture', food: 'food', active: 'adventure', relax: 'relax' };
// Groups below 1200 px: the design shows only three of the six, so the panel stays short on a phone
const WIDE_ONLY: readonly GroupId[] = ['fun', 'active', 'relax'];
const COPIED_MS = 2200;

export function Friends({ dict }: { dict: Dict }) {
  const f = dict.home.friends;
  const [picked, setPicked] = useState<TagId[]>(['mountains_hiking', 'street_food']);
  const [name, setName] = useState('Ola');
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLSpanElement>(null);
  const copyTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const { has, counts, ranked, top } = summarize(picked);
  const shown = shownName(name, f.defaultName);

  const flash = () => {
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  };
  // If the clipboard is refused the code is only selected, ready for Ctrl+C, and nothing claims it was copied
  const selectCode = () => {
    const el = codeRef.current;
    if (!el) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(DEMO_CODE);
      flash();
    } catch {
      selectCode();
    }
  };
  // Set in an effect, not read during render, so the first client render matches the prerendered HTML.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator.share === 'function'), []);
  const share = async () => {
    try {
      await navigator.share({ text: f.codeCard.shareText.replace('{code}', DEMO_CODE) });
    } catch {
      // Cancelled or refused: nothing else happens; the Copy button is next to it
    }
  };

  return (
    <section id="friends" className="wrap sec" aria-labelledby="friends-title">
      <div className="sec-head split">
        <h2 id="friends-title" className="h-sec">
          <span className="h-line">{f.title1}</span> <span className="h-line">{f.title2}</span>
        </h2>
        <p className="lead">{f.lead}</p>
      </div>
      <div className="friends-panel">
        <div className="card fcard">
          <h3 className="d-h4">{f.defaultName}</h3>
          <div className="field">
            <label htmlFor="friend-code">
              {f.codeLabel} <span className="d-tertiary">{f.optional}</span>
            </label>
            <div className="input">
              <input id="friend-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} autoComplete="off" spellCheck={false} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="friend-name">{f.nameLabel}</label>
            <div className="input">
              <input id="friend-name" value={name} onChange={(e) => setName(cleanName(e.target.value))} autoComplete="off" />
            </div>
          </div>
          <div className="field field--chips" role="group" aria-labelledby="friend-likes">
            <span id="friend-likes" className="lbl">
              {f.likes}
            </span>
            {GROUP_IDS.map((g) => (
              <div key={g} className={`igroup${WIDE_ONLY.includes(g) ? ' m-hide' : ''}`}>
                <span className="d-label d-muted">{f.groups[g]}</span>
                <div>
                  {GROUPS[g].map((tag) => (
                    <button key={tag} type="button" className="chip-hit" aria-pressed={picked.includes(tag)} onClick={() => setPicked((p) => toggleTag(p, tag))}>
                      <span className={`dchip ${TONE[g]}`}>
                        <Icon name="check" size={14} />
                        <span>{f.tags[tag]}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="friends-side">
          <div className="card fcard fcard--tight">
            <div className="pcard-h">
              <Icon name="users" />
              <h3 className="d-h4">{f.travellers.title}</h3>
            </div>
            <ul className="travs">
              {TRAVELLERS.map((t) => (
                <li key={t.id} className="trav">
                  <span className="pav" aria-hidden="true">
                    {initialOf(t.name)}
                  </span>
                  <div>
                    <span className="trav-n">
                      {t.name}
                      {t.you && <span className="d-caption d-muted"> · {f.travellers.you}</span>}
                    </span>
                    <div className="ibs">
                      {t.groups.map((g) => (
                        <span key={g} className={`ibadge ${TONE[g]}`}>
                          <Icon name={GROUP_ICON[g]} size={14} />
                          {f.groups[g]}
                        </span>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
              <li className="trav">
                <span className="pav" aria-hidden="true">
                  {initialOf(shown)}
                </span>
                <div>
                  <span className="trav-n">{shown}</span>
                  <div className="ibs">
                    {GROUP_IDS.filter((g) => has[g]).map((g) => (
                      <span key={g} className={`ibadge ${TONE[g]}`}>
                        <Icon name={GROUP_ICON[g]} size={14} />
                        {f.groups[g]}
                      </span>
                    ))}
                  </div>
                </div>
              </li>
            </ul>
            <div className="shared">
              <div className="share-bar" aria-hidden="true">
                {ranked.map((g) => (
                  <i key={g} className={TONE[g]} data-n={counts[g]} />
                ))}
              </div>
              <span className="d-label num">{f.travellers.shared.replace('{group}', f.groups[top]).replace('{n}', String(counts[top]))}</span>
            </div>
          </div>
          <div className="fcode">
            <div className="fcode-row">
              <div className="fcode-text">
                <span className="d-label d-muted">{f.codeCard.label}</span>
                <span ref={codeRef} className="code num">
                  {DEMO_CODE}
                </span>
              </div>
              <button type="button" className="icon-btn tile-btn copy-btn" aria-label={copied ? f.codeCard.copied : f.codeCard.copy} data-on={copied} onClick={() => void copy()}>
                <Icon name="copy" />
                <Icon name="check" />
              </button>
              {canShare && (
                <button type="button" className="icon-btn tile-btn" aria-label={f.codeCard.share} onClick={() => void share()}>
                  <Icon name="share" />
                </button>
              )}
            </div>
            <p className="d-caption d-muted">{f.codeCard.ready}</p>
            <span className="sr" role="status">
              {copied ? f.codeCard.copied : ''}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
