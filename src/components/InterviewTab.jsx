import { useState, useEffect, useRef, useCallback } from 'react'
import { useResume } from '../lib/useResume'
import { fetchJobDescriptionFromUrl, generateQuestions, generateNextQuestion } from '../lib/generateQuestions'
import { generateFeedback } from '../lib/generateFeedback'
import { speakWithElevenLabs, stopSpeaking } from '../lib/elevenlabs'

function getQuestionText(entry) {
  if (!entry) return ''
  return typeof entry === 'string' ? entry : entry.question || ''
}

const QUESTION_STOP_WORDS = new Set([
  'a', 'an', 'and', 'about', 'are', 'best', 'can', 'could', 'describe', 'did', 'do', 'for',
  'from', 'how', 'in', 'into', 'is', 'me', 'of', 'on', 'or', 'role', 'tell', 'that', 'the',
  'this', 'through', 'time', 'to', 'what', 'when', 'where', 'which', 'why', 'with', 'would',
  'you', 'your',
])

const INTERVIEW_DURATION_OPTIONS = [5, 10, 15, 20, 30]

const UNCERTAIN_ANSWER_RE = /\b(i don't know|i do not know|not sure|i'?m confused|confused|no idea|not really|as i said before|like i said|yeah i don't know)\b/i
const VERY_SHORT_ANSWER_RE = /^\s*(?:uh|um|hmm|yeah|no|maybe|idk)\s*$/i

function normalizeQuestionTokens(question) {
  return (question || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(token => token && !QUESTION_STOP_WORDS.has(token))
}

function getQuestionSimilarity(a, b) {
  const aTokens = new Set(normalizeQuestionTokens(a))
  const bTokens = new Set(normalizeQuestionTokens(b))

  if (!aTokens.size || !bTokens.size) {
    return a.trim().toLowerCase() === b.trim().toLowerCase() ? 1 : 0
  }

  let overlap = 0
  aTokens.forEach((token) => {
    if (bTokens.has(token)) overlap += 1
  })

  return overlap / Math.max(aTokens.size, bTokens.size)
}

function detectFocusCategory(focusArea) {
  const lower = (focusArea || '').toLowerCase()

  if (/(motivat|interest|why)/.test(lower)) return 'motivation'
  if (/(experience|background|fit)/.test(lower)) return 'experience'
  if (/(technical|system|architecture|ml|machine learning|debug|learning)/.test(lower)) return 'technical'
  if (/(team|stakeholder|collabor|conflict)/.test(lower)) return 'collaboration'
  if (/(priorit|deadline)/.test(lower)) return 'prioritization'
  if (/(growth|feedback|improve)/.test(lower)) return 'growth'
  if (/(impact|result|metric)/.test(lower)) return 'impact'
  if (/(ambigu|tradeoff)/.test(lower)) return 'ambiguity'

  return ''
}

function detectQuestionCategory(question, focusArea = '') {
  const focusCategory = detectFocusCategory(focusArea)
  if (focusCategory) return focusCategory

  const lower = (question || '').toLowerCase()

  if (/(interested|interest|why now|why this|motivat|drew you|draws you|appeal)/.test(lower)) return 'motivation'
  if (/(experience|background|prepare|fit)/.test(lower)) return 'experience'
  if (/(technical|system|tool|learn|architecture|debug)/.test(lower)) return 'technical'
  if (/(team|stakeholder|collabor|conflict|disagree)/.test(lower)) return 'collaboration'
  if (/(priorit|deadline|multiple tasks|competing)/.test(lower)) return 'prioritization'
  if (/(feedback|grow|improve|weakness|stretch)/.test(lower)) return 'growth'
  if (/(metric|impact|measure|result)/.test(lower)) return 'impact'
  if (/(ambigu|tradeoff|uncertain)/.test(lower)) return 'ambiguity'

  return 'general'
}

function isSimilarQuestion(a, b) {
  const similarity = getQuestionSimilarity(a, b)
  if (similarity >= 0.32) return true

  const aStem = normalizeQuestionTokens(a).slice(0, 4).join(' ')
  const bStem = normalizeQuestionTokens(b).slice(0, 4).join(' ')
  return Boolean(aStem && bStem && aStem === bStem)
}

function extractCleanEvidenceLabel(evidence) {
  const clean = (evidence || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*.*/, '')
    .replace(/\s+using\s+.+$/i, '')
    .trim()

  return clean.length > 70 ? `${clean.slice(0, 67).trim()}...` : clean
}

function buildSimplifiedFallbackQuestion(lastQuestion, roleTitle = 'this role') {
  const category = detectQuestionCategory(lastQuestion)

  switch (category) {
    case 'motivation':
      return {
        question: `Let's make that simpler. Why does ${roleTitle} appeal to you more than a typical software internship?`,
        focusArea: 'Role Motivation',
        category,
      }
    case 'experience':
      return {
        question: "Let's simplify that. Pick one internship, project, or class experience and tell me exactly what you owned.",
        focusArea: 'Relevant Experience',
        category,
      }
    case 'technical':
      return {
        question: "Let's make that more concrete. What is one technical tool or system you had to learn recently, and what did you do to get good at it?",
        focusArea: 'Technical Learning',
        category,
      }
    case 'collaboration':
      return {
        question: "Let's simplify it. Tell me about one disagreement on a team and what you personally did to move the work forward.",
        focusArea: 'Collaboration',
        category,
      }
    case 'prioritization':
      return {
        question: 'When two tasks both feel urgent, what is the first thing you do to decide what comes first?',
        focusArea: 'Prioritization',
        category,
      }
    case 'growth':
      return {
        question: 'What is one piece of feedback you received that actually changed how you work?',
        focusArea: 'Growth',
        category,
      }
    case 'impact':
      return {
        question: 'What result, metric, or outcome would tell you your work was successful?',
        focusArea: 'Impact',
        category,
      }
    case 'ambiguity':
      return {
        question: 'Tell me about a time requirements were unclear. What was your first step to create clarity?',
        focusArea: 'Ambiguity',
        category,
      }
    default:
      return {
        question: `Let's make that simpler. What is one concrete example from your background that shows you could succeed in ${roleTitle}?`,
        focusArea: 'Relevant Experience',
        category: 'experience',
      }
  }
}

function buildFallbackQuestionPool(plan) {
  const roleTitle = plan?.roleTitle || 'this role'
  const focusAreas = Array.isArray(plan?.focusAreas) ? plan.focusAreas : []
  const openingQuestions = Array.isArray(plan?.openingQuestions) ? plan.openingQuestions : []

  const pool = openingQuestions.map((entry) => ({
    question: getQuestionText(entry),
    focusArea: entry?.focusArea || '',
    category: detectQuestionCategory(getQuestionText(entry), entry?.focusArea || ''),
  }))

  const genericPool = [
    {
      question: `What specifically about ${roleTitle} interests you most, and why now?`,
      focusArea: 'Role Motivation',
      category: 'motivation',
    },
    {
      question: 'Which experience from your background best matches the core responsibilities of this role, and what did you personally own?',
      focusArea: 'Relevant Experience',
      category: 'experience',
    },
    {
      question: 'Tell me about a technical concept, tool, or system you had to learn quickly and how you became effective with it.',
      focusArea: 'Technical Learning',
      category: 'technical',
    },
    {
      question: 'Describe a time you had to collaborate with teammates or stakeholders who disagreed on the right approach.',
      focusArea: 'Collaboration',
      category: 'collaboration',
    },
    {
      question: 'How do you prioritize when multiple deadlines or tasks compete for your attention?',
      focusArea: 'Prioritization',
      category: 'prioritization',
    },
    {
      question: 'Tell me about a piece of constructive feedback you received and what changed afterward.',
      focusArea: 'Growth',
      category: 'growth',
    },
    {
      question: 'How do you usually measure whether your work actually made an impact?',
      focusArea: 'Impact',
      category: 'impact',
    },
    {
      question: 'Describe a time you were given an ambiguous problem and how you created structure around it.',
      focusArea: 'Ambiguity',
      category: 'ambiguity',
    },
  ]

  focusAreas.forEach((area) => {
    const title = area?.title || 'Relevant Area'
    const evidence = extractCleanEvidenceLabel(area?.resumeEvidence || 'your background')
    pool.push({
      question: evidence
        ? `Let's talk about ${title.toLowerCase()}. Which part of your ${evidence} experience best prepared you for that area?`
        : `Let's talk about ${title.toLowerCase()}. What experience best prepared you for that part of the role?`,
      focusArea: title,
      category: detectQuestionCategory('', title),
    })
  })

  return [...pool, ...genericPool].filter(entry => entry.question)
}

function pickFallbackQuestion(plan, askedQuestions, answerText, lastQuestion) {
  const roleTitle = plan?.roleTitle || 'this role'
  const normalizedAnswer = (answerText || '').trim()
  const shouldRephrase =
    VERY_SHORT_ANSWER_RE.test(normalizedAnswer)
    || UNCERTAIN_ANSWER_RE.test(normalizedAnswer)
    || normalizedAnswer.split(/\s+/).filter(Boolean).length < 10

  if (shouldRephrase && lastQuestion) {
    const rephrase = buildSimplifiedFallbackQuestion(lastQuestion, roleTitle)
    if (!askedQuestions.some(prev => isSimilarQuestion(prev, rephrase.question))) {
      return rephrase
    }
  }

  const pool = buildFallbackQuestionPool(plan)
  const asked = (askedQuestions || []).filter(Boolean)
  const usedCategories = new Set(asked.map(question => detectQuestionCategory(question)))

  const unseenDifferentCategory = pool.find((entry) => (
    !asked.some(prev => isSimilarQuestion(prev, entry.question))
    && !usedCategories.has(entry.category)
  ))
  if (unseenDifferentCategory) return unseenDifferentCategory

  const unseenQuestion = pool.find((entry) => !asked.some(prev => isSimilarQuestion(prev, entry.question)))
  if (unseenQuestion) return unseenQuestion

  return {
    question: 'What part of this role would stretch you the most, and how would you work to get up to speed quickly?',
    focusArea: 'Growth',
    category: 'growth',
  }
}

export default function InterviewTab() {
  const [phase, setPhase] = useState('setup') // 'setup' | 'interview' | 'feedback'
  const [jobDescription, setJobDescription] = useState('')
  const [jobUrl, setJobUrl] = useState('')
  const [interviewDurationMinutes, setInterviewDurationMinutes] = useState(15)
  const [error, setError] = useState('')
  const [interviewError, setInterviewError] = useState('')
  const [interviewPlan, setInterviewPlan] = useState(null)
  const [currentFocusArea, setCurrentFocusArea] = useState('')
  const [importingJob, setImportingJob] = useState(false)
  const [jobSourceLabel, setJobSourceLabel] = useState('')

  // Interview
  const [questions, setQuestions] = useState([])
  const [answers, setAnswers] = useState([])
  const [chatLog, setChatLog] = useState([])
  const [aiSpeaking, setAiSpeaking] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [turnState, setTurnState] = useState('idle')
  const [preparing, setPreparing] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [timerActive, setTimerActive] = useState(false)
  const [questionsAsked, setQuestionsAsked] = useState(0)

  // Feedback
  const [feedback, setFeedback] = useState(null)
  const [feedbackLoading, setFeedbackLoading] = useState(false)

  // Refs
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)
  const recognitionRef = useRef(null)
  const chatEndRef = useRef(null)
  const chatLogRef = useRef([])
  const questionsRef = useRef([])
  const answersRef = useRef([])
  const questionsAskedRef = useRef(0)
  const interviewPlanRef = useRef(null)
  const isWrappingUpRef = useRef(false)
  const { resume, loading: resumeLoading } = useResume()

  // Keep refs in sync
  useEffect(() => { chatLogRef.current = chatLog }, [chatLog])
  useEffect(() => { questionsRef.current = questions }, [questions])
  useEffect(() => { answersRef.current = answers }, [answers])
  useEffect(() => { questionsAskedRef.current = questionsAsked }, [questionsAsked])
  useEffect(() => { interviewPlanRef.current = interviewPlan }, [interviewPlan])

  // Auto-scroll
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatLog, liveTranscript])

  // Timer
  useEffect(() => {
    if (phase !== 'interview' || !timerActive) return
    timerRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [phase, timerActive])

  const formatTime = useCallback((s) => {
    const m = Math.floor(s / 60)
    const sec = s % 60
    return `${m}:${sec.toString().padStart(2, '0')}`
  }, [])

  // ── Camera ──
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
    } catch (err) {
      console.error('Camera access denied:', err)
    }
  }
  function stopCamera() {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
  }

  // ── Bryant speaks ──
  async function bryantSpeak(text) {
    setAiSpeaking(true)
    setChatLog(prev => {
      const next = [...prev, { role: 'bryant', text }]
      chatLogRef.current = next
      return next
    })
    try {
      await speakWithElevenLabs(text)
    } catch (err) {
      console.error('ElevenLabs failed, fallback:', err)
      await new Promise(resolve => {
        const u = new SpeechSynthesisUtterance(text)
        u.rate = 0.95
        u.onend = resolve
        u.onerror = resolve
        window.speechSynthesis.speak(u)
      })
    }
    setAiSpeaking(false)
  }

  // ── Start the interview conversation ──
  async function beginInterview(initialQuestions, plan) {
    const firstQuestion = typeof initialQuestions[0] === 'string'
      ? initialQuestions[0]
      : initialQuestions[0]?.question
    const roleLabel = plan?.roleTitle?.trim()
    const companyLabel = plan?.companyName?.trim()
    const intro = roleLabel
      ? `Hi, I'm Bryant and I'll be your interviewer today. We'll focus on your fit for this ${roleLabel}${companyLabel ? ` role at ${companyLabel}` : ' role'}. Let's get started.`
      : "Hi, I'm Bryant and I'll be your interviewer today. Let's get started."

    setTurnState('asking')
    setCurrentFocusArea(typeof initialQuestions[0] === 'object' ? initialQuestions[0]?.focusArea || '' : '')
    await bryantSpeak(intro)
    await bryantSpeak(firstQuestion || 'Tell me about yourself and why you are interested in this role.')
    setQuestionsAsked(1)
    questionsAskedRef.current = 1
    setTimerActive(true)
    setTurnState('listening')
  }

  // ── After user answers, get next question from Gemini ──
  async function handleAnswerComplete(answerText) {
    // Save the answer
    setChatLog(prev => {
      const next = [...prev, { role: 'you', text: answerText }]
      chatLogRef.current = next
      return next
    })
    setAnswers(prev => {
      const next = [...prev, answerText]
      answersRef.current = next
      return next
    })
    setLiveTranscript('')
    setIsRecording(false)

    // Check if time is up
    if (secondsLeft <= 0) {
      await wrapUp()
      return
    }

    // Ask Gemini for the next question or follow-up
    setTurnState('asking')
    try {
      const result = await generateNextQuestion(
        resume,
        jobDescription,
        chatLogRef.current,
        questionsAskedRef.current,
        interviewPlanRef.current
      )
      setInterviewError('')

      if (result.done) {
        await wrapUp()
      } else {
        setQuestions(prev => {
          const next = [...prev, result.question]
          questionsRef.current = next
          return next
        })
        if (result.focusArea) {
          setCurrentFocusArea(result.focusArea)
        }
        setQuestionsAsked(prev => {
          const next = prev + 1
          questionsAskedRef.current = next
          return next
        })
        await bryantSpeak(result.question)
        setTurnState('listening')
      }
    } catch (err) {
      console.error('Next question failed:', err)
      const lastQuestion = questionsRef.current[questionsRef.current.length - 1] || ''
      const fallbackEntry = pickFallbackQuestion(
        interviewPlanRef.current,
        questionsRef.current,
        answerText,
        lastQuestion
      )
      const fallbackQuestion = fallbackEntry.question

      setInterviewError(
        `${err.message || 'Bryant could not generate a live follow-up.'} Using a fallback question for now.`
      )
      setQuestions(prev => {
        const next = [...prev, fallbackQuestion]
        questionsRef.current = next
        return next
      })
      if (fallbackEntry.focusArea) {
        setCurrentFocusArea(fallbackEntry.focusArea)
      }
      setQuestionsAsked(prev => {
        const next = prev + 1
        questionsAskedRef.current = next
        return next
      })
      await bryantSpeak(fallbackQuestion)
      setTurnState('listening')
    }
  }

  async function wrapUp() {
    if (isWrappingUpRef.current) return
    isWrappingUpRef.current = true
    setTurnState('done')
    recognitionRef.current?.stop()
    stopSpeaking()
    window.speechSynthesis.cancel()
    await bryantSpeak("That wraps up our interview. Thanks so much for doing a mock interview with us today! Let me put together your feedback.")
    stopCamera()
    clearInterval(timerRef.current)
    setTimerActive(false)
    setFeedbackLoading(true)
    setPhase('feedback')
    try {
      const fb = await generateFeedback(
        questionsRef.current,
        answersRef.current,
        jobDescription,
        resume,
        interviewPlanRef.current
      )
      setFeedback(fb)
    } catch (err) {
      console.error('Feedback failed:', err)
      setFeedback({
        overallScore: 0,
        summary: 'Unable to generate feedback. Please try again.',
        strengths: [], improvements: [], questionFeedback: [],
      })
    } finally {
      setFeedbackLoading(false)
      isWrappingUpRef.current = false
    }
  }

  async function importJobDescription(urlOverride) {
    const targetUrl = (urlOverride ?? jobUrl).trim()
    if (!targetUrl) {
      throw new Error('Please paste a job posting link first.')
    }

    setImportingJob(true)
    try {
      const result = await fetchJobDescriptionFromUrl(targetUrl)
      const importedDescription = (result?.job_description || '').trim()
      if (!importedDescription) {
        throw new Error('The job page did not return a usable description.')
      }

      setJobDescription(importedDescription)
      setJobSourceLabel(result?.title || targetUrl)
      setError('')
      return importedDescription
    } finally {
      setImportingJob(false)
    }
  }

  // ── Mic: user presses to record, presses again to stop ──
  function toggleMic() {
    if (isRecording) {
      recognitionRef.current?.stop()
      return
    }
    if (turnState !== 'listening') return

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return

    const recognition = new SR()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'
    let finalTranscript = ''

    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript
        if (event.results[i].isFinal) finalTranscript += t + ' '
        else interim += t
      }
      setLiveTranscript(finalTranscript + interim)
    }

    recognition.onend = () => {
      setIsRecording(false)
      const answer = finalTranscript.trim()
      if (answer) {
        setTimeout(() => handleAnswerComplete(answer), 300)
      } else {
        setLiveTranscript('')
      }
    }

    recognition.onerror = (event) => {
      console.error('Speech error:', event.error)
      setIsRecording(false)
    }

    recognitionRef.current = recognition
    recognition.start()
    setIsRecording(true)
    setLiveTranscript('')
  }

  // ── Start ──
  async function handleStart() {
    if (resumeLoading) {
      setError('Your parsed resume is still loading. Please try again in a moment.')
      return
    }
    if (!resume) {
      setError('Please upload and parse your resume in Resume Helper before starting the interview.')
      return
    }
    let effectiveJobDescription = jobDescription.trim()
    if (!effectiveJobDescription && jobUrl.trim()) {
      try {
        effectiveJobDescription = await importJobDescription(jobUrl)
      } catch (err) {
        setError(err.message || 'Unable to import the job description from that link.')
        return
      }
    }
    if (!effectiveJobDescription) {
      setError('Please paste a job description or import one from a job link before starting.')
      return
    }
    setJobDescription(effectiveJobDescription)
    setError('')
    setInterviewError('')
    setPhase('interview')
    setSecondsLeft(interviewDurationMinutes * 60)
    setTimerActive(false)
    setAnswers([])
    answersRef.current = []
    setQuestions([])
    questionsRef.current = []
    setChatLog([])
    chatLogRef.current = []
    setQuestionsAsked(0)
    questionsAskedRef.current = 0
    setInterviewPlan(null)
    interviewPlanRef.current = null
    setCurrentFocusArea('')
    setTurnState('idle')
    setPreparing(true)

    await startCamera()

    try {
      const plan = await generateQuestions(resume, effectiveJobDescription)
      const openingQuestions = Array.isArray(plan?.openingQuestions) && plan.openingQuestions.length
        ? plan.openingQuestions
        : [{ question: 'Tell me about yourself and why you are interested in this role.', focusArea: 'Background' }]
      const firstQuestionText = getQuestionText(openingQuestions[0]) || 'Tell me about yourself and why you are interested in this role.'

      setInterviewPlan(plan)
      interviewPlanRef.current = plan
      setCurrentFocusArea(typeof openingQuestions[0] === 'object' ? openingQuestions[0]?.focusArea || '' : '')
      setQuestions([firstQuestionText])
      questionsRef.current = [firstQuestionText]
      setPreparing(false)
      await beginInterview(openingQuestions, plan)
    } catch (err) {
      console.error('Question generation failed:', err)
      stopCamera()
      setPreparing(false)
      setPhase('setup')
      setTurnState('idle')
      setInterviewPlan(null)
      interviewPlanRef.current = null
      setQuestions([])
      questionsRef.current = []
      setCurrentFocusArea('')
      setError(err.message || 'Unable to prepare the interview.')
    }
  }

  // ── End early ──
  async function handleEnd() {
    if (isWrappingUpRef.current) return
    clearInterval(timerRef.current)
    setTimerActive(false)
    stopSpeaking()
    window.speechSynthesis.cancel()
    recognitionRef.current?.stop()
    setIsRecording(false)
    setAiSpeaking(false)
    setLiveTranscript('')
    await wrapUp()
  }

  function handleNewInterview() {
    handleEnd()
    setJobDescription('')
    setJobUrl('')
    setJobSourceLabel('')
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // SETUP
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  if (phase === 'setup') {
    return (
      <div className="flex flex-col items-center justify-center min-h-[70vh] px-4">
        <div className="w-full max-w-2xl rounded-2xl p-10"
          style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
          <div className="flex items-center gap-4 mb-8">
            {/* Small Bryant icon */}
            <div className="w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: 'var(--blue)', boxShadow: '0 0 20px rgba(116,160,255,0.3)' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
                <line x1="8" y1="23" x2="16" y2="23" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-semibold" style={{ color: 'var(--text)' }}>
                Meet Bryant, your AI Interviewer
              </h2>
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                He will tailor the interview to your parsed resume, your target role, and the details in the job description.
              </p>
            </div>
          </div>

          <div
            className="rounded-xl px-4 py-3 mb-6"
            style={{ background: 'rgba(116,160,255,0.08)', border: '1px solid rgba(116,160,255,0.18)' }}
          >
            <p className="text-[11px] uppercase tracking-[0.24em] mb-1" style={{ color: 'var(--blue)' }}>
              Interview Context
            </p>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--soft)' }}>
              {resumeLoading
                ? 'Loading your parsed resume...'
                : resume
                  ? `Resume ready${resume.name ? ` for ${resume.name}` : ''}. Bryant will use it to ask role-specific follow-ups tied to your experience.`
                  : 'Upload and parse your resume in Resume Helper before starting so Bryant can ask questions grounded in your background.'}
            </p>
          </div>

          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--soft)' }}>
            Interview Length
          </label>
          <div className="grid grid-cols-5 gap-2 mb-6">
            {INTERVIEW_DURATION_OPTIONS.map((minutes) => {
              const isSelected = interviewDurationMinutes === minutes

              return (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => setInterviewDurationMinutes(minutes)}
                  className="rounded-lg px-3 py-2.5 text-sm font-semibold cursor-pointer transition-all"
                  style={{
                    background: isSelected ? 'rgba(116,160,255,0.14)' : 'var(--bg)',
                    color: isSelected ? 'var(--blue)' : 'var(--soft)',
                    border: `1px solid ${isSelected ? 'rgba(116,160,255,0.3)' : 'var(--line)'}`,
                  }}
                >
                  {minutes} min
                </button>
              )
            })}
          </div>

          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--soft)' }}>
            Job Link
          </label>
          <div className="flex gap-3 mb-4">
            <input
              type="url"
              value={jobUrl}
              onChange={e => {
                setJobUrl(e.target.value)
                if (error) setError('')
              }}
              placeholder="Paste a public job posting URL..."
              className="flex-1 rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2"
              style={{
                background: 'var(--bg)',
                color: 'var(--text)',
                border: `1px solid ${error ? 'var(--rose)' : 'var(--line)'}`,
              }}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await importJobDescription()
                } catch (err) {
                  setError(err.message || 'Unable to import the job description from that link.')
                }
              }}
              disabled={importingJob || preparing}
              className="px-4 rounded-lg text-sm font-semibold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: 'rgba(116,160,255,0.12)', color: 'var(--blue)', border: '1px solid rgba(116,160,255,0.2)' }}
            >
              {importingJob ? 'Importing...' : 'Import Link'}
            </button>
          </div>
          {jobSourceLabel && (
            <p className="text-xs mb-4" style={{ color: 'var(--blue)' }}>
              Imported job details from {jobSourceLabel}.
            </p>
          )}

          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--soft)' }}>
            Job Description
          </label>
          <textarea
            rows={10}
            value={jobDescription}
            onChange={e => { setJobDescription(e.target.value); if (error) setError('') }}
            placeholder="Paste the full job description here, or import it from a link above..."
            className="w-full rounded-lg px-4 py-3 text-sm resize-none focus:outline-none focus:ring-2"
            style={{
              background: 'var(--bg)',
              color: 'var(--text)',
              border: `1px solid ${error ? 'var(--rose)' : 'var(--line)'}`,
            }}
          />
          {error && <p className="text-xs mt-2" style={{ color: 'var(--rose)' }}>{error}</p>}

          <button onClick={handleStart}
            disabled={resumeLoading || preparing || importingJob}
            className="w-full mt-6 py-3.5 rounded-lg text-sm font-semibold cursor-pointer hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed"
            style={{ background: 'var(--blue)', color: '#fff' }}>
            {preparing ? 'Preparing Interview...' : importingJob ? 'Importing Job...' : resumeLoading ? 'Loading Resume...' : 'Start Interview'}
          </button>
        </div>
      </div>
    )
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // FEEDBACK
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  if (phase === 'feedback') {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto" style={{ background: 'var(--bg)' }}>
        <div className="max-w-4xl mx-auto px-6 py-10">
          <div className="text-center mb-10">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: 'var(--blue)' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h2 className="text-3xl font-bold mb-2" style={{ color: 'var(--text)' }}>
              Thanks for doing a mock interview with us!
            </h2>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              Here is your personalized performance review.
            </p>
          </div>

          {feedbackLoading ? (
            <div className="flex flex-col items-center gap-4 py-20">
              <div className="w-12 h-12 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: 'var(--blue)', borderTopColor: 'transparent' }} />
              <p className="text-sm animate-pulse" style={{ color: 'var(--amber)' }}>
                Analyzing your interview performance...
              </p>
            </div>
          ) : feedback && (
            <>
              {/* Score */}
              <div className="flex justify-center mb-8">
                <div className="text-center rounded-2xl px-14 py-8"
                  style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
                  <div className="text-7xl font-bold mb-1" style={{
                    color: feedback.overallScore >= 70 ? 'var(--blue)' :
                           feedback.overallScore >= 50 ? 'var(--amber)' : 'var(--rose)'
                  }}>{feedback.overallScore}</div>
                  <p className="text-xs uppercase tracking-widest" style={{ color: 'var(--muted)' }}>Overall Score</p>
                </div>
              </div>

              {/* Summary */}
              <div className="rounded-xl px-6 py-5 mb-6"
                style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--soft)' }}>{feedback.summary}</p>
              </div>

              {/* Strengths / Improvements */}
              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="rounded-xl px-5 py-4" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
                  <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--blue)' }}>Strengths</h3>
                  <ul className="space-y-2">
                    {feedback.strengths?.map((s, i) => (
                      <li key={i} className="flex gap-2 text-xs leading-relaxed" style={{ color: 'var(--soft)' }}>
                        <span style={{ color: 'var(--blue)' }}>+</span> {s}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl px-5 py-4" style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
                  <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--amber)' }}>Areas to Improve</h3>
                  <ul className="space-y-2">
                    {feedback.improvements?.map((s, i) => (
                      <li key={i} className="flex gap-2 text-xs leading-relaxed" style={{ color: 'var(--soft)' }}>
                        <span style={{ color: 'var(--amber)' }}>-</span> {s}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Per-question */}
              <h3 className="text-sm font-semibold mb-4" style={{ color: 'var(--text)' }}>Question-by-Question Breakdown</h3>
              <div className="space-y-4 mb-10">
                {feedback.questionFeedback?.map((qf, i) => (
                  <div key={i} className="rounded-xl px-5 py-4"
                    style={{ background: 'var(--panel)', border: '1px solid var(--line)' }}>
                    <div className="flex items-start justify-between mb-3">
                      <p className="text-xs font-medium leading-relaxed flex-1 pr-4" style={{ color: 'var(--soft)' }}>{qf.question}</p>
                      <span className="text-xl font-bold flex-shrink-0" style={{
                        color: qf.score >= 7 ? 'var(--blue)' : qf.score >= 5 ? 'var(--amber)' : 'var(--rose)'
                      }}>{qf.score}/10</span>
                    </div>
                    {answers[i] && (
                      <div className="rounded-lg px-3 py-2 mb-2" style={{ background: 'var(--bg)' }}>
                        <p className="text-xs" style={{ color: 'var(--muted)' }}>Your answer: {answers[i]}</p>
                      </div>
                    )}
                    <p className="text-xs leading-relaxed mb-2" style={{ color: 'var(--soft)' }}>{qf.feedback}</p>
                    {qf.betterAnswer && (
                      <div className="rounded-lg px-3 py-2" style={{ background: 'rgba(116,160,255,0.08)' }}>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--blue)' }}>Stronger answer: {qf.betterAnswer}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="text-center">
                <button onClick={handleNewInterview}
                  className="px-8 py-3 rounded-lg text-sm font-semibold cursor-pointer"
                  style={{ background: 'var(--blue)', color: '#fff' }}>
                  Start Another Interview
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // INTERVIEW — full screen, user camera + mic + transcript
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const timerWarning = secondsLeft <= 60 && secondsLeft > 0

  return (
    <div className="fixed inset-0 z-50 flex flex-col" style={{ background: '#0a0e14' }}>

      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-2.5 flex-shrink-0"
        style={{ background: 'rgba(15,19,27,0.95)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-3">
          <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: '#ff4444' }} />
          <span className="text-sm font-semibold text-white">Interview with Bryant</span>
          <span className="text-xs text-gray-500 ml-1">Q{questionsAsked}</span>
          {currentFocusArea && (
            <span className="text-xs text-gray-500">Focus: {currentFocusArea}</span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <span className={`font-mono text-lg font-bold ${timerWarning ? 'animate-pulse' : ''}`}
            style={{ color: timerWarning ? '#ff4444' : '#ffcf6b' }}>
            {formatTime(secondsLeft)}
          </span>
          <button onClick={handleEnd}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ background: 'rgba(255,68,68,0.15)', color: '#ff6b6b', border: '1px solid rgba(255,68,68,0.3)' }}>
            End Interview
          </button>
        </div>
      </div>

      <div className="flex-1 flex min-h-0">

        {/* Left — Your camera feed + mic button */}
        <div className="flex-1 relative flex items-center justify-center" style={{ background: '#0a0e14' }}>

          {/* User camera — takes up the main area */}
          <video ref={videoRef} autoPlay muted playsInline
            className="absolute inset-0 w-full h-full object-cover"
            style={{ transform: 'scaleX(-1)', filter: 'brightness(0.9)' }} />

          {/* Dark gradient at bottom for controls */}
          <div className="absolute inset-x-0 bottom-0 h-48 z-10"
            style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.8), transparent)' }} />

          {/* REC badge top left */}
          <div className="absolute top-4 left-4 flex items-center gap-1.5 px-3 py-1.5 rounded-lg z-10"
            style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="w-2 h-2 rounded-full animate-pulse" style={{ background: '#ff4444' }} />
            <span className="text-xs font-medium text-white">Recording</span>
          </div>

          {/* Bryant speaking indicator — top center */}
          {aiSpeaking && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 px-5 py-2.5 rounded-full z-10"
              style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
              {/* Mini sound bars */}
              <div className="flex items-end gap-0.5 h-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="w-[2px] rounded-full"
                    style={{
                      background: '#74a0ff',
                      height: `${3 + Math.abs(Math.sin(Date.now() / 150 + i * 0.8)) * 13}px`,
                    }} />
                ))}
              </div>
              <span className="text-xs font-medium text-white">Bryant is speaking...</span>
            </div>
          )}

          {preparing && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-5 py-2.5 rounded-full z-10"
              style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
              <div className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: '#74a0ff', borderTopColor: 'transparent' }} />
              <span className="text-xs font-medium text-white">Preparing questions...</span>
            </div>
          )}

          {/* Bottom controls — mic button center */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3 z-10">

            {/* Status text */}
            <span className="text-xs font-medium px-3 py-1 rounded-full"
              style={{
                background: 'rgba(0,0,0,0.5)',
                color: isRecording ? '#ff6f91' : turnState === 'listening' ? '#4ade80' : '#999',
              }}>
              {isRecording ? 'Tap mic to finish'
                : aiSpeaking ? 'Listen to the question...'
                : turnState === 'listening' ? 'Tap mic to answer'
                : preparing ? 'Setting up...'
                : ''}
            </span>

            {/* Big circular mic button */}
            <button
              onClick={toggleMic}
              disabled={turnState !== 'listening' && !isRecording}
              className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-all duration-200 disabled:opacity-30 disabled:cursor-not-allowed"
              style={{
                background: isRecording ? '#ff6f91' : '#fff',
                boxShadow: isRecording
                  ? '0 0 0 6px rgba(255,111,145,0.25), 0 0 40px rgba(255,111,145,0.4)'
                  : '0 0 0 4px rgba(255,255,255,0.15)',
              }}
            >
              {isRecording ? (
                /* Stop icon */
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              ) : (
                /* Mic icon */
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
                  stroke="#0a0e14" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="23" />
                  <line x1="8" y1="23" x2="16" y2="23" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Right — Live transcript */}
        <div className="flex flex-col" style={{
          width: '380px',
          borderLeft: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(15,19,27,0.98)',
        }}>
          <div className="px-5 py-3.5 flex-shrink-0"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <h3 className="text-sm font-semibold text-white">Live Transcript</h3>
          </div>

          {interviewError && (
            <div
              className="mx-4 mt-4 px-3 py-2 rounded-lg text-[11px] leading-relaxed flex-shrink-0"
              style={{
                background: 'rgba(255,111,145,0.08)',
                border: '1px solid rgba(255,111,145,0.22)',
                color: '#ffd7e2',
              }}
            >
              {interviewError}
            </div>
          )}

          {interviewPlan && (
            <div
              className="px-4 py-4 space-y-3 flex-shrink-0"
              style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
            >
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-gray-500">Role Focus</p>
                <p className="text-xs font-semibold text-white mt-1">
                  {interviewPlan.roleTitle}
                  {interviewPlan.companyName ? ` · ${interviewPlan.companyName}` : ''}
                </p>
                {interviewPlan.candidateSummary && (
                  <p className="text-[11px] leading-relaxed text-gray-400 mt-2">
                    {interviewPlan.candidateSummary}
                  </p>
                )}
              </div>

              {interviewPlan.focusAreas?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {interviewPlan.focusAreas.slice(0, 4).map((area) => {
                    const isActive = area.title === currentFocusArea

                    return (
                      <span
                        key={area.title}
                        className="px-2.5 py-1 rounded-full text-[10px] font-medium"
                        style={{
                          background: isActive ? 'rgba(116,160,255,0.16)' : 'rgba(255,255,255,0.05)',
                          border: `1px solid ${isActive ? 'rgba(116,160,255,0.22)' : 'rgba(255,255,255,0.08)'}`,
                          color: isActive ? '#9bb8ff' : '#cbd5e1',
                        }}
                      >
                        {area.title}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {chatLog.map((msg, i) => (
              <div key={i} className={`flex gap-2.5 ${msg.role === 'you' ? 'flex-row-reverse' : ''}`}>
                <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold"
                  style={{
                    background: msg.role === 'bryant' ? '#74a0ff' : '#ff6f91',
                    color: '#fff',
                  }}>
                  {msg.role === 'bryant' ? 'B' : 'Y'}
                </div>
                <div className="rounded-xl px-3 py-2.5 max-w-[82%]" style={{
                  background: msg.role === 'bryant' ? 'rgba(116,160,255,0.1)' : 'rgba(255,111,145,0.1)',
                  border: `1px solid ${msg.role === 'bryant' ? 'rgba(116,160,255,0.15)' : 'rgba(255,111,145,0.15)'}`,
                }}>
                  <p className="text-[10px] font-semibold mb-1" style={{
                    color: msg.role === 'bryant' ? '#74a0ff' : '#ff6f91',
                  }}>{msg.role === 'bryant' ? 'Bryant' : 'You'}</p>
                  <p className="text-xs leading-relaxed text-gray-300">{msg.text}</p>
                </div>
              </div>
            ))}

            {/* Live speech */}
            {isRecording && liveTranscript && (
              <div className="flex gap-2.5 flex-row-reverse">
                <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold"
                  style={{ background: '#ff6f91', color: '#fff' }}>Y</div>
                <div className="rounded-xl px-3 py-2.5 max-w-[82%]"
                  style={{ background: 'rgba(255,111,145,0.05)', border: '1px solid rgba(255,111,145,0.3)' }}>
                  <p className="text-[10px] font-semibold mb-1" style={{ color: '#ff6f91' }}>You (live)</p>
                  <p className="text-xs leading-relaxed text-gray-200">{liveTranscript}</p>
                </div>
              </div>
            )}

            {aiSpeaking && (
              <div className="flex items-center gap-1 px-3 py-1">
                {[0, 1, 2].map(i => (
                  <span key={i} className="w-1.5 h-1.5 rounded-full animate-bounce"
                    style={{ background: '#74a0ff', animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            )}

            <div ref={chatEndRef} />
          </div>
        </div>
      </div>
    </div>
  )
}
