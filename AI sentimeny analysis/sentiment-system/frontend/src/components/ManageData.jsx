import React, { useState, useEffect, useCallback } from 'react';
import { listFeedback, updateFeedback, deleteFeedback, bulkDeleteFeedback } from '../api';

const API_BASE = 'http://localhost:8000/api/sentiment';

const SENTIMENT_CLS = { Positive: 'positive', Neutral: 'neutral', Negative: 'negative' };
const SENTIMENTS    = ['', 'Positive', 'Neutral', 'Negative'];

export default function ManageData() {
  const [data, setData]             = useState({ items: [], total: 0, pages: 1, page: 1 });
  const [loading, setLoading]       = useState(true);
  const [page, setPage]             = useState(1);
  const [search, setSearch]         = useState('');
  const [filterSentiment, setFilterSentiment] = useState('');
  const [editRow, setEditRow]       = useState(null);
  const [editText, setEditText]     = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [error, setError]           = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true); setError('');
      const result = await listFeedback(page, 10, filterSentiment, search);
      setData(result);
    } catch {
      setError('Failed to load feedback records. Ensure the backend is running.');
    } finally {
      setLoading(false);
    }
  }, [page, search, filterSentiment]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const flash = (msg) => { setSuccessMsg(msg); setTimeout(() => setSuccessMsg(''), 3000); };

  const handleExport = (format) => {
    const params = new URLSearchParams({ format });
    if (filterSentiment) params.set('sentiment', filterSentiment);
    const url = `${API_BASE}/export?${params.toString()}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `feedback_export.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const openEdit  = (row) => { setEditRow(row); setEditText(row.feedback_text); };
  const closeEdit = ()    => { setEditRow(null); setEditText(''); };

  const confirmEdit = async () => {
    if (!editText.trim() || editText === editRow.feedback_text) { closeEdit(); return; }
    setEditSaving(true);
    try {
      await updateFeedback(editRow.id, { feedback_text: editText });
      closeEdit(); fetchData();
      flash('Feedback updated and sentiment re-analyzed.');
    } catch { setError('Update failed. Please try again.'); }
    finally  { setEditSaving(false); }
  };

  const confirmDelete = async () => {
    try {
      if (deleteTarget === 'bulk') {
        const res = await bulkDeleteFeedback(filterSentiment);
        flash(`Deleted ${res.deleted_count} record(s).`);
      } else {
        await deleteFeedback(deleteTarget);
        flash('Record deleted.');
      }
      setDeleteTarget(null);
      if (page > 1 && data.items.length === 1) setPage(p => p - 1);
      else fetchData();
    } catch { setError('Delete failed. Please try again.'); }
  };

  return (
    <div className="manage-wrap">

      {/* ── Toolbar ── */}
      <div className="manage-toolbar">
        <div className="toolbar-left">
          <div className="search-box">
            <SearchIcon />
            <input
              type="text"
              placeholder="Search feedback text…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select
            className="filter-select"
            value={filterSentiment}
            onChange={(e) => { setFilterSentiment(e.target.value); setPage(1); }}
          >
            {SENTIMENTS.map(s => <option key={s} value={s}>{s || 'All Sentiments'}</option>)}
          </select>
        </div>
        <div className="toolbar-right">
          <span className="record-count">{data.total} record{data.total !== 1 ? 's' : ''}</span>
          <div className="export-btns">
            <button className="btn-export" onClick={() => handleExport('csv')} title="Download as CSV">
              <DownloadIcon /> CSV
            </button>
            <button className="btn-export" onClick={() => handleExport('json')} title="Download as JSON">
              <DownloadIcon /> JSON
            </button>
          </div>
          <button
            className="btn-danger-outline"
            onClick={() => setDeleteTarget('bulk')}
            disabled={data.total === 0}
          >
            <TrashIcon size={13} /> Delete {filterSentiment || 'All'}
          </button>
        </div>
      </div>

      {/* ── Messages ── */}
      {successMsg && <div className="flash-success">{successMsg}</div>}
      {error      && <div className="error-box">{error}</div>}

      {/* ── Table ── */}
      <div className="table-card">
        {loading ? (
          <div className="loading-container" style={{ border: 'none', boxShadow: 'none' }}>
            <div className="spinner" /><p>Loading records…</p>
          </div>
        ) : data.items.length === 0 ? (
          <div className="empty-state">
            <p>No feedback records found{search || filterSentiment ? ' for your filters' : ''}.</p>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th><th>Feedback Text</th><th>Sentiment</th>
                <th>Confidence</th><th>Language</th><th>Date</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row, i) => (
                <tr key={row.id}>
                  <td className="row-num">{(page - 1) * 10 + i + 1}</td>
                  <td className="text-cell">
                    <span title={row.feedback_text}>
                      {row.feedback_text.length > 80 ? row.feedback_text.slice(0, 80) + '…' : row.feedback_text}
                    </span>
                  </td>
                  <td>
                    <span className={`sentiment-pill ${SENTIMENT_CLS[row.sentiment] || ''}`}>
                      {row.sentiment}
                    </span>
                  </td>
                  <td>{Math.round((row.score || 0) * 100)}%</td>
                  <td>{row.language || '—'}</td>
                  <td className="date-cell">{new Date(row.timestamp).toLocaleDateString()}</td>
                  <td>
                    <div className="action-btns">
                      <button className="btn-edit" onClick={() => openEdit(row)} title="Edit">
                        <PencilIcon />
                      </button>
                      <button className="btn-del" onClick={() => setDeleteTarget(row.id)} title="Delete">
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* ── Pagination ── */}
      {data.pages > 1 && (
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage(1)}>«</button>
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹</button>
          {Array.from({ length: data.pages }, (_, i) => i + 1)
            .filter(p => p === 1 || p === data.pages || Math.abs(p - page) <= 1)
            .reduce((acc, p, idx, arr) => {
              if (idx > 0 && p - arr[idx - 1] > 1) acc.push('…');
              acc.push(p); return acc;
            }, [])
            .map((p, i) =>
              p === '…'
                ? <span key={`e-${i}`} className="page-ellipsis">…</span>
                : <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
            )}
          <button disabled={page >= data.pages} onClick={() => setPage(p => p + 1)}>›</button>
          <button disabled={page >= data.pages} onClick={() => setPage(data.pages)}>»</button>
        </div>
      )}

      {/* ── Edit Modal ── */}
      {editRow && (
        <div className="modal-backdrop" onClick={closeEdit}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>Edit Feedback</h3>
            <p className="modal-sub">Editing will re-analyze the sentiment using the AI model.</p>
            <textarea
              className="modal-textarea"
              value={editText}
              onChange={e => setEditText(e.target.value)}
              rows={5} autoFocus
            />
            <div className="modal-actions">
              <button className="btn-ghost" onClick={closeEdit} disabled={editSaving}>Cancel</button>
              <button className="btn-primary" onClick={confirmEdit} disabled={editSaving || !editText.trim()}>
                {editSaving ? 'Saving…' : <><CheckIcon /> Save &amp; Reanalyze</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirm Modal ── */}
      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-danger-icon-svg"><AlertIcon /></div>
            <h3>Confirm Delete</h3>
            <p className="modal-sub">
              {deleteTarget === 'bulk'
                ? `Delete ${data.total} record(s)${filterSentiment ? ` with sentiment "${filterSentiment}"` : ''}? This cannot be undone.`
                : 'Delete this feedback record? This cannot be undone.'}
            </p>
            <div className="modal-actions" style={{ justifyContent: 'center' }}>
              <button className="btn-ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="btn-danger" onClick={confirmDelete}><TrashIcon size={14} /> Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Icon Components ── */
function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>
  );
}

function TrashIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6"/>
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
      <path d="M10 11v6"/><path d="M14 11v6"/>
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
      <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="7 10 12 15 17 10"/>
      <line x1="12" y1="15" x2="12" y2="3"/>
    </svg>
  );
}
