# Eng. Nahil Wijesuriya FIMarEST Endowment Fund

The digital platform for the Eng. Nahil Wijesuriya Endowment Fund (NWEF).

The project currently provides the Fund's public website. Its planned scope also
includes an online application portal for parents and a private administration
console for managing applications, interviews, awards, payments, and renewals.

## Current implementation

The current release is a responsive single-page website built with React,
TypeScript, and Vite. It introduces the Fund, presents its purpose, and provides
the foundation for the future application portal.

- Primary domain: <https://nahilendowment.com> (requires DNS delegation to
  Netlify before it serves the website)
- Netlify fallback URL:
  <https://app-nahil-endowment.netlify.app>
- Hosting: Netlify
- Source control: GitHub

## Award streams

The portal will support two award streams:

### Stream A: Old Trinitian Children's Support

Educational support for children of Old Trinitians. The application process must
remain simple and dignified. Applicants will not be required to submit salary or
income evidence.

### Stream B: Sports Scholarship

Scholarships for children with proven sporting ability who are being recruited
to Trinity College, whether they currently live in Sri Lanka or abroad.

## Project scope

The complete platform is expected to provide:

- Public information about the Fund, eligibility, intake dates, required
  documents, frequently asked questions, and contact details
- Eligibility checks that direct applicants to the appropriate award stream
- Passwordless applicant registration by email or mobile one-time code
- Multiple child applications under one parent or guardian account
- Multi-step, automatically saved application forms
- Secure document and mobile-photo uploads
- Application submission, reference-number generation, and status tracking
- Requests for missing information and additional document uploads
- Administrative screening and eligibility verification
- Interview scheduling, reminders, rescheduling, and no-show handling
- Independent panel scoring and recommendations
- Trustee approval, waitlisting, and rejection workflows
- Generated outcome and award letters
- Online award acceptance
- Payment schedule and payment-record management
- Annual award renewals
- Budget monitoring, operational dashboards, and reports
- Email and SMS notifications
- English, Sinhala, and Tamil support

Moving money is outside the scope of the platform. Payments will be made through
the Trust's bank, while the platform will only record payment details and
supporting documents.

## Recommended delivery phases

### Phase 1: Application and screening MVP

The first portal release should establish a complete application and screening
workflow:

1. Eligibility check
2. Passwordless applicant registration
3. Automatically saved application drafts
4. Stream A and Stream B application forms
5. Secure document uploads
6. Declaration, consent, and submission
7. Application number and email confirmation
8. Applicant status timeline
9. Administrative application list, search, and filters
10. Screening checklist and reviewer assignment
11. Missing-information requests and applicant responses
12. Shortlisting and ineligibility outcomes
13. Internal notes, audit history, and data export

Phase 1 requires four roles:

- Applicant
- Admin Officer
- Screening Reviewer
- Super Admin

### Phase 2: Interviews and decisions

- Interview sessions and applicant self-booking
- Panel assignments and conflict-of-interest declarations
- Independent panel scoring with configurable weights
- Panel recommendations
- Trustee review and quorum-based approvals
- Approve, waitlist, and decline decisions
- Award amount and coverage settings
- PDF outcome and award letters
- Online acceptance and e-signature

### Phase 3: Award administration

- Term-based payment schedules
- Payment and receipt recording
- Budget, committed, paid, and available balances
- Annual renewal submissions and reviews
- Automated retention and deletion policies
- Advanced operational, financial, and Trustee reports

## Application requirements

### Applicant experience

- Designed for completion on a mobile phone
- Target completion time of approximately 20 minutes
- Short form steps with clear progress
- Automatic draft saving and return-later support
- Accessible, plain-language instructions
- PDF, JPG, and PNG uploads up to 10 MB per file
- Clear status labels that avoid exposing internal administrative detail
- English, Sinhala, and Tamil support when multilingual delivery is enabled

### Administration

The full system defines the following roles:

- Applicant
- Admin Officer
- Screening Reviewer
- Interview Panel member
- Trustee or Approver
- Finance Officer
- Super Admin

One administrator may hold more than one role. Permissions must be enforced by
the system rather than only hidden in the user interface.

The administrator portal foundation currently provides:

- Google Identity verification against a pre-provisioned email allowlist
- A separately enrolled TOTP authenticator for Super Admin accounts
- AES-256-GCM encryption for TOTP secrets and hashed one-use recovery codes
- Eight-hour absolute sessions with a 15-minute inactivity timeout
- Secure, HTTP-only, SameSite=Strict administrator cookies
- Super Admin-only user creation, single-role assignment, and access removal
- Immediate session revocation after role or access changes
- A protected root Super Admin account that cannot be demoted or disabled
- A role-protected submitted-application queue with search and stream filters
- Audited read-only application details and five-minute document links
- Immutable authentication, application-access, and document-access events

The admin console must eventually provide:

- Pipeline counts by status, stream, and intake
- Overdue screening and information-request alerts
- Interview calendar and outstanding-score alerts
- Budget summary
- Search by name, application number, NIC, or Trinity admission number
- Filters for status, stream, grade, sport, reviewer, and intake
- Application tabs for details, documents, screening, interviews, decisions,
  payments, messages, and history
- Excel and PDF reports

## Security and data protection

The platform will process children's data, identity documents, addresses, school
reports, and sporting records. Security and privacy controls are therefore part
of the initial portal scope.

Required controls include:

- Compliance planning for Sri Lanka's Personal Data Protection Act
- HTTPS for all traffic
- Private, encrypted document storage
- GuardDuty malware scanning for every newly uploaded application document
- Downloads blocked until the document has passed its malware scan
- Short-lived, access-controlled document links
- Role-based access control
- Two-factor authentication for every administrator
- Automatic administrator logout after 15 minutes of inactivity
- Explicit consent captured at submission
- Versioned declaration records with signer identity and acceptance time
- Atomic server-side submission validation and permanent edit locking
- Idempotent submission with a unique application number
- Confirmation email delivery tracking and retry state
- Data download and deletion-request procedures
- Daily backups retained for 30 days
- Immutable audit records for document access, status changes, scores,
  decisions, and payments
- Deletion of unsuccessful applications two years after an intake closes
- Retention of award records for seven years after an award ends

Audit logs must not be editable or deletable, including by Super Admin users.

## Technical requirements

The existing public website uses:

- React
- TypeScript
- Vite
- Netlify
- GitHub

The application portal will additionally require:

- A server-side API
- A relational database
- Private encrypted object storage
- Passwordless applicant authentication, Google administrator authentication,
  and TOTP enforcement for Super Admin accounts
- Transactional email delivery
- An SMS provider
- PDF generation
- Scheduled jobs for reminders, renewals, retention, and reports
- Monitoring, error reporting, backups, and recovery procedures
- Separate development, staging, and production environments

Recommended public addresses:

```text
nahilendowment.com        Public website
apply.nahilendowment.com  Applicant portal
admin.nahilendowment.com  Administration console
```

The domain, hosting accounts, source repository, application data, and production
credentials must be owned and controlled by the NWEF Trust.

## Decisions required from the Trustees

The following policy decisions are required before the corresponding portal
features can be finalized:

- Annual intake or year-round applications
- Intake opening and closing dates
- Eligible grades for Stream A
- Whether Stream A covers existing students, new entrants, or both
- Old Trinitian verification process and responsible contacts
- Sports covered by Stream B
- Authorized Trinity coaches and masters-in-charge
- Interview locations and panel membership
- Interview scoring criteria and weights
- Trustee approval quorum
- Award calculation method and maximum award per child
- Annual budget and target awards for each stream
- Launch languages
- Official logo and visual identity
- Named Admin Officer and Finance Officer users
- Final retention, consent, privacy, and applicant communication wording

## Local development

Requirements:

- Node.js 20.19 or later, or Node.js 22.12 or later
- npm

Install dependencies and start the development server:

```bash
npm install
npm run dev
```

## Validation

```bash
npm run lint
npm run build
```

## Deployment

The project deploys to Netlify from the `main` branch. The included
`netlify.toml` defines the production build command, publish directory, and SPA
redirect.

```bash
npm run build
```

Netlify publishes the generated `dist` directory.
