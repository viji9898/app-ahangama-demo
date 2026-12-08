import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './EligibilityPage.css'

type Answer = 'yes' | 'no'
type QuestionId = 'guardian' | 'oldTrinitian' | 'sportsRecruit'

type Answers = Partial<Record<QuestionId, Answer>>

interface Question {
  id: QuestionId
  eyebrow: string
  title: string
  description: string
  yesLabel: string
  noLabel: string
}

const questions: Question[] = [
  {
    id: 'guardian',
    eyebrow: 'About you',
    title: 'Are you the child’s parent or legal guardian?',
    description:
      'The online application must be completed by an adult who is responsible for the child.',
    yesLabel: 'Yes, I am a parent or legal guardian',
    noLabel: 'No, I am not',
  },
  {
    id: 'oldTrinitian',
    eyebrow: 'Old Trinitian connection',
    title: 'Is either parent or guardian an Old Trinitian?',
    description:
      'You will be asked for details such as the years attended, admission number or other available evidence later.',
    yesLabel: 'Yes, a parent or guardian is an Old Trinitian',
    noLabel: 'No',
  },
  {
    id: 'sportsRecruit',
    eyebrow: 'Sports recruitment',
    title: 'Is the child being recruited to Trinity College for a sport?',
    description:
      'A Trinity coach or master-in-charge will need to confirm the recruitment during screening.',
    yesLabel: 'Yes, Trinity has contacted us about recruitment',
    noLabel: 'No',
  },
]

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

function EligibilityPage() {
  const [answers, setAnswers] = useState<Answers>({})
  const [step, setStep] = useState(0)
  const [completed, setCompleted] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const question = questions[step]
  const selectedAnswer = question ? answers[question.id] : undefined

  useEffect(() => {
    const previousTitle = document.title
    document.title = 'Eligibility Check | NWEF Applications'

    return () => {
      document.title = previousTitle
    }
  }, [])

  useEffect(() => {
    headingRef.current?.focus()
  }, [step, completed])

  const chooseAnswer = (answer: Answer) => {
    setAnswers((current) => ({ ...current, [question.id]: answer }))
  }

  const continueWizard = () => {
    if (!selectedAnswer) {
      return
    }

    if (question.id === 'guardian' && selectedAnswer === 'no') {
      setCompleted(true)
      return
    }

    if (step === questions.length - 1) {
      setCompleted(true)
      return
    }

    setStep((current) => current + 1)
  }

  const goBack = () => {
    if (completed) {
      setCompleted(false)
      setStep(answers.guardian === 'no' ? 0 : questions.length - 1)
      return
    }

    setStep((current) => Math.max(0, current - 1))
  }

  const restart = () => {
    setAnswers({})
    setStep(0)
    setCompleted(false)
  }

  const guardianEligible = answers.guardian === 'yes'
  const streamA = guardianEligible && answers.oldTrinitian === 'yes'
  const streamB = guardianEligible && answers.sportsRecruit === 'yes'
  const noMatchingStream = guardianEligible && !streamA && !streamB

  return (
    <main className="eligibility-page" id="top">
      <header className="eligibility-header">
        <nav className="eligibility-nav" aria-label="Eligibility navigation">
          <Link className="brand" to="/" aria-label="Endowment Fund home">
            <span className="brand-mark">NW</span>
            <span>Endowment Fund</span>
          </Link>
          <Link className="exit-check" to="/apply">
            Exit check
          </Link>
        </nav>
      </header>

      <div className="eligibility-layout">
        <aside className="eligibility-sidebar" aria-label="Eligibility progress">
          <Link className="back-to-apply" to="/apply">
            <span aria-hidden="true">←</span>
            Application overview
          </Link>

          <div className="progress-summary">
            <p>Eligibility check</p>
            <strong>
              {completed
                ? 'Your guidance'
                : `Question ${step + 1} of ${questions.length}`}
            </strong>
          </div>

          <ol className="progress-steps">
            {questions.map((item, index) => {
              const isAnswered = Boolean(answers[item.id])
              const isCurrent = !completed && index === step

              return (
                <li
                  className={
                    isCurrent
                      ? 'progress-step current'
                      : isAnswered
                        ? 'progress-step answered'
                        : 'progress-step'
                  }
                  key={item.id}
                >
                  <span>{isAnswered ? '✓' : index + 1}</span>
                  <div>
                    <strong>{item.eyebrow}</strong>
                    <small>
                      {isCurrent ? 'Current question' : isAnswered ? 'Answered' : 'Not started'}
                    </small>
                  </div>
                </li>
              )
            })}
          </ol>

          <p className="guidance-note">
            This check provides initial guidance. The Trust confirms final
            eligibility after reviewing an application.
          </p>
        </aside>

        <section className="eligibility-content" aria-live="polite">
          {!completed ? (
            <div className="question-panel">
              <p className="eyebrow">{question.eyebrow}</p>
              <h1 ref={headingRef} tabIndex={-1}>
                {question.title}
              </h1>
              <p className="question-description">{question.description}</p>

              <fieldset className="answer-options">
                <legend className="visually-hidden">{question.title}</legend>
                <label
                  className={
                    selectedAnswer === 'yes'
                      ? 'answer-option selected'
                      : 'answer-option'
                  }
                >
                  <input
                    type="radio"
                    name={question.id}
                    value="yes"
                    checked={selectedAnswer === 'yes'}
                    onChange={() => chooseAnswer('yes')}
                  />
                  <span className="answer-control" aria-hidden="true" />
                  <span>{question.yesLabel}</span>
                </label>
                <label
                  className={
                    selectedAnswer === 'no'
                      ? 'answer-option selected'
                      : 'answer-option'
                  }
                >
                  <input
                    type="radio"
                    name={question.id}
                    value="no"
                    checked={selectedAnswer === 'no'}
                    onChange={() => chooseAnswer('no')}
                  />
                  <span className="answer-control" aria-hidden="true" />
                  <span>{question.noLabel}</span>
                </label>
              </fieldset>

              <div className="wizard-actions">
                {step > 0 ? (
                  <button className="wizard-back" type="button" onClick={goBack}>
                    Back
                  </button>
                ) : (
                  <span />
                )}
                <button
                  className="wizard-continue"
                  type="button"
                  disabled={!selectedAnswer}
                  onClick={continueWizard}
                >
                  Continue
                  <ArrowIcon />
                </button>
              </div>
            </div>
          ) : (
            <div className="result-panel">
              <p className="eyebrow">Your eligibility guidance</p>

              {!guardianEligible ? (
                <>
                  <h1 ref={headingRef} tabIndex={-1}>
                    A parent or legal guardian needs to apply.
                  </h1>
                  <p className="result-intro">
                    Based on your answer, you cannot submit the online
                    application yourself. Please ask the child’s parent or legal
                    guardian to complete the process.
                  </p>
                  <div className="result-message neutral">
                    Trust office contact details will be published before the
                    intake opens if your circumstances need clarification.
                  </div>
                </>
              ) : noMatchingStream ? (
                <>
                  <h1 ref={headingRef} tabIndex={-1}>
                    The current streams may not be the right match.
                  </h1>
                  <p className="result-intro">
                    The information provided does not currently match Stream A
                    or Stream B. Final rules, including eligible grades, will be
                    published before applications open.
                  </p>
                  <div className="result-message neutral">
                    Contact the Trust office when applications open if there is
                    information that was not covered by this check.
                  </div>
                </>
              ) : (
                <>
                  <h1 ref={headingRef} tabIndex={-1}>
                    Your child may be eligible to apply.
                  </h1>
                  <p className="result-intro">
                    Your answers indicate a possible match with the following
                    {streamA && streamB ? ' award streams.' : ' award stream.'}
                  </p>

                  <div className="matching-streams">
                    {streamA ? (
                      <article>
                        <span>Stream A</span>
                        <h2>Old Trinitian Children’s Support</h2>
                        <p>
                          You will need to provide information that allows the
                          Trust to verify the Old Trinitian connection.
                        </p>
                      </article>
                    ) : null}
                    {streamB ? (
                      <article>
                        <span>Stream B</span>
                        <h2>Sports Scholarship</h2>
                        <p>
                          You will need sporting evidence and confirmation from
                          the relevant Trinity coach or master-in-charge.
                        </p>
                      </article>
                    ) : null}
                  </div>

                  <div className="result-message">
                    <strong>What happens next?</strong>
                    <span>
                      Sign-in and application creation will become available
                      when the intake opens.
                    </span>
                  </div>
                </>
              )}

              <div className="result-actions">
                <button className="wizard-back" type="button" onClick={goBack}>
                  Change an answer
                </button>
                <button className="restart-check" type="button" onClick={restart}>
                  Start again
                </button>
                <Link
                  className="return-overview"
                  to={streamA || streamB ? '/apply/sign-in' : '/apply'}
                >
                  {streamA || streamB ? 'Continue to sign in' : 'Return to overview'}
                  <ArrowIcon />
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

export default EligibilityPage
