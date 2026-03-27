import React, { useState } from 'react';

function SentimentIcon({ sentiment }) {
  if (sentiment === 'Positive') return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#22c55e" />
      <polyline points="7 12.5 10.5 16 17 9" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (sentiment === 'Neutral') return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#eab308" />
      <line x1="8" y1="12" x2="16" y2="12" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
  if (sentiment === 'Negative') return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#ef4444" />
      <line x1="8.5" y1="8.5" x2="15.5" y2="15.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="15.5" y1="8.5" x2="8.5" y2="15.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#9ca3af" />
      <text x="12" y="17" textAnchor="middle" fill="white" fontSize="14" fontWeight="bold" fontFamily="sans-serif">?</text>
    </svg>
  );
}

const BAR_COLORS = {
  Positive: { bar: '#22c55e', bg: '#dcfce7', label: '#15803d' },
  Neutral:  { bar: '#eab308', bg: '#fef9c3', label: '#a16207' },
  Negative: { bar: '#ef4444', bg: '#fee2e2', label: '#b91c1c' },
};

function ConfidenceBar({ label, value, animate }) {
  const c = BAR_COLORS[label];
  return (
    <div className="explain-bar-row">
      <span className="explain-bar-label" style={{ color: c.label }}>{label}</span>
      <div className="explain-bar-track">
        <div
          className="explain-bar-fill"
          style={{
            width: animate ? `${value}%` : '0%',
            background: c.bar,
            transition: 'width 0.7s cubic-bezier(0.4,0,0.2,1)',
          }}
        />
      </div>
      <span className="explain-bar-pct">{value}%</span>
    </div>
  );
}

export default function ResultCard({ result }) {
  const { sentiment, score, breakdown, keywords, id, topics, suggestions, emotions, language } = result;
  const percentage = Math.round(score * 100);
  const cls = sentiment ? sentiment.toLowerCase() : 'neutral';
  const [open, setOpen] = useState(false);
  const [animated, setAnimated] = useState(false);
  const [copied, setCopied] = useState(false);

  const copyId = () => {
    navigator.clipboard.writeText(id || '').then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  const handleToggle = () => {
    if (!open) {
      setOpen(true);
      setTimeout(() => setAnimated(true), 30); // slight delay lets CSS transition fire
    } else {
      setAnimated(false);
      setOpen(false);
    }
  };

  const hasExplanation = breakdown || (keywords && keywords.length > 0);

  return (
    <div className={`result-card ${cls}`}>
      <div className="result-main">
        <div className="result-left">
          <span className="result-emoji"><SentimentIcon sentiment={sentiment} /></span>
          <div>
            <div className="result-label">{sentiment}</div>
            <div className="result-sub">Sentiment Analysis Result {language ? `· ${language.toUpperCase()}` : ''}</div>
          </div>
        </div>
        <div className="result-score">
          <div className="score-value">{percentage}%</div>
          <div className="score-label">Confidence</div>
        </div>
      </div>

      {/* Submission ID */}
      {id && (
        <div className="submission-id">
          <span>ID: <code>{id.slice(0, 8).toUpperCase()}</code></span>
          <button className="copy-id-btn" onClick={copyId} title="Copy full ID">
            {copied ? <CheckMiniIcon /> : <CopyIcon />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      )}

      {/* Topic Pills */}
      {topics && topics.length > 0 && (
        <div className="topic-pills">
          {topics.map(t => (
            <span key={t} className="topic-pill"><TagIcon />{t}</span>
          ))}
        </div>
      )}

      {emotions && emotions.length > 0 && (
        <div className="emotion-pills">
          {emotions.map((e) => (
            <span key={e.label} className="emotion-pill">
              {e.label} {Math.round((e.score || 0) * 100)}%
            </span>
          ))}
        </div>
      )}

      {/* AI Response Suggestions (Negative only) */}
      {suggestions && suggestions.length > 0 && (
        <SuggestionPanel suggestions={suggestions} />
      )}

      {hasExplanation && (
        <div className="explain-section">
          <button className="explain-toggle" onClick={handleToggle}>
            <ChevronIcon open={open} />
            Why this result?
          </button>

          {open && (
            <div className="explain-body">
              {/* Confidence Bars */}
              {breakdown && (
                <div className="explain-bars">
                  <p className="explain-subtitle">Confidence across all sentiments</p>
                  {['Positive', 'Neutral', 'Negative'].map(s => (
                    <ConfidenceBar key={s} label={s} value={breakdown[s.toLowerCase()]} animate={animated} />
                  ))}
                </div>
              )}

              {/* Key Signal Words */}
              {keywords && keywords.length > 0 && (
                <div className="explain-keywords">
                  <p className="explain-subtitle">Key signal words detected</p>
                  <div className="keyword-pills">
                    {keywords.map((kw, i) => (
                      <span key={i} className={`keyword-pill ${kw.type}`}>
                        {kw.type === 'positive'
                          ? <PositiveIcon />
                          : <NegativeIcon />
                        }
                        {kw.word}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Suggestion Panel ── */
function SuggestionPanel({ suggestions }) {
  const [open, setOpen] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const copy = (text, i) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIdx(i);
      setTimeout(() => setCopiedIdx(null), 1500);
    });
  };
  return (
    <div className="suggestion-section">
      <button className="explain-toggle suggestion-toggle" onClick={() => setOpen(v => !v)}>
        <BotIcon />
        Suggested responses ({suggestions.length})
        <ChevronSmallIcon open={open} />
      </button>
      {open && (
        <div className="suggestion-list">
          {suggestions.map((s, i) => (
            <div key={i} className="suggestion-item">
              <p className="suggestion-text">{s}</p>
              <button className="copy-id-btn" onClick={() => copy(s, i)}>
                {copiedIdx === i ? <CheckMiniIcon /> : <CopyIcon />}
                {copiedIdx === i ? 'Copied!' : 'Copy'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Icons ── */
function ChevronIcon({ open }) {
  return (
    <svg
      width="14" height="14" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.25s ease', flexShrink: 0 }}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function ChevronSmallIcon({ open }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease', flexShrink: 0 }}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}
function TagIcon() {
  return <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;
}
function BotIcon() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><line x1="12" y1="15" x2="12" y2="17"/></svg>;
}
function PositiveIcon() {
  return <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
}
function NegativeIcon() {
  return <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>;
}
function CopyIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
}
function CheckMiniIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>;
}
