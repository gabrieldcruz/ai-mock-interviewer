import { requestApi } from './api'

export async function fetchJobDescriptionFromUrl(jobUrl) {
  return requestApi('/job-description/fetch', {
    method: 'POST',
    body: {
      job_url: jobUrl,
    },
  })
}

export async function generateQuestions(resumeJSON, jobDescription) {
  return requestApi('/interview/prepare', {
    method: 'POST',
    body: {
      resume_json: resumeJSON,
      job_description: jobDescription,
    },
  })
}

export async function generateNextQuestion(
  resumeJSON,
  jobDescription,
  conversationLog,
  questionsAsked,
  interviewPlan
) {
  return requestApi('/interview/next-question', {
    method: 'POST',
    body: {
      resume_json: resumeJSON,
      job_description: jobDescription,
      conversation_log: conversationLog,
      questions_asked: questionsAsked,
      interview_plan: interviewPlan,
    },
  })
}
