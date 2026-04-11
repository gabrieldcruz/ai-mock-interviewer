import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { INDUSTRY_DATA, INDUSTRIES } from '../data/industries'

function Chip({ label, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="chip-panel"
      style={{
        display: 'inline-flex',
        padding: '8px 14px',
        margin: '0 8px 8px 0',
        borderRadius: '999px',
        border: selected ? '1px solid var(--blue)' : '1px solid var(--line)',
        background: selected ? 'rgba(63, 124, 255, 0.2)' : 'rgba(255, 255, 255, 0.055)',
        color: selected ? 'var(--blue)' : 'var(--soft)',
        cursor: 'pointer',
        fontSize: '0.9rem',
        fontWeight: selected ? '700' : '400',
        transition: '180ms ease',
      }}
    >
      {label}
    </button>
  )
}

export default function Onboarding({ userId, onComplete }) {
  const [step, setStep] = useState(0)
  const [selectedIndustries, setSelectedIndustries] = useState([])
  const [selectedCompanies, setSelectedCompanies] = useState([])
  const [selectedRoles, setSelectedRoles] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  function toggleItem(item, list, setList) {
    setList(list.includes(item) ? list.filter(i => i !== item) : [...list, item])
  }

  const availableCompanies = [...new Set(
    selectedIndustries.flatMap(ind => INDUSTRY_DATA[ind]?.companies || [])
  )]

  const availableRoles = [...new Set(
    selectedIndustries.flatMap(ind => INDUSTRY_DATA[ind]?.roles || [])
  )]

  async function handleSubmit() {
    setLoading(true)
    setError(null)

    const onboarding = {
      target_industries: selectedIndustries,
      target_companies: selectedCompanies,
      target_roles: selectedRoles,
    }

    const { error: dbError } = await supabase
      .from('profiles')
      .upsert({
        user_id: userId,
        onboarding,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })

    if (dbError) {
      setError(dbError.message)
    } else {
      onComplete()
    }
    setLoading(false)
  }

  return (
    <div className="app" style={{ gridTemplateColumns: '1fr' }}>
      <main className="content" style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <div style={{ width: '100%', maxWidth: '600px' }}>
          <div className="progress-steps" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginBottom: '24px' }}>
            <span className={step >= 0 ? (step === 0 ? 'active' : 'done') : ''}>1</span>
            <span className={step >= 1 ? (step === 1 ? 'active' : 'done') : ''}>2</span>
            <span className={step >= 2 ? 'active' : ''}>3</span>
          </div>

          <div className="onboarding-card">
            {step === 0 && (
              <>
                <div className="section-heading" style={{ textAlign: 'center' }}>
                  <p className="eyebrow">Step 1 of 3</p>
                  <h2 style={{ fontSize: '1.8rem' }}>What industries interest you?</h2>
                  <p>Select one or more industries.</p>
                </div>
                <div style={{ textAlign: 'center' }}>
                  {INDUSTRIES.map(ind => (
                    <Chip
                      key={ind}
                      label={ind}
                      selected={selectedIndustries.includes(ind)}
                      onClick={() => toggleItem(ind, selectedIndustries, setSelectedIndustries)}
                    />
                  ))}
                </div>
                <button
                  onClick={() => setStep(1)}
                  disabled={selectedIndustries.length === 0}
                  className="primary-btn full"
                  style={{ marginTop: '20px' }}
                >
                  Next
                </button>
              </>
            )}

            {step === 1 && (
              <>
                <div className="section-heading" style={{ textAlign: 'center' }}>
                  <p className="eyebrow">Step 2 of 3</p>
                  <h2 style={{ fontSize: '1.8rem' }}>Which companies?</h2>
                  <p>Top companies in {selectedIndustries.join(', ')}.</p>
                </div>
                <div style={{ textAlign: 'center', maxHeight: '300px', overflowY: 'auto' }}>
                  {availableCompanies.map(co => (
                    <Chip
                      key={co}
                      label={co}
                      selected={selectedCompanies.includes(co)}
                      onClick={() => toggleItem(co, selectedCompanies, setSelectedCompanies)}
                    />
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '20px' }}>
                  <button onClick={() => setStep(0)} className="secondary-btn">Back</button>
                  <button
                    onClick={() => setStep(2)}
                    disabled={selectedCompanies.length === 0}
                    className="primary-btn"
                  >
                    Next
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="section-heading" style={{ textAlign: 'center' }}>
                  <p className="eyebrow">Step 3 of 3</p>
                  <h2 style={{ fontSize: '1.8rem' }}>What roles are you targeting?</h2>
                  <p>Common roles at your selected companies.</p>
                </div>
                <div style={{ textAlign: 'center' }}>
                  {availableRoles.map(role => (
                    <Chip
                      key={role}
                      label={role}
                      selected={selectedRoles.includes(role)}
                      onClick={() => toggleItem(role, selectedRoles, setSelectedRoles)}
                    />
                  ))}
                </div>
                {error && <p style={{ color: 'var(--rose)', fontSize: '0.9rem', marginTop: '12px' }}>{error}</p>}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '20px' }}>
                  <button onClick={() => setStep(1)} className="secondary-btn">Back</button>
                  <button
                    onClick={handleSubmit}
                    disabled={selectedRoles.length === 0 || loading}
                    className="primary-btn"
                  >
                    {loading ? 'Saving...' : 'Get Started'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
