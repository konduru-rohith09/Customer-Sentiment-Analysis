import React, { useState } from 'react';
import FeedbackForm from './components/FeedbackForm';
import Dashboard from './components/Dashboard';
import ManageData from './components/ManageData';

function MessageIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>;
}
function ChartIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>;
}
function GridIcon() {
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>;
}

const TABS = [
  { id: 'feedback',  label: 'Submit Feedback', Icon: MessageIcon },
  { id: 'dashboard', label: 'Analytics',       Icon: ChartIcon   },
  { id: 'manage',    label: 'Manage Data',      Icon: GridIcon    },
];

function App() {
  const [activeTab, setActiveTab] = useState('feedback');

  return (
    <div className="app-container">
      <header className="app-header">
        <div>
          <h1>AI Customer Sentiment</h1>
          <p>Real-time multilingual feedback insights</p>
        </div>
        <nav className="tab-group" aria-label="Main navigation">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`tab-btn ${activeTab === id ? 'active' : ''}`}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon /> {label}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {activeTab === 'feedback'  && <FeedbackForm />}
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'manage'    && <ManageData />}
      </main>
    </div>
  );
}

export default App;
