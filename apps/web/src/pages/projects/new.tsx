import { useState } from 'react'
import { useNavigate } from 'react-router'
import { GitHubLogoIcon, CheckIcon, ChevronRightIcon } from '@radix-ui/react-icons'
import { useCreateProject } from '@/hooks/use-projects'
import clsx from 'clsx'

type Step = 'connect' | 'index' | 'rules'

interface StepConfig {
  id: Step
  label: string
  description: string
}

const STEPS: StepConfig[] = [
  { id: 'connect', label: 'Connect Repository', description: 'Link a GitHub, GitLab, or Bitbucket repo' },
  { id: 'index', label: 'Index Codebase', description: 'Agent reads and indexes all source files' },
  { id: 'rules', label: 'Review Rules', description: 'Confirm auto-detected coding rules and constraints' },
]

const REPO_PROVIDERS = [
  { id: 'github', label: 'GitHub', icon: <GitHubLogoIcon className="w-5 h-5" /> },
  { id: 'gitlab', label: 'GitLab', icon: <span className="w-5 h-5 font-bold text-sm text-orange-400">GL</span> },
  { id: 'bitbucket', label: 'Bitbucket', icon: <span className="w-5 h-5 font-bold text-sm text-blue-400">BB</span> },
] as const

export default function NewProjectPage() {
  const navigate = useNavigate()
  const createProject = useCreateProject()
  const [currentStep, setCurrentStep] = useState<Step>('connect')
  const [provider, setProvider] = useState<'github' | 'gitlab' | 'bitbucket'>('github')
  const [repoUrl, setRepoUrl] = useState('')
  const [projectName, setProjectName] = useState('')
  const [description, setDescription] = useState('')
  const [_isIndexing, setIsIndexing] = useState(false)
  void _isIndexing
  const [indexProgress, setIndexProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const stepIndex = STEPS.findIndex((s) => s.id === currentStep)

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault()
    if (!repoUrl.trim() || !projectName.trim()) {
      setError('Please fill in all required fields')
      return
    }
    setError(null)
    setCurrentStep('index')
    setIsIndexing(true)

    // Simulate indexing progress
    for (let p = 0; p <= 100; p += 10) {
      await new Promise((r) => setTimeout(r, 200))
      setIndexProgress(p)
    }
    setIsIndexing(false)
    setCurrentStep('rules')
  }

  async function handleFinish() {
    try {
      const project = await createProject.mutateAsync({
        name: projectName,
        slug: projectName.toLowerCase().replace(/\s+/g, '-'),
        description,
        repoUrl,
        repoProvider: provider,
        status: 'active',
      })
      navigate(`/projects/${project.id}`)
    } catch {
      navigate('/projects')
    }
  }

  const mockRules = [
    { id: 'r1', title: 'No direct database queries in controllers', category: 'architecture', enabled: true },
    { id: 'r2', title: 'All API endpoints must have input validation', category: 'security', enabled: true },
    { id: 'r3', title: 'Functions must not exceed 50 lines', category: 'coding_style', enabled: true },
    { id: 'r4', title: 'Prefer async/await over promise chains', category: 'coding_style', enabled: true },
    { id: 'r5', title: 'All public functions must have JSDoc comments', category: 'coding_style', enabled: false },
    { id: 'r6', title: 'Test coverage must be >= 80%', category: 'testing', enabled: true },
  ]

  const categoryColors: Record<string, string> = {
    architecture: 'text-blue-400 bg-blue-400/10 border-blue-400/20',
    security: 'text-red-400 bg-red-400/10 border-red-400/20',
    coding_style: 'text-purple-400 bg-purple-400/10 border-purple-400/20',
    testing: 'text-green-400 bg-green-400/10 border-green-400/20',
    custom: 'text-slate-400 bg-slate-400/10 border-slate-400/20',
  }

  return (
    <div className="p-6 max-w-2xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-base font-ui font-semibold text-[var(--color-text-primary)]">
          New Project
        </h1>
        <p className="text-xs font-mono text-slate-500 mt-0.5">
          Connect a repository to enable AI-powered SDLC automation
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-0 mb-8">
        {STEPS.map((step, idx) => (
          <div key={step.id} className="flex items-center">
            <div className="flex items-center gap-2">
              <div
                className={clsx(
                  'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold border',
                  idx < stepIndex
                    ? 'bg-[var(--color-accent)] border-[var(--color-accent)] text-white'
                    : idx === stepIndex
                    ? 'border-[var(--color-accent)] text-[var(--color-accent)]'
                    : 'border-slate-600 text-slate-600',
                )}
              >
                {idx < stepIndex ? <CheckIcon className="w-3 h-3" /> : idx + 1}
              </div>
              <div className="hidden sm:block">
                <p
                  className={clsx(
                    'text-xs font-ui font-medium',
                    idx === stepIndex
                      ? 'text-[var(--color-text-primary)]'
                      : idx < stepIndex
                      ? 'text-[var(--color-accent)]'
                      : 'text-slate-500',
                  )}
                >
                  {step.label}
                </p>
              </div>
            </div>
            {idx < STEPS.length - 1 && (
              <ChevronRightIcon className="w-4 h-4 text-slate-600 mx-3" />
            )}
          </div>
        ))}
      </div>

      {/* Step content */}
      {currentStep === 'connect' && (
        <form onSubmit={handleConnect} className="space-y-5">
          {/* Provider selection */}
          <div>
            <label className="block text-xs font-mono text-[var(--color-text-secondary)] mb-2 uppercase tracking-wider">
              Repository Provider
            </label>
            <div className="flex gap-2">
              {REPO_PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProvider(p.id)}
                  className={clsx(
                    'flex items-center gap-2 px-3 py-2 rounded border text-xs font-ui transition-colors',
                    provider === p.id
                      ? 'border-[var(--color-accent)] bg-blue-500/10 text-[var(--color-text-primary)]'
                      : 'border-[var(--color-border)] text-slate-400 hover:border-slate-500 hover:text-slate-200',
                  )}
                >
                  {p.icon}
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Repo URL */}
          <div>
            <label className="block text-xs font-mono text-[var(--color-text-secondary)] mb-2 uppercase tracking-wider">
              Repository URL <span className="text-red-400">*</span>
            </label>
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/acme/my-repo"
              className={clsx(
                'w-full bg-[var(--color-bg-dark)] border border-[var(--color-border)] rounded px-3 py-2',
                'text-sm font-mono text-[var(--color-text-primary)]',
                'placeholder:text-slate-600 focus:outline-none focus:border-[var(--color-accent)]',
                'transition-colors',
              )}
              required
            />
          </div>

          {/* Project name */}
          <div>
            <label className="block text-xs font-mono text-[var(--color-text-secondary)] mb-2 uppercase tracking-wider">
              Project Name <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="My Project"
              className={clsx(
                'w-full bg-[var(--color-bg-dark)] border border-[var(--color-border)] rounded px-3 py-2',
                'text-sm font-ui text-[var(--color-text-primary)]',
                'placeholder:text-slate-600 focus:outline-none focus:border-[var(--color-accent)]',
                'transition-colors',
              )}
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-mono text-[var(--color-text-secondary)] mb-2 uppercase tracking-wider">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the project..."
              rows={3}
              className={clsx(
                'w-full bg-[var(--color-bg-dark)] border border-[var(--color-border)] rounded px-3 py-2',
                'text-sm font-ui text-[var(--color-text-primary)] resize-none',
                'placeholder:text-slate-600 focus:outline-none focus:border-[var(--color-accent)]',
                'transition-colors',
              )}
            />
          </div>

          {error && <p className="text-xs text-red-400 font-mono">{error}</p>}

          <div className="flex gap-3">
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 text-sm font-ui font-medium text-white bg-[var(--color-accent)] rounded hover:bg-blue-500 transition-colors"
            >
              Connect & Index
              <ChevronRightIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="px-4 py-2 text-sm font-ui text-slate-400 border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {currentStep === 'index' && (
        <div className="space-y-5">
          <div className="border border-[var(--color-border)] rounded p-5 bg-[var(--color-surface)]">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded bg-[var(--color-navy)] border border-blue-800/50 flex items-center justify-center">
                <span className="font-mono text-[10px] text-blue-300 animate-pulse">IDX</span>
              </div>
              <div>
                <p className="text-sm font-ui font-medium text-[var(--color-text-primary)]">
                  Indexing {projectName}
                </p>
                <p className="text-xs font-mono text-slate-500">{repoUrl}</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-xs font-mono text-[var(--color-text-secondary)]">
                <span>Reading source files...</span>
                <span>{indexProgress}%</span>
              </div>
              <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent)] rounded-full transition-all duration-300"
                  style={{ width: `${indexProgress}%` }}
                />
              </div>
              <div className="space-y-1 text-[11px] font-mono text-slate-500">
                {indexProgress >= 20 && <p className="text-emerald-400">  Cloning repository...</p>}
                {indexProgress >= 40 && <p className="text-emerald-400">  Parsing TypeScript/JavaScript files...</p>}
                {indexProgress >= 60 && <p className="text-emerald-400">  Extracting symbols and dependencies...</p>}
                {indexProgress >= 80 && <p className="text-emerald-400">  Building knowledge graph...</p>}
                {indexProgress < 100 && <p className="animate-pulse">  {['Analyzing patterns...', 'Detecting architecture...', 'Inferring rules...'][Math.floor(indexProgress / 33)]}</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {currentStep === 'rules' && (
        <div className="space-y-5">
          <div className="text-xs font-ui text-[var(--color-text-secondary)]">
            The agent analyzed your codebase and detected the following rules. Review and adjust before activating automation.
          </div>

          <div className="space-y-2">
            {mockRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-start gap-3 p-3 border border-[var(--color-border)] rounded bg-[var(--color-surface)]"
              >
                <input
                  type="checkbox"
                  defaultChecked={rule.enabled}
                  className="mt-0.5 w-3.5 h-3.5 rounded border-slate-600 bg-[var(--color-bg-dark)] accent-[var(--color-accent)]"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-ui text-[var(--color-text-primary)]">{rule.title}</p>
                </div>
                <span
                  className={clsx(
                    'flex-shrink-0 text-[9px] font-mono border rounded px-1.5 py-0.5',
                    categoryColors[rule.category] ?? categoryColors.custom,
                  )}
                >
                  {rule.category}
                </span>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleFinish}
              disabled={createProject.isPending}
              className="flex items-center gap-2 px-4 py-2 text-sm font-ui font-medium text-white bg-[var(--color-accent)] rounded hover:bg-blue-500 disabled:opacity-50 transition-colors"
            >
              <CheckIcon className="w-4 h-4" />
              {createProject.isPending ? 'Creating...' : 'Activate Project'}
            </button>
            <button
              onClick={() => navigate('/projects')}
              className="px-4 py-2 text-sm font-ui text-slate-400 border border-[var(--color-border)] rounded hover:bg-slate-700/50 transition-colors"
            >
              Skip for now
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
