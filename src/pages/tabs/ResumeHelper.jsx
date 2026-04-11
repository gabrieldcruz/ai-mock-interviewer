import ResumeUpload from '../../components/ResumeUpload'
import { useProfile } from '../../context/ProfileContext'

export default function ResumeHelper() {
  const { profile, userId, reload } = useProfile()
  const resume = profile?.resume_json
  const resumeFile = profile?.resume_file

  return (
    <>
      <div className="split-heading">
        <div>
          <p className="eyebrow">Resume Helper</p>
          <h2>Upload and parse your resume for AI-powered insights.</h2>
        </div>
      </div>

      <div className="resume-layout" style={{ gridTemplateColumns: resume ? '0.9fr 1.1fr' : '1fr' }}>
        <div>
          <ResumeUpload userId={userId} onSaved={reload} resumeFile={resumeFile} />
        </div>

        {resume && (
          <div className="suggestions-pane">
            <h3>{resume.name || 'Parsed Resume'}</h3>
            {resume.email && (
              <div className="analysis-row"><span>Email</span><b>{resume.email}</b></div>
            )}
            {resume.phone && (
              <div className="analysis-row"><span>Phone</span><b>{resume.phone}</b></div>
            )}

            {resume.skills && typeof resume.skills === 'object' && (
              <article>
                <h3>Skills</h3>
                {Object.entries(resume.skills).map(([cat, items]) => (
                  <div key={cat} style={{ marginBottom: '8px' }}>
                    <b style={{ fontSize: '0.85rem' }}>{cat}</b>
                    <div className="tag-cloud" style={{ marginTop: '4px' }}>
                      {items.map(skill => <span key={skill}>{skill}</span>)}
                    </div>
                  </div>
                ))}
              </article>
            )}

            {resume.experience?.length > 0 && (
              <article>
                <h3>Experience</h3>
                {resume.experience.map((exp, i) => (
                  <div key={i} style={{ borderLeft: '2px solid var(--blue)', paddingLeft: '12px', marginBottom: '12px' }}>
                    <b>{exp.title}</b>
                    {exp.company && <p style={{ margin: '2px 0' }}>{exp.company}</p>}
                    {exp.dates && <small style={{ color: 'var(--muted)' }}>{exp.dates}</small>}
                  </div>
                ))}
              </article>
            )}

            {resume.education?.length > 0 && (
              <article>
                <h3>Education</h3>
                {resume.education.map((edu, i) => (
                  <div key={i} style={{ marginBottom: '8px' }}>
                    <b>{edu.school}</b>
                    {edu.degree && <p style={{ margin: '2px 0' }}>{edu.degree}</p>}
                    {edu.dates && <small style={{ color: 'var(--muted)' }}>{edu.dates}</small>}
                  </div>
                ))}
              </article>
            )}

            {resume.projects?.length > 0 && (
              <article>
                <h3>Projects</h3>
                {resume.projects.map((proj, i) => (
                  <div key={i} style={{ marginBottom: '8px' }}>
                    <b>{proj.name}</b>
                    {proj.technologies?.length > 0 && (
                      <div className="tag-cloud" style={{ marginTop: '4px' }}>
                        {proj.technologies.map(t => <span key={t}>{t}</span>)}
                      </div>
                    )}
                  </div>
                ))}
              </article>
            )}
          </div>
        )}
      </div>
    </>
  )
}
