import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { useProfile } from '../../context/ProfileContext'
import { INDUSTRY_DATA, INDUSTRIES } from '../../data/industries'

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

export default function Profile() {
  const { profile, userId, reload } = useProfile()
  const onboarding = profile?.onboarding || {}

  const [selectedIndustries, setSelectedIndustries] = useState(onboarding.target_industries || [])
  const [selectedCompanies, setSelectedCompanies] = useState(onboarding.target_companies || [])
  const [selectedRoles, setSelectedRoles] = useState(onboarding.target_roles || [])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (profile?.onboarding) {
      setSelectedIndustries(profile.onboarding.target_industries || [])
      setSelectedCompanies(profile.onboarding.target_companies || [])
      setSelectedRoles(profile.onboarding.target_roles || [])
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
          target_industries: selectedIndustries,
          target_companies: selectedCompanies.filter(c => availableCompanies.includes(c)),
          target_roles: selectedRoles.filter(r => availableRoles.includes(r)),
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

  return (
    <>
      <div className="dashboard-header">
        <div className="tab-page-heading">
          <p className="eyebrow">Profile</p>
          <h2 className="tab-page-title">Control the career signal InterviewSim uses.</h2>
        </div>
      </div>

      <div className="settings-grid">
        <article className="settings-card" style={{ gridColumn: 'span 3' }}>
          <h3>Target Industries</h3>
          <div style={{ marginTop: '12px' }}>
            {INDUSTRIES.map(ind => (
              <Chip
                key={ind}
                label={ind}
                selected={selectedIndustries.includes(ind)}
                onClick={() => toggleItem(ind, selectedIndustries, setSelectedIndustries)}
              />
            ))}
          </div>
        </article>

        {selectedIndustries.length > 0 && (
          <article className="settings-card" style={{ gridColumn: 'span 3' }}>
            <h3>Target Companies</h3>
            <div style={{ marginTop: '12px' }}>
              {availableCompanies.map(co => (
                <Chip
                  key={co}
                  label={co}
                  selected={selectedCompanies.includes(co)}
                  onClick={() => toggleItem(co, selectedCompanies, setSelectedCompanies)}
                />
              ))}
            </div>
          </article>
        )}

        {selectedIndustries.length > 0 && (
          <article className="settings-card" style={{ gridColumn: 'span 3' }}>
            <h3>Target Roles</h3>
            <div style={{ marginTop: '12px' }}>
              {availableRoles.map(role => (
                <Chip
                  key={role}
                  label={role}
                  selected={selectedRoles.includes(role)}
                  onClick={() => toggleItem(role, selectedRoles, setSelectedRoles)}
                />
              ))}
            </div>
          </article>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '18px' }}>
        <button onClick={handleSave} disabled={saving} className="primary-btn">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
        {saved && <span style={{ color: 'var(--blue)' }}>Saved!</span>}
        {error && <span style={{ color: 'var(--rose)' }}>{error}</span>}
      </div>
    </>
  )
}
