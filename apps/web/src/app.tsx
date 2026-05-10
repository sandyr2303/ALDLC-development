import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { ErrorBoundary } from '@/components/error-boundary'

// Eager imports for small/critical pages
import DashboardPage from '@/pages/dashboard/index'
import NotFoundPage from '@/pages/not-found'

// Lazy imports for heavy pages
const ProjectsPage         = lazy(() => import('@/pages/projects/index'))
const NewProjectPage        = lazy(() => import('@/pages/projects/new'))
const ProjectDetailPage     = lazy(() => import('@/pages/projects/[id]/index'))
const ProjectKnowledgePage  = lazy(() => import('@/pages/projects/[id]/knowledge'))
const RequirementsPage      = lazy(() => import('@/pages/requirements/index'))
const SourcesPage           = lazy(() => import('@/pages/requirements/sources'))
const SpecDetailPage        = lazy(() => import('@/pages/requirements/[id]'))
const BuildPage             = lazy(() => import('@/pages/build/index'))
const TaskDetailPage        = lazy(() => import('@/pages/build/[taskId]'))
const MonitoringPage        = lazy(() => import('@/pages/monitoring/index'))
const IncidentDetailPage    = lazy(() => import('@/pages/monitoring/[incidentId]'))
const ActivityPage          = lazy(() => import('@/pages/activity/index'))
const CostsPage             = lazy(() => import('@/pages/admin/costs'))
const UsagePage             = lazy(() => import('@/pages/admin/usage'))
const CodebasePage          = lazy(() => import('@/pages/codebase/index'))
const IntegrationsPage      = lazy(() => import('@/pages/integrations/index'))
const SecurityPage          = lazy(() => import('@/pages/security/index'))
const TeamPage              = lazy(() => import('@/pages/settings/team'))
const BillingPage           = lazy(() => import('@/pages/settings/billing'))
const ApiKeysPage           = lazy(() => import('@/pages/settings/api-keys'))
const PreferencesPage       = lazy(() => import('@/pages/settings/preferences'))
const FlowsPage             = lazy(() => import('@/pages/flows/index'))

function PageLoader() {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      height: 'calc(100vh - var(--topbar-height))',
      fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)'
    }}>
      Loading…
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />

            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/new" element={<NewProjectPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route path="/projects/:id/knowledge" element={<ProjectKnowledgePage />} />

            <Route path="/requirements" element={<RequirementsPage />} />
            <Route path="/requirements/sources" element={<SourcesPage />} />
            <Route path="/requirements/:id" element={<SpecDetailPage />} />

            <Route path="/build" element={<BuildPage />} />
            <Route path="/build/:taskId" element={<TaskDetailPage />} />

            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/monitoring/:incidentId" element={<IncidentDetailPage />} />

            <Route path="/activity" element={<ActivityPage />} />

            <Route path="/admin" element={<CostsPage />} />
            <Route path="/admin/costs" element={<CostsPage />} />
            <Route path="/admin/usage" element={<UsagePage />} />

            <Route path="/codebase" element={<CodebasePage />} />
            <Route path="/flows" element={<FlowsPage />} />
            <Route path="/integrations" element={<IntegrationsPage />} />

            <Route path="/security" element={<SecurityPage />} />
            <Route path="/settings" element={<Navigate to="/settings/team" replace />} />
            <Route path="/settings/team" element={<TeamPage />} />
            <Route path="/settings/billing" element={<BillingPage />} />
            <Route path="/settings/api" element={<ApiKeysPage />} />
            <Route path="/settings/preferences" element={<PreferencesPage />} />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AppShell>
    </ErrorBoundary>
  )
}
