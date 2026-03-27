import React, { useEffect, useState, useCallback } from 'react';
import { getAnalytics, getRecent, getAlerts } from '../api';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';

const COLORS = ['#22c55e', '#eab308', '#ef4444'];
const SENTIMENT_CLS = { Positive: 'positive', Neutral: 'neutral', Negative: 'negative' };
const LANG_LABELS = { en: 'English', hi: 'Hindi', gu: 'Gujarati', auto: 'Auto', unknown: 'Unknown' };

function SentimentIcon({ sentiment, size = 28 }) {
  if (sentiment === 'Positive') return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#22c55e" />
      <polyline points="7 12.5 10.5 16 17 9" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (sentiment === 'Neutral') return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#eab308" />
      <line x1="8" y1="12" x2="16" y2="12" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
  if (sentiment === 'Negative') return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="11" fill="#ef4444" />
      <line x1="8.5" y1="8.5" x2="15.5" y2="15.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="15.5" y1="8.5" x2="8.5" y2="15.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="10" width="4" height="11" rx="1" fill="#6366f1" />
      <rect x="10" y="6" width="4" height="15" rx="1" fill="#6366f1" />
      <rect x="17" y="2" width="4" height="19" rx="1" fill="#6366f1" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  );
}

function TodayIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6366f1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
      <line x1="12" y1="14" x2="12" y2="18"/>
      <line x1="10" y1="16" x2="14" y2="16"/>
    </svg>
  );
}

function AlertBellIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

/* ── Alert Panel ── */
function AlertPanel({ alerts, onDismiss }) {
  if (!alerts || alerts.length === 0) return null;
  return (
    <div className="alert-panel">
      <div className="alert-panel-header">
        <span className="alert-panel-title"><AlertBellIcon /> {alerts.length} Critical Alert{alerts.length > 1 ? 's' : ''} (last 24h)</span>
        <button className="dismiss-btn" onClick={onDismiss}>✕ Dismiss</button>
      </div>
      <div className="alert-list">
        {alerts.map((a, i) => (
          <div key={a.id || i} className="alert-item">
            <div className="alert-meta">
              {a.submitter_name && <span className="alert-name">👤 {a.submitter_name}</span>}
              {a.topics && a.topics.length > 0 && (
                <span className="alert-topics">{a.topics.map(t => <span key={t} className="alert-tag">{t}</span>)}</span>
              )}
              <span className="alert-score">{Math.round(a.score * 100)}% confidence</span>
              <span className="alert-time">{new Date(a.timestamp).toLocaleTimeString()}</span>
            </div>
            <p className="alert-text">"{a.feedback_text}{a.feedback_text?.length >= 150 ? '…' : ''}"</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [alerts, setAlerts] = useState([]);
  const [alertsDismissed, setAlertsDismissed] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [analytics, recentItems] = await Promise.all([getAnalytics(), getRecent(8)]);
      setData(analytics);
      setRecent(recentItems);
    } catch {
      setError('Could not load analytics. Please ensure the backend is running.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Poll alerts every 30s
  const fetchAlerts = useCallback(async () => {
    try {
      const a = await getAlerts();
      if (a && a.length > 0) { setAlerts(a); setAlertsDismissed(false); }
    } catch { /* silent */ }
  }, []);

  useEffect(() => { fetchData(); fetchAlerts(); }, [fetchData, fetchAlerts]);
  useEffect(() => {
    const id = setInterval(fetchAlerts, 30000);
    return () => clearInterval(id);
  }, [fetchAlerts]);

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Loading analytics...</p>
      </div>
    );
  }

  if (error) {
    return <div className="error-box" style={{ padding: '20px' }}>{error}</div>;
  }

  const pieData = [
    { name: 'Positive', value: data.positive_percentage },
    { name: 'Neutral',  value: data.neutral_percentage  },
    { name: 'Negative', value: data.negative_percentage },
  ];

  // Language comparison chart data
  const langData = (data.by_language || []).map(l => ({
    name: LANG_LABELS[l.language] || l.language,
    Positive: l.positive,
    Neutral:  l.neutral,
    Negative: l.negative,
    count: l.count,
  }));

  return (
    <div className="dashboard-grid">
      {/* ── Alerts ── */}
      {!alertsDismissed && alerts.length > 0 && (
        <AlertPanel alerts={alerts} onDismiss={() => setAlertsDismissed(true)} />
      )}

      {/* ── Stat Cards ── */}
      <div className="stats-row">
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Feedback</div>
            <div className="stat-value">{data.total_feedback}</div>
          </div>
          <div className="stat-icon"><SentimentIcon sentiment="total" size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Today</div>
            <div className="stat-value" style={{ color: '#6366f1' }}>{data.today_count ?? 0}</div>
          </div>
          <div className="stat-icon" style={{ background: '#eef2ff' }}>
            <TodayIcon />
          </div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Positive</div>
            <div className="stat-value" style={{ color: '#22c55e' }}>{data.positive_percentage}%</div>
          </div>
          <div className="stat-icon"><SentimentIcon sentiment="Positive" size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Neutral</div>
            <div className="stat-value" style={{ color: '#eab308' }}>{data.neutral_percentage}%</div>
          </div>
          <div className="stat-icon"><SentimentIcon sentiment="Neutral" size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Negative</div>
            <div className="stat-value" style={{ color: '#ef4444' }}>{data.negative_percentage}%</div>
          </div>
          <div className="stat-icon"><SentimentIcon sentiment="Negative" size={26} /></div>
        </div>
      </div>

      {/* ── Charts row 1 ── */}
      <div className="charts-row">
        <div className="chart-card">
          <h3>Sentiment Distribution</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={pieData} cx="50%" cy="45%" innerRadius={70} outerRadius={110} paddingAngle={5} dataKey="value">
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
              </Pie>
              <Tooltip formatter={(v) => `${v}%`} />
              <Legend verticalAlign="bottom" height={36} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="chart-card">
          <h3>Volume Comparison</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={pieData} margin={{ top: 16, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 13 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip formatter={(v) => `${v}%`} cursor={{ fill: '#F3F4F6' }} />
              <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── Language Comparison chart ── */}
      {langData.length > 1 && (
        <div className="chart-card" style={{ marginBottom: 20 }}>
          <h3>Sentiment by Language</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={langData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 13 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} tickFormatter={(v) => `${v}%`} />
              <Tooltip formatter={(v, name) => [`${v}%`, name]} cursor={{ fill: '#F3F4F6' }} />
              <Legend />
              <Bar dataKey="Positive" fill="#22c55e" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Neutral"  fill="#eab308" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Negative" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {data.top_emotions && data.top_emotions.length > 0 && (
        <div className="chart-card" style={{ marginBottom: 20 }}>
          <h3>Top Emotions</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.top_emotions} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 12 }} />
              <Tooltip cursor={{ fill: '#F3F4F6' }} />
              <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* ── Recent Feedback Feed ── */}
      {recent.length > 0 && (
        <div className="recent-section">
          <div className="recent-header">
            <h3>Recent Feedback</h3>
            <button className="refresh-btn" onClick={fetchData}>
              <RefreshIcon /> Refresh
            </button>
          </div>
          <div className="recent-list">
            {recent.map((item) => (
              <div key={item.id} className={`recent-item ${SENTIMENT_CLS[item.sentiment] || ''}`}>
                <span className="recent-emoji"><SentimentIcon sentiment={item.sentiment} size={24} /></span>
                <div className="recent-body">
                  <p className="recent-text">{item.feedback_text}{item.feedback_text.length >= 120 ? '…' : ''}</p>
                  <p className="recent-meta">
                    <span className={`sentiment-pill ${SENTIMENT_CLS[item.sentiment] || ''}`}>{item.sentiment}</span>
                    <span className="recent-score">{Math.round(item.score * 100)}% confidence</span>
                    <span className="recent-time">{new Date(item.timestamp).toLocaleString()}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
