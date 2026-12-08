import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './ApplyPage.css'

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  )
}

const preparationItems = [
  {
    number: '01',
    title: 'Set aside about 20 minutes',
    description:
      'The application will be divided into short steps and will save your progress as you go.',
  },
  {
    number: '02',
    title: 'Have your documents ready',
    description:
      'Prepare clear photos or scans of the child’s birth certificate, school report and the relevant supporting evidence.',
  },
  {
    number: '03',
    title: 'Use your own email address',
    description:
      'You will use a secure, one-time email code to return to drafts and track submitted applications.',
  },
]

function ApplyPage() {
  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Apply | Eng. Nahil Wijesuriya Endowment Fund'

    return () => {
      document.title = previousTitle
    }
  }, [])

  return (
    <main className="apply-page" id="top">
      <header className="apply-header">
        <nav className="apply-nav" aria-label="Application navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <Link className="back-home" to="/">
            <span aria-hidden="true">←</span>
            Return to main site
          </Link>
        </nav>
      </header>

      <section className="apply-hero" aria-labelledby="apply-heading">
        <div className="apply-hero-copy">
          <p className="eyebrow">Applications</p>
          <h1 id="apply-heading">Begin with clarity.</h1>
          <p className="apply-intro">
            Learn which support stream may be right for your child, what you
            will need, and how the NWEF application process works.
          </p>
          <div className="apply-actions">
            <Link className="apply-primary-action" to="/apply/eligibility">
              Check eligibility
              <ArrowIcon />
            </Link>
            <a className="apply-text-action" href="#prepare">
              What to prepare
            </a>
          </div>
        </div>

        <aside className="intake-card" aria-label="Application intake status">
          <p className="intake-label">
            <span className="status-dot" />
            Intake status
          </p>
          <h2>Applications are being prepared.</h2>
          <p>
            Opening and closing dates will be published here once confirmed by
            the Trust.
          </p>
          <div className="intake-note">
            <strong>Returning applicants</strong>
            <Link to="/apply/sign-in">Sign in to continue an application →</Link>
          </div>
        </aside>
      </section>

      <section className="assurance-bar" aria-label="Application information">
        <div>
          <strong>Mobile friendly</strong>
          <span>Apply from a phone or computer</span>
        </div>
        <div>
          <strong>About 20 minutes</strong>
          <span>Save and return when needed</span>
        </div>
        <div>
          <strong>Private and secure</strong>
          <span>Your documents are not public</span>
        </div>
      </section>

      <section
        className="streams-section"
        id="award-streams"
        aria-labelledby="streams-heading"
      >
        <div className="section-heading">
          <p className="eyebrow">Choose the right path</p>
          <h2 id="streams-heading">Two ways we may support a child.</h2>
          <p>
            The eligibility checker will guide you to the appropriate stream.
            Final eligibility is confirmed during screening.
          </p>
        </div>

        <div className="stream-grid">
          <article className="stream-card">
            <p className="stream-number">Stream A</p>
            <h3>Old Trinitian Children’s Support</h3>
            <p>
              Educational support for children of Old Trinitians, designed to
              be straightforward, respectful and dignified.
            </p>
            <ul>
              <li>
                <CheckIcon />
                A parent or guardian is an Old Trinitian
              </li>
              <li>
                <CheckIcon />
                Support may include tuition, boarding, books or uniform
              </li>
              <li>
                <CheckIcon />
                No salary or income documents are requested
              </li>
            </ul>
            <Link className="stream-status" to="/apply/eligibility">
              Check eligibility
              <span aria-hidden="true">→</span>
            </Link>
          </article>

          <article className="stream-card stream-card-dark">
            <p className="stream-number">Stream B</p>
            <h3>Sports Scholarship</h3>
            <p>
              Scholarships for children with proven sporting ability who are
              being recruited to Trinity College.
            </p>
            <ul>
              <li>
                <CheckIcon />
                Open to eligible children in Sri Lanka or abroad
              </li>
              <li>
                <CheckIcon />
                Sporting achievements must be supported by evidence
              </li>
              <li>
                <CheckIcon />
                Recruitment must be confirmed by a Trinity representative
              </li>
            </ul>
            <Link className="stream-status" to="/apply/eligibility">
              Check eligibility
              <span aria-hidden="true">→</span>
            </Link>
          </article>
        </div>
      </section>

      <section className="prepare-section" id="prepare" aria-labelledby="prepare-heading">
        <div className="prepare-heading">
          <p className="eyebrow">Before you begin</p>
          <h2 id="prepare-heading">A little preparation makes applying easier.</h2>
        </div>
        <div className="preparation-list">
          {preparationItems.map((item) => (
            <article className="preparation-item" key={item.number}>
              <span>{item.number}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="documents-section" aria-labelledby="documents-heading">
        <div>
          <p className="eyebrow">Documents</p>
          <h2 id="documents-heading">What most families will need.</h2>
          <p>
            Clear phone photographs are acceptable. PDF, JPG and PNG files up
            to 10 MB each will be supported.
          </p>
        </div>
        <div className="document-columns">
          <div>
            <h3>For both streams</h3>
            <ul>
              <li>Child’s birth certificate</li>
              <li>Parent or guardian NIC or passport</li>
              <li>Latest school report</li>
              <li>Recent photograph of the child</li>
            </ul>
          </div>
          <div>
            <h3>Additional evidence</h3>
            <ul>
              <li>Old Trinitian evidence for Stream A</li>
              <li>Sporting results or certificates for Stream B</li>
              <li>Coach reference for Stream B</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="privacy-section">
        <div className="privacy-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5z" />
          </svg>
        </div>
        <div>
          <p className="eyebrow">Your privacy</p>
          <h2>Your family’s information will be treated with care.</h2>
          <p>
            Application documents will be stored privately and made available
            only to authorized people involved in reviewing the application.
            A full privacy notice and consent statement will be shown before
            submission.
          </p>
        </div>
      </section>

      <section className="help-section">
        <p className="eyebrow">Need guidance?</p>
        <h2>We want the process to feel clear and respectful.</h2>
        <p>
          Trust office contact details and assisted-application information
          will be published before applications open.
        </p>
      </section>

      <footer className="apply-footer">
        <Link className="brand footer-brand" to="/">
          <span className="brand-mark">NW</span>
          <span>Endowment Fund</span>
        </Link>
        <p>Eng. Nahil Wijesuriya FIMarEST Endowment Fund</p>
        <a href="#top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          Back to top ↑
        </a>
      </footer>
    </main>
  )
}

export default ApplyPage
