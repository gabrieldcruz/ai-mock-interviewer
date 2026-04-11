import { useProfile } from '../../context/ProfileContext'
import JobSearchPanel from '../../components/JobSearchPanel'

export default function Jobs() {
  const { profile } = useProfile()

  return (
    <>
      <div className="section-heading">
        <p className="eyebrow">Job Finder</p>
        <h2 className="tab-page-title">Resume-aware recommendations from your skills, interests, and goals.</h2>
      </div>

      <JobSearchPanel profile={profile} />
    </>
  )
}
