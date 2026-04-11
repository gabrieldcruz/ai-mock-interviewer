import { supabase } from '../lib/supabase'
import ResumeUpload from '../components/ResumeUpload'

export default function Dashboard({ session }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold text-gray-900">AI Mock Interviewer</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">{session.user.email}</span>
          <button
            onClick={() => supabase.auth.signOut()}
            className="text-sm text-red-600 hover:underline cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto py-10 px-4">
        <ResumeUpload userId={session.user.id} />
      </main>
    </div>
  )
}
