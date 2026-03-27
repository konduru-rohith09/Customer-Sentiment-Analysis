import axios from 'axios';

const BASE = 'http://localhost:8000';
const SENTIMENT_URL = `${BASE}/api/sentiment`;

// ── Sentiment Analysis ────────────────────────────────────────
export const analyzeFeedback = async (feedbackText, language = 'en', submitterName = '', submitterEmail = '') => {
  const res = await axios.post(`${SENTIMENT_URL}/analyze`, {
    feedback_text: feedbackText,
    language,
    submitter_name: submitterName || null,
    submitter_email: submitterEmail || null,
  });
  return res.data;
};

export const getAnalytics = async () => {
  const res = await axios.get(`${SENTIMENT_URL}/analytics`);
  return res.data;
};

export const getRecent = async (limit = 10) => {
  const res = await axios.get(`${SENTIMENT_URL}/recent?limit=${limit}`);
  return res.data.items;
};

export const getAlerts = async () => {
  const res = await axios.get(`${SENTIMENT_URL}/alerts`);
  return res.data.alerts;
};

// ── CRUD: Feedback Records ────────────────────────────────────
export const listFeedback = async (page = 1, limit = 10, sentiment = '', search = '') => {
  const params = new URLSearchParams({ page, limit });
  if (sentiment) params.append('sentiment', sentiment);
  if (search)    params.append('search', search);
  const res = await axios.get(`${SENTIMENT_URL}/list?${params}`);
  return res.data;
};

export const getFeedbackById = async (id) => {
  const res = await axios.get(`${SENTIMENT_URL}/${id}`);
  return res.data;
};

export const updateFeedback = async (id, payload) => {
  const res = await axios.put(`${SENTIMENT_URL}/${id}`, payload);
  return res.data;
};

export const deleteFeedback = async (id) => {
  const res = await axios.delete(`${SENTIMENT_URL}/${id}`);
  return res.data;
};

export const bulkDeleteFeedback = async (sentiment = '') => {
  const url = sentiment
    ? `${SENTIMENT_URL}/bulk/delete?sentiment=${sentiment}`
    : `${SENTIMENT_URL}/bulk/delete`;
  const res = await axios.delete(url);
  return res.data;
};
