import { useEffect, useState } from 'react'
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
  const { profile, loading } = useProfile()
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState('')
  const [localDisplayName, setLocalDisplayName] = useState('')
  const [savingName, setSavingName] = useState(false)
  const [nameError, setNameError] = useState(null)
  const metadataDisplayName = session.user.user_metadata?.full_name
    || session.user.user_metadata?.name
    || ''
  const displayName = localDisplayName
    || profile?.display_name
    || metadataDisplayName
    || session.user.email

  useEffect(() => {
    setLocalDisplayName('')
  }, [metadataDisplayName])

  function openNameEditor() {
    setDraftName(displayName === session.user.email ? '' : displayName)
    setNameError(null)
    setEditingName(true)
  }

  async function saveDisplayName() {
    const trimmedName = draftName.trim()
    if (!trimmedName) {
      setNameError('Enter a name before saving.')
      return
    }

    setSavingName(true)
    setNameError(null)

    const { error: authError } = await supabase.auth.updateUser({
      data: {
        name: trimmedName,
        full_name: trimmedName,
      },
    })

    if (authError) {
      setNameError(authError.message)
      setSavingName(false)
      return
    }

    setLocalDisplayName(trimmedName)
    setEditingName(false)
    setSavingName(false)
  }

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
          {editingName ? (
            <div style={{ display: 'grid', gap: '10px', marginBottom: '12px' }}>
              <label style={{ display: 'grid', gap: '6px', color: 'var(--muted)', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Display name
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => {
                    setNameError(null)
                    setDraftName(e.target.value)
                  }}
                  placeholder="Your name"
                  autoFocus
                />
              </label>
              {nameError && <p style={{ color: 'var(--rose)', margin: 0, fontSize: '0.82rem' }}>{nameError}</p>}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="primary-btn"
                  style={{ flex: 1, padding: '8px', fontSize: '0.85rem' }}
                  onClick={saveDisplayName}
                  disabled={savingName}
                >
                  {savingName ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  className="secondary-btn"
                  style={{ flex: 1, padding: '8px', fontSize: '0.85rem' }}
                  onClick={() => {
                    setEditingName(false)
                    setNameError(null)
                  }}
                  disabled={savingName}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="eyebrow"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
                minHeight: '34px',
                marginBottom: '10px',
                padding: 0,
                background: 'none',
                border: 'none',
                color: 'var(--blue)',
                cursor: 'pointer',
                font: 'inherit',
                textAlign: 'center',
              }}
              onClick={openNameEditor}
            >
              {displayName}
            </button>
          )}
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
