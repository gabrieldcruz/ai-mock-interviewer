import { useNavigate, useSearchParams } from 'react-router-dom'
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

export default function Dashboard() {
  const { loading } = useProfile()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTab = searchParams.get('tab')
  const activeTab = TABS.some((tab) => tab.id === requestedTab) ? requestedTab : 'interview'

  function openTab(tabId) {
    if (tabId === 'interview') {
      setSearchParams({}, { replace: true })
      return
    }

    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tab', tabId)
    setSearchParams(nextParams, { replace: true })
  }

  if (loading) {
    return (
      <div className="app">
        <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
          <p style={{ color: 'var(--muted)' }}>Loading profile...</p>
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header-main">
          <div className="app-header-left">
            <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/') }}>
              <span className="brand-mark">IS</span>
              <span>
                <strong>InterviewSim</strong>
                <small>AI Career Prep</small>
              </span>
            </a>

            <nav className="nav-group" aria-label="InterviewSim sections">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  className={`nav-link ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => openTab(tab.id)}
                >
                  <span className={`nav-icon ${tab.iconClass}`}></span>
                  {tab.label}
                  {tab.premium && <em>Premium</em>}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className="content">
        <section className="page active" style={{ display: 'block' }}>
          <TabContent tab={activeTab} />
        </section>
      </main>

      <footer className="app-footer">
        <button
          className="secondary-btn app-footer-signout"
          onClick={() => supabase.auth.signOut()}
        >
          Sign Out
        </button>
        <p className="app-footer-credit">Brought to you by Gabriel Cruz &amp; Jorge Ramirez</p>
      </footer>
    </div>
  )
}
