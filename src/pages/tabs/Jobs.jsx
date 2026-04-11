import { useProfile } from '../../context/ProfileContext'
import JobSearchPanel from '../../components/JobSearchPanel'

export default function Jobs() {
  const { profile } = useProfile()
  const onboarding = profile?.onboarding || {}
  const industries = onboarding.target_industries || []
  const roles = onboarding.target_roles || []

  return (
    <>
      <div className="section-heading">
        <p className="eyebrow">Job Finder</p>
        <h2>Resume-aware recommendations from your skills, interests, and goals.</h2>
      </div>

      <div className="filters">
        {roles.slice(0, 3).map(r => <span key={r}>{r}</span>)}
        {industries.slice(0, 3).map(i => <span key={i}>{i}</span>)}
        {!roles.length && !industries.length && (
          <>
            <span>Set up your profile</span>
            <span>to see filters</span>
          </>
        )}
      </div>

      <JobSearchPanel />
    </>
  )
}
