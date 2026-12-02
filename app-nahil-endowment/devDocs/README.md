# NWEF Application Portal MVP

This document defines the recommended minimum viable product for the Eng. Nahil
Wijesuriya Endowment Fund (NWEF) online application portal.

The MVP is a complete vertical slice from eligibility checking through
administrative shortlisting. Interviews, Trustee decisions, awards, payments,
and renewals can continue through the Trust's existing processes until later
platform phases are delivered.

## MVP objective

The first release must allow the Trust to:

1. Open and close an intake.
2. Accept Stream A and Stream B applications.
3. Collect the required supporting documents securely.
4. Screen submitted applications.
5. Request and receive missing information.
6. Verify eligibility.
7. Shortlist or reject applications.
8. Export the shortlist for the interview process.

This must be a usable operational system rather than a prototype or standalone
online form.

## Award streams

### Stream A: Old Trinitian Children's Support

Educational support for children of Old Trinitians. The process must remain
simple and dignified. Applicants must not be asked to submit salary or income
evidence.

### Stream B: Sports Scholarship

Scholarships for children with proven sporting ability who are being recruited
to Trinity College, whether they live in Sri Lanka or abroad.

Both streams are included in the MVP because they share most of the applicant,
document, screening, and administration infrastructure.

## 1. Public website

The existing website remains the Fund's public introduction and should include:

- A description of both award streams
- Eligibility criteria
- Application opening and closing dates
- Required-document checklists
- Frequently asked questions
- Trust contact details
- A prominent **Apply now** action
- A notice when applications are closed

The recommended applicant portal address is:

```text
apply.nahilendowment.com
```

## 2. Applicant portal

### Eligibility check

Before creating an account, the parent or guardian answers a short set of
questions:

- Is either parent or guardian an Old Trinitian?
- Is the child being recruited to Trinity for a sport?
- Is the child applying for an eligible grade?
- Is the application being submitted by a parent or legal guardian?

Based on those answers, the system:

- Directs the applicant to Stream A
- Directs the applicant to Stream B
- Explains politely that the child is not currently eligible
- Provides Trust contact details when clarification is needed

The eligibility check reduces invalid applications before personal data is
collected.

### Registration and login

The MVP uses passwordless email authentication:

- The applicant supplies an email address.
- The system sends a one-time code or secure magic link.
- No password is created or remembered.
- One account may contain applications for multiple children.

Mobile OTP is deferred to avoid introducing SMS cost and delivery dependencies
in the first release.

Administrator authentication is separate from applicant authentication:

- Google Identity is the first factor.
- Only pre-provisioned, active administrator emails are accepted.
- Google ID tokens are verified server-side for signature, audience, expiry,
  subject, and verified email.
- Super Admin accounts require a separately enrolled TOTP authenticator as the
  second factor; other administrator roles use their approved Google identity.
- TOTP secrets are encrypted at rest and one-use recovery codes are hashed.
- Administrator sessions expire after 15 minutes of inactivity and have an
  eight-hour absolute limit.
- Only a Super Admin can create administrators, assign their single role,
  deactivate or reactivate access, and view the administrator list.
- Role and access changes revoke the affected administrator's sessions and
  pending sign-in challenges immediately.
- The root Super Admin cannot be demoted or disabled through the application.
- Administrator authentication and access events are immutable audit records.

### Applicant dashboard

The dashboard shows:

- Current applications
- Child's name
- Application number
- Award stream
- Current status
- Required applicant action
- Last updated date
- An action to continue a draft
- An action to respond to an information request

### Application form

The form is divided into the following steps:

1. Child details
2. Parent or guardian details
3. Stream-specific details
4. Support requested or sporting record
5. Supporting documents
6. Review
7. Declaration and consent
8. Submission

Required behaviour:

- Automatically save progress.
- Show clear completion progress.
- Validate each step before continuing.
- Work on mobile phones and low-width screens.
- Allow the applicant to leave and return.
- Prevent accidental duplicate submissions.
- Generate an application number after submission.
- Revalidate every required field and clean document scan on the server.
- Record a versioned declaration, typed signature, identity, and acceptance time.
- Lock all application details after successful submission.
- Record failed confirmation emails for a later delivery retry without rolling
  back the submission.

### Common fields

#### Child

- Full name as shown on the birth certificate
- Date of birth
- Current school and grade
- Grade applying for or currently attending at Trinity
- Trinity admission number, if enrolled
- Day scholar or boarder

#### Parent or guardian

- Name
- Relationship to child
- NIC or passport number
- Address
- Mobile number
- Email address
- Occupation, optional

#### Siblings

- Names
- Schools
- Other NWEF applications, if applicable

Sibling details are optional.

### Stream A fields

- Parent or guardian who is the Old Trinitian
- Years attended Trinity
- Trinity admission number
- OBA membership number, if available
- House
- Support requested:
  - Tuition
  - Boarding
  - Books
  - Uniform
  - Other
- Optional statement describing circumstances

There must be no required salary, income, bank statement, or similar financial
evidence fields.

### Stream B fields

- Sport or sports
- Position or event
- Current competition level
- Results and rankings
- Current coach's name and contact details
- Sporting profile or video links
- Trinity coach or master-in-charge
- Date of first recruitment contact

### Documents

The MVP collects:

- Child's birth certificate
- Parent or guardian NIC or passport
- Latest school report
- Recent photograph of the child
- Stream A proof of Old Trinitian status
- Stream B sporting certificates, selection letters, or ranking evidence
- Stream B coach reference

Upload requirements:

- PDF, JPG, and PNG formats
- Maximum 10 MB per file
- Visible upload progress
- File replacement before submission
- Private encrypted storage
- No permanent public document URLs
- Server-side type and size validation
- GuardDuty Malware Protection scanning for every newly uploaded document
- Download and submission blocking until required documents pass scanning

### Submission and status tracking

After submission, the applicant receives:

- A unique application number
- Email confirmation
- A read-only application summary
- A simple status timeline

Applicant-facing statuses:

```text
Draft
Submitted
Under review
Action needed
Shortlisted
Not eligible
Withdrawn
```

Internal administrative detail must not be exposed through applicant-facing
status labels.

### Information requests

An Admin Officer or Screening Reviewer can request missing or unclear
information. The applicant receives an email and sees:

- What information is required
- The administrator's message
- A response deadline
- A text response field
- A document upload control
- Confirmation after responding

Every request and response remains attached to the application.

## 3. Admin console

The recommended administration address is:

```text
admin.nahilendowment.com
```

### Admin home

The first administrator slice includes a submitted-application queue, search,
stream filtering, read-only application details, secure document access, and
audit history. The expanded dashboard will include:

- Total submitted applications
- Draft and submitted counts
- Applications under screening
- Applications awaiting applicant information
- Shortlisted applications
- Ineligible applications
- Applications waiting longer than 10 working days
- Stream A and Stream B totals

### Application list

Administrators can:

- Search by child name
- Search by application number
- Search by parent NIC or passport
- Filter by stream
- Filter by status
- Filter by intake
- Filter by assigned reviewer
- Sort by submission date
- Export filtered results

### Application detail

The MVP application page has five tabs:

1. **Details**
2. **Documents**
3. **Screening**
4. **Messages**
5. **History**

Interview, Decision, Payments, and Renewals tabs are deferred.

### Screening checklist

The reviewer confirms:

- Required fields are complete.
- Required documents are present and legible.
- No duplicate application exists for the child in the intake.
- The child's age and grade satisfy the intake rules.
- Stream A Old Trinitian status is verified.
- Stream B sporting evidence is verified.
- Stream B Trinity recruitment contact is confirmed.

Each verification records:

- Reviewer
- Date and time
- Notes
- Outcome

### Screening actions

Authorized administrators can:

- Assign a reviewer
- Add an internal note
- Request applicant information
- Return an application to screening
- Mark an application as shortlisted
- Mark an application as not eligible
- Select an ineligibility reason
- Withdraw an inactive application

Ineligibility reasons use a controlled list with an optional explanatory note.

## 4. MVP roles

### Applicant

Can create and manage their own applications and supporting documents.

### Admin Officer

Can manage the intake, access all applications, assign reviewers, request
information, and finalize screening outcomes.

### Screening Reviewer

Can access assigned applications, complete screening checks, verify evidence,
and add notes.

### Super Admin

Can manage users, roles, intake dates, eligibility settings, required documents,
and email templates.

Interview Panel, Trustee, and Finance Officer roles are introduced with their
respective workflows in later phases.

## 5. Security and privacy

The portal processes children's records, identity documents, addresses, school
reports, and sporting records. The following controls are mandatory for the MVP:

- HTTPS for all traffic
- Administrator two-factor authentication
- Server-enforced role-based authorization
- Private encrypted document storage
- Short-lived, access-controlled document links
- Automatic administrator session timeout
- Explicit consent captured at submission
- Immutable audit records
- Daily database backups
- Rate limiting
- Upload type and size validation
- Malware scanning
- Separate test and production environments
- No personal or sensitive applicant data in analytics or application logs
- Procedures for data access, correction, export, and deletion requests
- Retention rules aligned with Sri Lanka's Personal Data Protection Act

The audit trail must record:

- Document access
- Status changes
- Reviewer assignments
- Screening results
- Information requests and responses
- Data exports
- Administrative settings changes

Audit records must not be editable or deletable, including by Super Admin users.

## 6. Notifications

The MVP uses email for:

- Application submission
- Information requests
- Unanswered information-request reminders
- Confirmation that additional information was received
- Shortlisting
- Ineligibility outcomes

SMS is deferred until:

- A reliable delivery provider is selected.
- Sender identity requirements are complete.
- Message costs and templates are approved.
- Consent and opt-out requirements are confirmed.

## 7. Manual process after shortlisting

The MVP ends at shortlist export. The Trust can temporarily continue with:

```text
Export shortlist
→ Contact families
→ Schedule interviews
→ Record panel scores outside the portal
→ Complete Trustee review and approval
→ Prepare award letters
→ Record payments separately
```

Exports must contain enough information for the interview process without
unnecessarily including identity-document data.

## 8. Outside the MVP

The following features must not delay the initial release:

- Interview slot booking
- Panel accounts and independent scoring
- Conflict-of-interest workflow
- Trustee voting and quorum rules
- Budget controls
- Award PDF generation
- Electronic award acceptance
- Payment schedules and receipt management
- Annual renewals
- Automated waitlist movement
- SMS
- Advanced reporting
- Sinhala and Tamil translations

The data model and application structure should allow these features to be added
without redesigning the core applicant and screening workflows.

## 9. Success criteria

The MVP is successful when:

- A parent can complete an application on a phone without assistance.
- A draft survives closing the browser and returning later.
- Both award streams collect the required information.
- Uploaded documents remain private.
- Administrators can screen applications without a separate spreadsheet.
- Missing information can be requested and returned through the portal.
- Every administrative action is attributable to a user.
- A usable shortlist can be exported for interviews.
- Applicants cannot access another family's information.
- The Trust can complete an intake without developer intervention.

## 10. Recommended initial product boundary

The first release includes:

> Both award streams, English-only content, email authentication and
> notifications, secure applications and documents, administrative screening,
> information requests, shortlisting, and exports.

Sinhala and Tamil translations, SMS, interviews, Trustee approvals, award
letters, payments, and renewals become deliberate follow-on releases.

## 11. Decisions required before implementation

The Trust must confirm:

- Intake opening and closing dates
- Eligible grades
- Whether Stream A covers existing students, new entrants, or both
- Old Trinitian verification process and responsible contacts
- Sports covered by Stream B
- Authorized Trinity recruitment contacts
- Final required fields and documents
- Controlled ineligibility reasons
- Information-request deadlines
- Applicant consent and privacy wording
- Data retention and deletion policy
- Email sender domain and reply address
- Named Admin Officer, Screening Reviewer, and Super Admin users
- Shortlist export fields
- Whether English-only delivery is acceptable for the first intake

These decisions should be documented and approved before development begins.
