import React, { useState, useRef, useCallback, useEffect } from 'react';
import { analyzeFeedback } from '../api';
import ResultCard from './ResultCard';
import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000/api/sentiment';
const MAX_CHARS = 1000;
const MIN_CHARS = 10;

const isTesseractMsg = (msg) =>
  typeof msg === 'string' && msg.toLowerCase().includes('tesseract');

/* ── Language detection by Unicode script ─────────────────────────────────── */
function detectLanguage(text) {
  if (!text || text.trim().length < 4) return null;
  const devanagari = /[\u0900-\u097F]/;
  const gujarati   = /[\u0A80-\u0AFF]/;
  if (gujarati.test(text))   return { code: 'gu', label: 'Gujarati' };
  if (devanagari.test(text)) return { code: 'hi', label: 'Hindi' };
  return { code: 'en', label: 'English' };
}

/* ── Sentiment colour helpers ─────────────────────────────────────────────── */
const PREVIEW_STYLE = {
  Positive: { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0' },
  Neutral:  { bg: '#fef9c3', color: '#a16207', border: '#fde68a' },
  Negative: { bg: '#fee2e2', color: '#b91c1c', border: '#fecaca' },
};

export default function FeedbackForm() {
  const [text, setText] = useState('');
  const [language, setLanguage] = useState('en');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [activeTab, setActiveTab] = useState('text');
  const [dragOver, setDragOver] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePreview, setFilePreview] = useState(null);

  // Live sentiment preview state
  const [preview, setPreview] = useState(null);  // { sentiment, score }
  const [previewLoading, setPreviewLoading] = useState(false);
  const previewTimerRef = useRef(null);

  // Language detection badge (shown when language = 'auto')
  const detectedLang = language === 'auto' ? detectLanguage(text) : null;

  const fileRef = useRef();

  // User profile (optional)
  const [submitterName, setSubmitterName] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [showProfile, setShowProfile] = useState(false);

  /* ── Live sentiment preview (debounced 800ms) ───────────────────────────── */
  useEffect(() => {
    if (text.trim().length < MIN_CHARS) { setPreview(null); return; }
    clearTimeout(previewTimerRef.current);
    setPreviewLoading(true);
    previewTimerRef.current = setTimeout(async () => {
      try {
        const res = await axios.post(`${API_BASE_URL}/preview`, { feedback_text: text });
        setPreview(res.data);
      } catch {
        setPreview(null);
      } finally {
        setPreviewLoading(false);
      }
    }, 800);
    return () => clearTimeout(previewTimerRef.current);
  }, [text]);

  /* ── Text submit ─────────────────────────────────────────────────────────── */
  const handleTextSubmit = async (e) => {
    e?.preventDefault();
    if (!text.trim() || text.trim().length < MIN_CHARS) return;
    setLoading(true); setError(''); setResult(null); setPreview(null); setSuccessMsg('');
    try {
      const data = await analyzeFeedback(text, language, submitterName, submitterEmail);
      setResult(data);
      setText('');
      setSuccessMsg('Feedback submitted and analyzed successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to analyze. Please ensure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  /* Ctrl+Enter shortcut */
  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleTextSubmit();
  };

  /* ── File upload ─────────────────────────────────────────────────────────── */
  const uploadFile = async (file) => {
    if (!file) return;
    setLoading(true); setError(''); setResult(null); setSuccessMsg('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(`${API_BASE_URL}/analyze/file`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setResult(res.data);
      setSelectedFile(null);
      setFilePreview(null);
      setSuccessMsg('File analyzed successfully!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err) {
      const detail = err.response?.data?.detail || 'File analysis failed. Make sure the backend is running.';
      setError(detail);
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelect = (file) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/bmp', 'image/tiff'];
    if (!allowed.includes(file.type)) {
      setError('Unsupported file type. Please upload a PDF or image (PNG, JPG, WEBP, BMP, TIFF).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File too large. Maximum size is 10 MB.');
      return;
    }
    setError('');
    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      setFilePreview(URL.createObjectURL(file));
    } else {
      setFilePreview(null);
    }
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }, []);

  const onDragOver = (e) => { e.preventDefault(); setDragOver(true); };
  const onDragLeave = () => setDragOver(false);

  const charCount = text.length;
  const tooShort = text.trim().length > 0 && text.trim().length < MIN_CHARS;
  const canSubmit = !loading && text.trim().length >= MIN_CHARS && charCount <= MAX_CHARS;

  return (
    <div className="form-card">
      <h2>Share Your Feedback</h2>
      <p>Submit text feedback or upload a PDF / image for instant AI sentiment analysis.</p>

      {/* Mode Tabs */}
      <div className="input-tab-group" role="tablist">
        <button
          type="button"
          aria-pressed={activeTab === 'text'}
          aria-selected={activeTab === 'text'}
          role="tab"
          className={`input-tab-btn ${activeTab === 'text' ? 'active' : ''}`}
          onClick={() => { setActiveTab('text'); setResult(null); setError(''); setPreview(null); setSuccessMsg(''); }}
        >
          <TextIcon /> Text Feedback
        </button>
        <button
          type="button"
          aria-pressed={activeTab === 'file'}
          aria-selected={activeTab === 'file'}
          role="tab"
          className={`input-tab-btn ${activeTab === 'file' ? 'active' : ''}`}
          onClick={() => { setActiveTab('file'); setResult(null); setError(''); setPreview(null); setSuccessMsg(''); }}
        >
          <UploadIcon /> Upload File
        </button>
      </div>

      {/* ── TEXT MODE ── */}
      {activeTab === 'text' && (
        <form onSubmit={handleTextSubmit}>
          {/* Success toast */}
          {successMsg && (
            <div className="success-toast" role="status">
              <CheckCircleIcon /> {successMsg}
            </div>
          )}
          {/* Language selector */}
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <label htmlFor="language-select">Language</label>
              {detectedLang && (
                <span className="lang-badge">
                  <GlobeIcon /> Detected: {detectedLang.label}
                </span>
              )}
            </div>
            <select
              id="language-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              aria-label="Select language for sentiment analysis"
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="gu">Gujarati</option>
              <option value="auto">Auto-detect</option>
            </select>
          </div>

          {/* Textarea with char counter */}
          <div className="form-group">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <label htmlFor="feedback-text">Your Feedback</label>
              <span className={`char-counter ${charCount > MAX_CHARS ? 'over' : charCount > MAX_CHARS * 0.85 ? 'warn' : ''}`}>
                {charCount} / {MAX_CHARS}
              </span>
            </div>
            <textarea
              id="feedback-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Your feedback..."
              maxLength={MAX_CHARS + 50}
              aria-describedby="feedback-hint"
            />
            <p className="field-hint" id="feedback-hint">Use Ctrl+Enter to submit quickly.</p>
            {tooShort && (
              <p className="field-hint">Min. {MIN_CHARS} characters required ({MIN_CHARS - text.trim().length} more needed)</p>
            )}
          </div>

          {/* Live sentiment preview */}
          {(preview || previewLoading) && text.trim().length >= MIN_CHARS && (
            <div className="live-preview">
              <span className="live-preview-label">
                <PulseIcon /> Live preview
              </span>
              {previewLoading ? (
                <span className="live-preview-badge" style={{ background: '#f3f4f6', color: '#6b7280' }}>
                  <span className="spinner" style={{ width: 10, height: 10, borderWidth: 1.5, display: 'inline-block' }} />
                  Analyzing...
                </span>
              ) : preview && (
                <span
                  className="live-preview-badge"
                  style={{
                    background: PREVIEW_STYLE[preview.sentiment]?.bg,
                    color: PREVIEW_STYLE[preview.sentiment]?.color,
                    border: `1px solid ${PREVIEW_STYLE[preview.sentiment]?.border}`,
                  }}
                >
                  {preview.sentiment} · {Math.round(preview.score * 100)}%
                </span>
              )}
            </div>
          )}

          {error && <div className="error-box">{error}</div>}

          {/* Optional user profile */}
          <div className="profile-section">
            <button
              type="button"
              className="profile-toggle"
              onClick={() => setShowProfile(v => !v)}
            >
              <UserIcon /> Your details (optional)
              <span className="profile-chevron" style={{ transform: showProfile ? 'rotate(180deg)' : 'rotate(0deg)' }}>▾</span>
            </button>
            {showProfile && (
              <div className="profile-fields">
                <div className="profile-row">
                  <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                    <label htmlFor="submitter-name" style={{ fontSize: '0.8rem' }}>Name</label>
                    <input
                      id="submitter-name"
                      type="text"
                      placeholder="Your name"
                      value={submitterName}
                      onChange={e => setSubmitterName(e.target.value)}
                      className="profile-input"
                    />
                  </div>
                  <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                    <label htmlFor="submitter-email" style={{ fontSize: '0.8rem' }}>Email</label>
                    <input
                      id="submitter-email"
                      type="email"
                      placeholder="your@email.com"
                      value={submitterEmail}
                      onChange={e => setSubmitterEmail(e.target.value)}
                      className="profile-input"
                    />
                  </div>
                </div>
                <p className="field-hint">Your details are optional and won't be shared publicly.</p>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="submit-btn"
            disabled={!canSubmit}
            title={tooShort ? `Need at least ${MIN_CHARS} characters` : charCount > MAX_CHARS ? 'Text too long' : ''}
          >
            {loading ? (
              <><span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> Analyzing...</>
            ) : (
              <><SendIcon /> Submit Feedback</>
            )}
          </button>
          {!canSubmit && !loading && text.length > 0 && (
            <p className="field-hint" style={{ textAlign: 'center', marginTop: 6 }}>
              {tooShort ? `${MIN_CHARS - text.trim().length} more characters needed` : ''}
              {charCount > MAX_CHARS ? `${charCount - MAX_CHARS} characters over limit` : ''}
            </p>
          )}
        </form>
      )}

      {/* ── FILE UPLOAD MODE ── */}
      {activeTab === 'file' && (
        <div>
          {/* Drop Zone */}
          <div
            className={`drop-zone ${dragOver ? 'drag-over' : ''} ${selectedFile ? 'has-file' : ''}`}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => fileRef.current.click()}
            role="button"
            aria-label="File upload drop zone"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && fileRef.current.click()}
          >
            <input
              ref={fileRef}
              id="file-upload-input"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp,.tiff"
              aria-label="Upload a PDF or image file for sentiment analysis"
              style={{ display: 'none' }}
              onChange={(e) => { if (e.target.files[0]) handleFileSelect(e.target.files[0]); }}
            />
            {selectedFile ? (
              <div className="file-selected">
                {filePreview ? (
                  <img src={filePreview} alt="preview" className="file-preview-img" />
                ) : (
                  <div className="file-type-icon"><FilePdfIcon /></div>
                )}
                <div className="file-info">
                  <p className="file-name">{selectedFile.name}</p>
                  <p className="file-size">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                </div>
                <button
                  className="remove-file-btn"
                  onClick={(e) => { e.stopPropagation(); setSelectedFile(null); setFilePreview(null); setError(''); }}
                  title="Remove file"
                >✕</button>
              </div>
            ) : (
              <div className="drop-placeholder">
                <div className="drop-icon-svg"><UploadCloudIcon /></div>
                <p className="drop-title">Drop your file here or <span className="drop-link">browse</span></p>
                <p className="drop-hint">PDF, PNG, JPG, WEBP, BMP, TIFF · Max 10 MB</p>
              </div>
            )}
          </div>

          {/* OCR tip for images */}
          {selectedFile?.type?.startsWith('image/') && (
            <div className="info-box" style={{ marginTop: 12 }}>
              <InfoIcon />
              <span>
                <strong>Best results with clear, printed text</strong> — e.g. screenshots, receipts, typed documents.
                Handwritten or blurry images may produce inaccurate sentiment.{' '}
                <strong>PDF files</strong> with selectable text skip OCR entirely and are always more accurate.
              </span>
            </div>
          )}

          {error && (
            isTesseractMsg(error)
              ? <div className="warning-box" style={{ marginTop: 12 }}><strong>Image OCR not available.</strong> {error}</div>
              : <div className="error-box" style={{ marginTop: 12 }}>{error}</div>
          )}

          <button
            type="button"
            className="submit-btn"
            style={{ marginTop: 16 }}
            disabled={loading || !selectedFile}
            onClick={() => uploadFile(selectedFile)}
          >
            {loading ? (
              <><span className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} /> Analyzing File...</>
            ) : (
              <><SearchIcon size={16} /> Analyze File</>
            )}
          </button>
        </div>
      )}

      {result && <ResultCard result={result} />}
    </div>
  );
}

/* ── SVG Icons ── */
function TextIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/>
      <line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/>
    </svg>
  );
}
function UploadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
      <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
    </svg>
  );
}
function FilePdfIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
    </svg>
  );
}
function UploadCloudIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/>
      <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/>
    </svg>
  );
}
function SearchIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>
  );
}
function SendIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13"></line>
      <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
    </svg>
  );
}
function InfoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" y1="8" x2="12" y2="8"/>
      <line x1="12" y1="12" x2="12" y2="16"/>
    </svg>
  );
}
function GlobeIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"/>
      <line x1="2" y1="12" x2="22" y2="12"/>
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
    </svg>
  );
}
function PulseIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
  );
}
function CheckCircleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
      <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
  );
}
function UserIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  );
}
