import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../context/ProfileContext'
import { INDUSTRY_DATA, INDUSTRIES } from '../../data/industries'
import ResumeUpload from '../../components/ResumeUpload'

function Chip({ label, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: 'inline-flex',
        padding: '8px 14px',
        margin: '0 8px 8px 0',
        borderRadius: '999px',
        border: selected ? '1px solid var(--blue)' : '1px solid var(--line)',
        background: selected ? 'rgba(63, 124, 255, 0.2)' : 'rgba(255, 255, 255, 0.055)',
        color: selected ? 'var(--blue)' : 'var(--soft)',
        cursor: 'pointer',
        fontSize: '0.85rem',
        fontWeight: selected ? '700' : '400',
        transition: '180ms ease',
      }}
    >
      {label}
    </button>
  )
}

function SelectedBubble({ label, onRemove }) {
  return (
    <button type="button" className="profile-selected-bubble" onClick={onRemove}>
      {label}
      <span aria-hidden="true">×</span>
    </button>
  )
}

function EmptyBubbleState({ children }) {
  return <p className="profile-empty-bubbles">{children}</p>
}

export default function Profile() {
  const { profile, userId, reload } = useProfile()
  const onboarding = profile?.onboarding || {}
  const networkingProfile = onboarding.networking_profile || {}
  const resumeFile = profile?.resume_file || null
  const avatarInputRef = useRef(null)

  const [selectedIndustries, setSelectedIndustries] = useState(onboarding.target_industries || [])
  const [selectedCompanies, setSelectedCompanies] = useState(onboarding.target_companies || [])
  const [selectedRoles, setSelectedRoles] = useState(onboarding.target_roles || [])
  const [pickerOpen, setPickerOpen] = useState(null)
  const [avatarDataUrl, setAvatarDataUrl] = useState(networkingProfile.avatarDataUrl || '')
  const [avatarSaving, setAvatarSaving] = useState(false)
  const [avatarError, setAvatarError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (profile?.onboarding) {
      setSelectedIndustries(profile.onboarding.target_industries || [])
      setSelectedCompanies(profile.onboarding.target_companies || [])
      setSelectedRoles(profile.onboarding.target_roles || [])
      setAvatarDataUrl(profile.onboarding.networking_profile?.avatarDataUrl || '')
    }
  }, [profile])

  function toggleItem(item, list, setList) {
    setSaved(false)
    setError(null)
    setList(list.includes(item) ? list.filter(i => i !== item) : [...list, item])
  }

  const availableCompanies = [...new Set(
    selectedIndustries.flatMap(ind => INDUSTRY_DATA[ind]?.companies || [])
  )]
  const availableRoles = [...new Set(
    selectedIndustries.flatMap(ind => INDUSTRY_DATA[ind]?.roles || [])
  )]

  async function handleSave() {
    setSaving(true)
    setSaved(false)
    setError(null)

    const { error } = await supabase
      .from('profiles')
      .upsert({
        user_id: userId,
        onboarding: {
          ...onboarding,
          target_industries: selectedIndustries,
          target_companies: selectedCompanies.filter(c => availableCompanies.includes(c)),
          target_roles: selectedRoles.filter(r => availableRoles.includes(r)),
          networking_profile: {
            ...networkingProfile,
            avatarDataUrl,
          },
        },
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

    if (!error) {
      setSaved(true)
      reload()
    } else {
      setError(error.message)
    }
    setSaving(false)
  }

  function getInitials() {
    const resumeName = profile?.resume_json?.name || ''
    return String(resumeName || 'You')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0]?.toUpperCase())
      .join('') || 'Y'
  }

  function resizeAvatar(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()

      reader.onload = () => {
        const image = new Image()
        image.onload = () => {
          const size = 320
          const canvas = document.createElement('canvas')
          const context = canvas.getContext('2d')
          const sourceSize = Math.min(image.width, image.height)
          const sourceX = (image.width - sourceSize) / 2
          const sourceY = (image.height - sourceSize) / 2

          canvas.width = size
          canvas.height = size
          context.drawImage(image, sourceX, sourceY, sourceSize, sourceSize, 0, 0, size, size)
          resolve(canvas.toDataURL('image/jpeg', 0.82))
        }
        image.onerror = () => reject(new Error('Could not read this image.'))
        image.src = reader.result
      }

      reader.onerror = () => reject(new Error('Could not read this image.'))
      reader.readAsDataURL(file)
    })
  }

  async function handleAvatarSelected(file) {
    if (!file) return
    if (!file.type?.startsWith('image/')) {
      setAvatarError('Please choose an image file.')
      return
    }

    setAvatarSaving(true)
    setAvatarError(null)

    try {
      const nextAvatarDataUrl = await resizeAvatar(file)
      const { error } = await supabase
        .from('profiles')
        .upsert({
          user_id: userId,
          onboarding: {
            ...onboarding,
            target_industries: selectedIndustries,
            target_companies: selectedCompanies.filter(c => availableCompanies.includes(c)),
            target_roles: selectedRoles.filter(r => availableRoles.includes(r)),
            networking_profile: {
              ...networkingProfile,
              avatarDataUrl: nextAvatarDataUrl,
            },
          },
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' })

      if (error) throw error

      setAvatarDataUrl(nextAvatarDataUrl)
      reload()
    } catch (err) {
      setAvatarError(err?.message || 'Could not save profile photo.')
    } finally {
      setAvatarSaving(false)
    }
  }

  function renderSelectedBubbles(items, setItems, emptyMessage) {
    if (!items.length) {
      return <EmptyBubbleState>{emptyMessage}</EmptyBubbleState>
    }

    return (
      <div className="profile-selected-bubbles">
        {items.map(item => (
          <SelectedBubble
            key={item}
            label={item}
            onRemove={() => toggleItem(item, items, setItems)}
          />
        ))}
      </div>
    )
  }

  const pickerConfig = {
    industries: {
      title: 'Add target industries',
      description: 'Choose the industries that should guide your interview prep, resume feedback, networking, and job matches.',
      options: INDUSTRIES,
      selected: selectedIndustries,
      setSelected: setSelectedIndustries,
    },
    companies: {
      title: 'Add target companies',
      description: selectedIndustries.length
        ? 'Choose companies from the industries you selected.'
        : 'Select at least one industry first so InterviewSim can suggest companies.',
      options: availableCompanies,
      selected: selectedCompanies,
      setSelected: setSelectedCompanies,
    },
    roles: {
      title: 'Add target roles',
      description: selectedIndustries.length
        ? 'Choose the roles you want InterviewSim to optimize for.'
        : 'Select at least one industry first so InterviewSim can suggest roles.',
      options: availableRoles,
      selected: selectedRoles,
      setSelected: setSelectedRoles,
    },
  }
  const activePicker = pickerOpen ? pickerConfig[pickerOpen] : null

  return (
    <>
      <div className="dashboard-header">
        <div className="tab-page-heading">
          <p className="eyebrow">Profile</p>
          <h2 className="tab-page-title">Control the career signal InterviewSim uses.</h2>
        </div>
      </div>

      <div className="profile-overview-grid">
        <article className="settings-card profile-photo-card">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0] || null
              event.target.value = ''
              handleAvatarSelected(file)
            }}
          />
          <div className="profile-photo-preview">
            {avatarDataUrl ? (
              <img src={avatarDataUrl} alt="Profile" />
            ) : (
              <span>{getInitials()}</span>
            )}
          </div>
          <div>
            <h3>Profile photo</h3>
            <p>This picture is shared with your Networking profile.</p>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarSaving}
            >
              {avatarSaving ? 'Saving...' : avatarDataUrl ? 'Change Photo' : 'Upload Photo'}
            </button>
            {avatarError && <p className="status-message error">{avatarError}</p>}
          </div>
        </article>

        <article className="settings-card profile-resume-card">
          <div>
            <h3>Upload resume</h3>
            <p>This is the same resume used by Resume Helper for parsing, scoring, and suggestions.</p>
          </div>
          <ResumeUpload userId={userId} onSaved={reload} resumeFile={resumeFile} showPreview={false} />
          {resumeFile?.name && (
            <p className="profile-resume-current">Current resume: {resumeFile.name}</p>
          )}
        </article>
      </div>

      <div className="settings-grid">
        <article className="settings-card" style={{ gridColumn: 'span 3' }}>
          <div className="profile-card-heading">
            <h3>Target Industries</h3>
            <button type="button" className="secondary-btn" onClick={() => setPickerOpen('industries')}>Add More</button>
          </div>
          {renderSelectedBubbles(selectedIndustries, setSelectedIndustries, 'No industries selected yet.')}
        </article>

        <article className="settings-card" style={{ gridColumn: 'span 3' }}>
          <div className="profile-card-heading">
            <h3>Target Companies</h3>
            <button type="button" className="secondary-btn" onClick={() => setPickerOpen('companies')}>Add More</button>
          </div>
          {renderSelectedBubbles(
            selectedCompanies.filter(company => availableCompanies.includes(company)),
            setSelectedCompanies,
            selectedIndustries.length ? 'No companies selected yet.' : 'Select industries first to unlock company options.'
          )}
        </article>

        <article className="settings-card" style={{ gridColumn: 'span 3' }}>
          <div className="profile-card-heading">
            <h3>Target Roles</h3>
            <button type="button" className="secondary-btn" onClick={() => setPickerOpen('roles')}>Add More</button>
          </div>
          {renderSelectedBubbles(
            selectedRoles.filter(role => availableRoles.includes(role)),
            setSelectedRoles,
            selectedIndustries.length ? 'No roles selected yet.' : 'Select industries first to unlock role options.'
          )}
        </article>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '18px' }}>
        <button onClick={handleSave} disabled={saving} className="primary-btn">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
        {saved && <span style={{ color: 'var(--blue)' }}>Saved!</span>}
        {error && <span style={{ color: 'var(--rose)' }}>{error}</span>}
      </div>

      {activePicker && (
        <div className="profile-picker-backdrop" role="presentation" onClick={() => setPickerOpen(null)}>
          <section
            className="profile-picker-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="profile-picker-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <p className="eyebrow">Add more</p>
                <h3 id="profile-picker-title">{activePicker.title}</h3>
                <p>{activePicker.description}</p>
              </div>
              <button type="button" className="secondary-btn" onClick={() => setPickerOpen(null)}>Done</button>
            </header>

            <div className="profile-picker-options">
              {activePicker.options.length ? activePicker.options.map(option => (
                <Chip
                  key={option}
                  label={option}
                  selected={activePicker.selected.includes(option)}
                  onClick={() => toggleItem(option, activePicker.selected, activePicker.setSelected)}
                />
              )) : (
                <p className="profile-empty-bubbles">No options available yet.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
