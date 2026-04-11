import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useProfile } from '../context/ProfileContext'
import InterviewTab from '../components/InterviewTab'
import ResumeHelper from './tabs/ResumeHelper'
import Networking from './tabs/Networking'
import Jobs from './tabs/Jobs'
import Profile from './tabs/Profile'

const TABS = [
  { id: 'interview', label: 'AI Mock Interview', iconClass: 'interview-icon' },
  { id: 'resume', label: 'Resume Helper', iconClass: 'resume-icon' },
  { id: 'networking', label: 'Networking', iconClass: 'network-icon', premium: true },
  { id: 'jobs', label: 'Job Finder', iconClass: 'jobs-icon' },
  { id: 'profile', label: 'Profile', iconClass: 'profile-icon' },
]

function TabContent({ tab }) {
  switch (tab) {
    case 'interview': return <InterviewTab />
    case 'resume': return <ResumeHelper />
    case 'networking': return <Networking />
    case 'jobs': return <Jobs />
    case 'profile': return <Profile />
    default: return null
  }
}

export default function Dashboard({ session }) {
  const [activeTab, setActiveTab] = useState('interview')
  const { loading } = useProfile()

  if (loading) {
    return (
      <div className="app" style={{ gridTemplateColumns: '1fr' }}>
        <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
          <p style={{ color: 'var(--muted)' }}>Loading profile...</p>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <aside className="sidebar" aria-label="InterviewSim sections">
        <a className="brand nav-link" href="#" onClick={(e) => { e.preventDefault(); setActiveTab('interview') }}>
          <span className="brand-mark">IS</span>
          <span>
            <strong>InterviewSim</strong>
            <small>AI Career Prep</small>
          </span>
        </a>

        <nav className="nav-group">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              className={`nav-link ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span className={`nav-icon ${tab.iconClass}`}></span>
              {tab.label}
              {tab.premium && <em>Premium</em>}
            </button>
          ))}
        </nav>

        <div className="sidebar-card">
          <p className="eyebrow" style={{ marginBottom: '8px' }}>{session.user.email}</p>
          <button
            className="secondary-btn"
            style={{ width: '100%', padding: '8px', fontSize: '0.85rem' }}
            onClick={() => supabase.auth.signOut()}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main className="content">
        <section className="page active" style={{ display: 'block' }}>
          <TabContent tab={activeTab} />
        </section>
      </main>
    </div>
  )
}
