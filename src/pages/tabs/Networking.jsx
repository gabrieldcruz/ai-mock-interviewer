import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../context/ProfileContext'

const NETWORK_USERS = [
  {
    id: 'maya',
    name: 'Maya Chen',
    role: 'Product Manager',
    company: 'Microsoft',
    location: 'Seattle, WA',
    headline: 'Ships student-first AI tools and mentors early career PMs.',
    connection: '2nd',
    match: 'Target company',
    shared: 'AI products, resume projects, University alumni',
    outreach: 'Ask about moving from technical projects into product interviews.',
    className: 'premium-node n1',
  },
  {
    id: 'jordan',
    name: 'Jordan Ellis',
    role: 'University Recruiter',
    company: 'Nvidia',
    location: 'Santa Clara, CA',
    headline: 'Hiring interns and new grads for platform engineering teams.',
    connection: '3rd',
    match: 'Recruiting path',
    shared: 'Target industry, machine learning, campus recruiting',
    outreach: 'Ask what makes new grad engineering applicants stand out.',
    className: 'premium-node n2',
  },
  {
    id: 'priya',
    name: 'Priya Raman',
    role: 'Software Engineer',
    company: 'Stripe',
    location: 'New York, NY',
    headline: 'Backend engineer building payments infrastructure.',
    connection: '2nd',
    match: 'Role match',
    shared: 'Backend systems, fintech, JavaScript',
    outreach: 'Ask how to prepare for system design as an entry-level candidate.',
    className: 'premium-node n3',
  },
  {
    id: 'sam',
    name: 'Sam Taylor',
    role: 'Data Scientist',
    company: 'Netflix',
    location: 'Los Gatos, CA',
    headline: 'Turns user behavior into recommendation insights.',
    connection: 'Alumni',
    match: 'Industry match',
    shared: 'Data projects, entertainment tech, Python',
    outreach: 'Ask about portfolio projects for data science interviews.',
    className: 'premium-node n4',
  },
  {
    id: 'nia',
    name: 'Nia Brooks',
    role: 'Strategy Consultant',
    company: 'Bain',
    location: 'Boston, MA',
    headline: 'Works with technology clients on growth strategy.',
    connection: '2nd',
    match: 'Warm intro',
    shared: 'Consulting interest, case prep, student org',
    outreach: 'Ask for one case interview habit to practice this week.',
    className: 'premium-node n5',
  },
]

function createMessageId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatMessageTimestamp(value) {
  if (!value) return 'Just now'

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return 'Just now'

  return parsed.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function buildAutoReply(user, senderName, threadLength = 0) {
  const firstName = user.name.split(' ')[0]
  const senderFirstName = (senderName || 'there').split(' ')[0]

  const opening = threadLength > 1
    ? `Hi ${senderFirstName}, thanks for the follow-up.`
    : `Hi ${senderFirstName}, thanks for reaching out.`

  return {
    id: createMessageId(),
    direction: 'inbound',
    senderName: user.name,
    subject: `Re: Quick question about ${user.company}`,
    text: [
      opening,
      '',
      `${user.outreach} I am happy to share a few thoughts about breaking into ${user.company} and preparing for ${user.role.toLowerCase()} conversations.`,
      '',
      `If you send over 2-3 specific questions, I can help you focus your prep.`,
      '',
      `Best,`,
      firstName,
    ].join('\n'),
    createdAt: new Date(Date.now() + 60 * 1000).toISOString(),
  }
}

function normalizeMessageThreads(rawThreads) {
  if (!rawThreads || typeof rawThreads !== 'object' || Array.isArray(rawThreads)) {
    return {}
  }

  return Object.entries(rawThreads).reduce((threads, [contactId, rawThread]) => {
    const messagesSource = Array.isArray(rawThread)
      ? rawThread
      : Array.isArray(rawThread?.messages)
        ? rawThread.messages
        : []

    const messages = messagesSource
      .map((entry, index) => ({
        id: entry?.id || `${contactId}-${index}`,
        direction: entry?.direction === 'inbound' ? 'inbound' : 'outbound',
        senderName: entry?.senderName || '',
        subject: entry?.subject || '',
        text: entry?.text || '',
        createdAt: entry?.createdAt || new Date().toISOString(),
      }))
      .filter(message => message.text.trim())

    const latestMessage = messages[messages.length - 1] || null

    threads[contactId] = {
      contactId,
      messages,
      updatedAt: rawThread?.updatedAt || latestMessage?.createdAt || null,
    }

    return threads
  }, {})
}

function StandardNetworking({ onUpgrade }) {
  const { profile } = useProfile()
  const avatarDataUrl = profile?.onboarding?.networking_profile?.avatarDataUrl || ''

  return (
    <>
      <div className="premium-hero">
        <div className="tab-page-heading">
          <p className="eyebrow">Premium Networking</p>
          <h2 className="tab-page-title">Find warm paths to mentors, recruiters, and people one step ahead.</h2>
          <p>Premium users can explore an intelligent relationship map built from interests, industries, school background, and target companies.</p>
        </div>
        <button className="primary-btn" onClick={onUpgrade}>Upgrade to Premium</button>
      </div>

      <div className="networking-locked-preview">
        <div className="network-layout" style={{ marginTop: '18px' }}>
        <div className="network-graph" aria-label="Premium network graph">
          <span className={`node user ${avatarDataUrl ? 'has-image premium-user-node' : ''}`}>
            {avatarDataUrl ? <img src={avatarDataUrl} alt="Your profile" /> : 'You'}
          </span>
          <span className="node n1">Peer</span>
          <span className="node n2 locked">Recruiter</span>
          <span className="node n3">Alumni</span>
          <span className="node n4 locked">Mentor</span>
          <span className="node n5">Peer</span>
          <svg viewBox="0 0 700 420" aria-hidden="true">
            <line x1="350" y1="210" x2="165" y2="95" />
            <line x1="350" y1="210" x2="560" y2="80" />
            <line x1="350" y1="210" x2="145" y2="315" />
            <line x1="350" y1="210" x2="555" y2="325" />
            <line x1="350" y1="210" x2="365" y2="55" />
          </svg>
        </div>
        <aside className="profile-card">
          <span className="premium-badge">Premium insight</span>
          <h3>Coming Soon</h3>
          <p>Select a node to view connection details.</p>
          <div className="profile-row"><span>Shared background</span><b>--</b></div>
          <div className="profile-row"><span>Interests</span><b>--</b></div>
          <div className="profile-row"><span>Connect</span><b>--</b></div>
          <button className="secondary-btn full">Draft outreach</button>
        </aside>
        </div>
      </div>
    </>
  )
}

function PremiumNetworking() {
  const { profile, userId, reload } = useProfile()
  const [selectedId, setSelectedId] = useState(NETWORK_USERS[0].id)
  const [profileTitle, setProfileTitle] = useState('')
  const [profileDescription, setProfileDescription] = useState('')
  const [keywords, setKeywords] = useState([])
  const [addingKeyword, setAddingKeyword] = useState(false)
  const [keywordDraft, setKeywordDraft] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileSaved, setProfileSaved] = useState(false)
  const [profileError, setProfileError] = useState(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [emailSubject, setEmailSubject] = useState('')
  const [emailMessage, setEmailMessage] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)
  const [messageThreads, setMessageThreads] = useState({})
  const [messageStatus, setMessageStatus] = useState('')
  const [messageError, setMessageError] = useState(null)
  const selectedUser = NETWORK_USERS.find(user => user.id === selectedId) || NETWORK_USERS[0]
  const resume = profile?.resume_json || {}
  const onboarding = profile?.onboarding || {}
  const savedNetworkingProfile = onboarding.networking_profile || {}
  const userName = resume.name || 'Your Name'
  const avatarDataUrl = savedNetworkingProfile.avatarDataUrl || ''
  const selectedThread = messageThreads[selectedUser.id] || { contactId: selectedUser.id, messages: [], updatedAt: null }
  const selectedThreadMessages = Array.isArray(selectedThread.messages) ? selectedThread.messages : []
  const threadEntries = [...NETWORK_USERS].sort((left, right) => {
    const leftUpdated = messageThreads[left.id]?.updatedAt || ''
    const rightUpdated = messageThreads[right.id]?.updatedAt || ''

    if (leftUpdated && rightUpdated) {
      return new Date(rightUpdated).getTime() - new Date(leftUpdated).getTime()
    }
    if (rightUpdated) return 1
    if (leftUpdated) return -1
    return left.name.localeCompare(right.name)
  })

  useEffect(() => {
    setProfileTitle(savedNetworkingProfile.title || '')
    setProfileDescription(savedNetworkingProfile.description || '')
    setKeywords(Array.isArray(savedNetworkingProfile.keywords) ? savedNetworkingProfile.keywords : [])
    setMessageThreads(normalizeMessageThreads(savedNetworkingProfile.messageThreads))
  }, [savedNetworkingProfile.title, savedNetworkingProfile.description, savedNetworkingProfile.keywords, savedNetworkingProfile.messageThreads])

  function markProfileChanged() {
    setProfileSaved(false)
    setProfileError(null)
  }

  async function persistNetworkingProfile(networkingOverrides = {}) {
    const nextNetworkingProfile = {
      ...savedNetworkingProfile,
      title: profileTitle.trim(),
      description: profileDescription.trim(),
      keywords,
      avatarDataUrl,
      ...networkingOverrides,
    }

    const { error } = await supabase
      .from('profiles')
      .upsert({
        user_id: userId,
        onboarding: {
          ...onboarding,
          networking_profile: nextNetworkingProfile,
        },
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

    if (error) {
      throw error
    }

    await reload()
    return nextNetworkingProfile
  }

  function addKeyword() {
    const trimmedKeyword = keywordDraft.trim()
    if (!trimmedKeyword) return

    markProfileChanged()
    setKeywords(currentKeywords => [...new Set([...currentKeywords, trimmedKeyword])])
    setKeywordDraft('')
    setAddingKeyword(false)
  }

  function openOutreachComposer() {
    setEmailSubject(`Quick question about ${selectedUser.company}`)
    setEmailMessage([
      `Hi ${selectedUser.name.split(' ')[0]},`,
      '',
      `I saw your work as a ${selectedUser.role} at ${selectedUser.company} and wanted to reach out.`,
      selectedUser.outreach,
      '',
      'Would you be open to a short chat sometime soon?',
      '',
      `Best,`,
      userName,
    ].join('\n'))
    setMessageError(null)
    setComposerOpen(true)
  }

  async function saveNetworkingProfile() {
    setSavingProfile(true)
    setProfileSaved(false)
    setProfileError(null)

    try {
      await persistNetworkingProfile({
        messageThreads,
      })
      setProfileSaved(true)
    } catch (error) {
      setProfileError(error.message)
    }

    setSavingProfile(false)
  }

  async function sendOutreachMessage() {
    const subject = emailSubject.trim()
    const text = emailMessage.trim()

    if (!subject || !text) {
      setMessageError('Add both a subject and message before sending.')
      return
    }

    setSendingMessage(true)
    setMessageError(null)
    setMessageStatus('')

    const existingThread = messageThreads[selectedUser.id] || { contactId: selectedUser.id, messages: [], updatedAt: null }
    const outgoingMessage = {
      id: createMessageId(),
      direction: 'outbound',
      senderName: userName,
      subject,
      text,
      createdAt: new Date().toISOString(),
    }
    const incomingMessage = buildAutoReply(selectedUser, userName, existingThread.messages.length)
    const updatedThread = {
      contactId: selectedUser.id,
      updatedAt: incomingMessage.createdAt,
      messages: [...existingThread.messages, outgoingMessage, incomingMessage],
    }
    const updatedThreads = {
      ...messageThreads,
      [selectedUser.id]: updatedThread,
    }

    try {
      await persistNetworkingProfile({
        messageThreads: updatedThreads,
      })
      setMessageThreads(updatedThreads)
      setComposerOpen(false)
      setMessageStatus(`Conversation with ${selectedUser.name} saved to your premium history.`)
    } catch (error) {
      setMessageError(error.message || 'Could not send this outreach message.')
    } finally {
      setSendingMessage(false)
    }
  }

  return (
    <>
      <div className="premium-linkedin-profile">
        <div className="profile-cover"></div>
        <div className="profile-main-row">
          <div className="profile-avatar-column">
            <div className={`profile-avatar ${avatarDataUrl ? 'has-image' : ''}`}>
              {avatarDataUrl ? (
                <img src={avatarDataUrl} alt="Profile" />
              ) : (
                userName.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="profile-save-row">
              <button
                type="button"
                className="primary-btn"
                onClick={saveNetworkingProfile}
                disabled={savingProfile}
              >
                {savingProfile ? 'Saving...' : profileSaved ? 'Profile Saved' : 'Save Profile'}
              </button>
              {profileError && <span className="error">{profileError}</span>}
            </div>
          </div>
          <div className="profile-info-block">
            <div className="profile-name-line">
              <h2>{userName}</h2>
              <span className="premium-badge">Premium development view</span>
            </div>
            <div className="editable-profile-fields">
              <input
                type="text"
                value={profileTitle}
                onChange={(event) => {
                  markProfileChanged()
                  setProfileTitle(event.target.value)
                }}
                placeholder="Add your title"
                aria-label="Profile title"
              />
              <textarea
                value={profileDescription}
                onChange={(event) => {
                  markProfileChanged()
                  setProfileDescription(event.target.value)
                }}
                placeholder="Add a short profile description"
                aria-label="Profile description"
              />
            </div>
          </div>
        </div>
        <div className="profile-chip-row">
          <div className="profile-chip-actions">
            {addingKeyword ? (
              <div className="keyword-add-control">
                <input
                  type="text"
                  value={keywordDraft}
                  onChange={(event) => setKeywordDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') addKeyword()
                    if (event.key === 'Escape') {
                      setKeywordDraft('')
                      setAddingKeyword(false)
                    }
                  }}
                  placeholder="Keyword"
                  aria-label="New profile keyword"
                  autoFocus
                />
                <button type="button" className="primary-btn" onClick={addKeyword}>Save</button>
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setKeywordDraft('')
                    setAddingKeyword(false)
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="secondary-btn keyword-add-button"
                onClick={() => setAddingKeyword(true)}
              >
                Add keywords
              </button>
            )}
          </div>
          {keywords.map(keyword => (
            <span key={keyword}>{keyword}</span>
          ))}
        </div>
      </div>

      <div className="network-layout premium-network-layout" style={{ marginTop: '18px' }}>
        <div className="network-graph premium-network-web" aria-label="Premium network web">
          <span className={`node user premium-user-node ${avatarDataUrl ? 'has-image' : ''}`}>
            {avatarDataUrl ? <img src={avatarDataUrl} alt="Your profile" /> : 'You'}
          </span>
          {NETWORK_USERS.map(user => (
            <button
              key={user.id}
              type="button"
              className={`${user.className} ${selectedId === user.id ? 'active' : ''}`}
              onClick={() => setSelectedId(user.id)}
            >
              <strong>{user.name}</strong>
              <span>{user.company}</span>
            </button>
          ))}
          <svg viewBox="0 0 700 420" aria-hidden="true">
            <line x1="350" y1="210" x2="165" y2="95" />
            <line x1="350" y1="210" x2="560" y2="80" />
            <line x1="350" y1="210" x2="145" y2="315" />
            <line x1="350" y1="210" x2="555" y2="325" />
            <line x1="350" y1="210" x2="365" y2="55" />
            <line x1="165" y1="95" x2="365" y2="55" />
            <line x1="560" y1="80" x2="555" y2="325" />
            <line x1="145" y1="315" x2="555" y2="325" />
          </svg>
        </div>

        <aside className="profile-card premium-contact-card">
          <span className="premium-badge">{selectedUser.match}</span>
          <h3>{selectedUser.name}</h3>
          <p>{selectedUser.role} at {selectedUser.company}</p>
          <p>{selectedUser.headline}</p>
          <div className="profile-row"><span>Connection</span><b>{selectedUser.connection}</b></div>
          <div className="profile-row"><span>Location</span><b>{selectedUser.location}</b></div>
          <div className="profile-row"><span>Shared signal</span><b>{selectedUser.shared}</b></div>
          <div className="profile-row"><span>Messages</span><b>{selectedThreadMessages.length}</b></div>
          <div className="profile-row"><span>Last contact</span><b>{selectedThread.updatedAt ? formatMessageTimestamp(selectedThread.updatedAt) : 'Not yet'}</b></div>
          <div className="premium-outreach">
            <span>Outreach angle</span>
            <p>{selectedUser.outreach}</p>
          </div>
          <button className="primary-btn full" onClick={openOutreachComposer}>
            {selectedThreadMessages.length ? 'Send follow-up' : 'Draft outreach'}
          </button>
        </aside>
      </div>

      <div className="network-message-layout" style={{ marginTop: '18px' }}>
        <aside className="profile-card network-thread-list-card">
          <div className="profile-card-heading">
            <div>
              <p className="eyebrow">Premium Messaging</p>
              <h3>Conversation history</h3>
            </div>
          </div>

          <div className="network-thread-list">
            {threadEntries.map((contact) => {
              const thread = messageThreads[contact.id]
              const lastMessage = thread?.messages?.at(-1)

              return (
                <button
                  key={contact.id}
                  type="button"
                  className={`network-thread-list-item ${selectedId === contact.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(contact.id)}
                >
                  <div>
                    <strong>{contact.name}</strong>
                    <span>{contact.role} at {contact.company}</span>
                  </div>
                  <small>
                    {lastMessage
                      ? lastMessage.text.slice(0, 72)
                      : 'No messages yet. Start the conversation from Draft outreach.'}
                  </small>
                </button>
              )
            })}
          </div>
        </aside>

        <section className="profile-card network-thread-panel">
          <div className="profile-card-heading">
            <div>
              <p className="eyebrow">Direct Messages</p>
              <h3>{selectedUser.name}</h3>
            </div>
            <button type="button" className="primary-btn" onClick={openOutreachComposer}>
              {selectedThreadMessages.length ? 'Message Again' : 'Start Conversation'}
            </button>
          </div>

          <p className="network-thread-subtitle">
            Keep your premium outreach history with mentors, recruiters, and role matches in one place.
          </p>

          <div className="network-message-log">
            {selectedThreadMessages.length ? selectedThreadMessages.map((message) => (
              <article
                key={message.id}
                className={`network-message-bubble ${message.direction === 'outbound' ? 'outbound' : 'inbound'}`}
              >
                <span className="network-message-meta">
                  {message.direction === 'outbound' ? 'You' : message.senderName}
                  {' · '}
                  {formatMessageTimestamp(message.createdAt)}
                </span>
                {message.subject && <strong>{message.subject}</strong>}
                <p>{message.text}</p>
              </article>
            )) : (
              <div className="network-message-empty">
                <strong>No messages yet</strong>
                <p>Send your first premium outreach to save a contact thread here.</p>
              </div>
            )}
          </div>

          {(messageStatus || messageError) && (
            <div className={`network-thread-status ${messageError ? 'error' : ''}`}>
              {messageError || messageStatus}
            </div>
          )}
        </section>
      </div>

      {composerOpen && (
        <div className="outreach-composer-backdrop" role="presentation">
          <section className="outreach-composer" role="dialog" aria-modal="true" aria-labelledby="outreach-composer-title">
            <header>
              <div>
                <p className="eyebrow">New message</p>
                <h3 id="outreach-composer-title">Draft outreach</h3>
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setComposerOpen(false)}
              >
                Close
              </button>
            </header>

            <label>
              To
              <input type="text" value={selectedUser.name} readOnly />
            </label>
            <label>
              Subject
              <input
                type="text"
                value={emailSubject}
                onChange={(event) => {
                  setMessageError(null)
                  setEmailSubject(event.target.value)
                }}
              />
            </label>
            <label>
              Message
              <textarea
                value={emailMessage}
                onChange={(event) => {
                  setMessageError(null)
                  setEmailMessage(event.target.value)
                }}
              />
            </label>

            <footer>
              <button
                type="button"
                className="primary-btn"
                onClick={sendOutreachMessage}
                disabled={sendingMessage}
              >
                {sendingMessage ? 'Sending...' : 'Send'}
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setComposerOpen(false)}
              >
                Cancel
              </button>
              {messageError && <span>{messageError}</span>}
            </footer>
          </section>
        </div>
      )}
    </>
  )
}

export default function Networking() {
  const [networkMode, setNetworkMode] = useState('standard')

  return (
    <>
      <div className="network-mode-toggle" aria-label="Networking development mode">
        <span>Development mode</span>
        <div>
          <button
            type="button"
            className={networkMode === 'standard' ? 'active' : ''}
            onClick={() => setNetworkMode('standard')}
          >
            Standard
          </button>
          <button
            type="button"
            className={networkMode === 'premium' ? 'active' : ''}
            onClick={() => setNetworkMode('premium')}
          >
            Premium
          </button>
        </div>
      </div>

      {networkMode === 'premium'
        ? <PremiumNetworking />
        : <StandardNetworking onUpgrade={() => setNetworkMode('premium')} />}
    </>
  )
}
