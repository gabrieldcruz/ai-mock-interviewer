export default function Networking() {
  return (
    <>
      <div className="premium-hero">
        <div>
          <p className="eyebrow">Premium Networking</p>
          <h2>Find warm paths to mentors, recruiters, and people one step ahead.</h2>
          <p>Premium users can explore an intelligent relationship map built from interests, industries, school background, and target companies.</p>
        </div>
        <button className="primary-btn">Upgrade to Premium</button>
      </div>

      <div className="network-layout" style={{ marginTop: '18px' }}>
        <div className="network-graph" aria-label="Premium network graph">
          <span className="node user">You</span>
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
    </>
  )
}
