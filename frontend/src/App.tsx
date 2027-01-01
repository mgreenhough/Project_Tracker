import { Routes, Route, Link } from 'react-router-dom'
import { useEffect, memo, useCallback, useState, useMemo, useRef } from 'react'
import { useAuth } from './hooks/useAuth'
import { useCheckIn } from './hooks/useCheckIn'
import { useProjectStore } from './store/useProjectStore'
import { useTabStore } from './store/useTabStore'
import { activeProjectsSorted, archivedProjectsSorted } from './store/selectors'
import { ProjectStack } from './components/ProjectStack'
import { ArchivedRow } from './components/ArchivedRow'
import { LoginPage } from './components/LoginPage'
import { TabBar } from './components/TabBar'
import { CheckInModal } from './components/CheckInModal'
import { CheckInSettings } from './components/CheckInSettings'
import { RunningTimerSummary } from './components/RunningTimerSummary'
import { fetchTabTotalTime } from './api'
import { useTimerStore } from './store/useTimerStore'

function SkeletonCard() {
  return (
    <div className="w-[320px] rounded-xl p-4 flex flex-col gap-3 bg-gray-900/40 border border-gray-800 animate-pulse flex-shrink-0">
      <div className="h-5 bg-gray-800 rounded w-3/4" />
      <div className="h-3 bg-gray-800 rounded w-1/3" />
      <div className="flex flex-col gap-2 mt-2">
        <div className="h-4 bg-gray-800 rounded w-full" />
        <div className="h-4 bg-gray-800 rounded w-5/6" />
        <div className="h-4 bg-gray-800 rounded w-4/5" />
      </div>
    </div>
  )
}

const MainLayout = memo(function MainLayout() {
  const projects = useProjectStore((s) => s.projects)
  const isLoading = useProjectStore((s) => s.isLoading)
  const error = useProjectStore((s) => s.error)
  const addProject = useProjectStore((s) => s.addProject)
  const reorderProjects = useProjectStore((s) => s.reorderProjects)
  const loadProjects = useProjectStore((s) => s.loadProjects)
  const setError = useProjectStore((s) => s.setError)
  const { isAdmin, logout, isLoading: authLoading, getValidToken } = useAuth()
  const loadTimers = useTimerStore((s) => s.loadTimers)
  const loadedTimerSteps = useRef<Set<string>>(new Set())

  const tabs = useTabStore((s) => s.tabs)
  const activeTabId = useTabStore((s) => s.activeTabId)
  const loadTabs = useTabStore((s) => s.loadTabs)

  const [tabTotalSeconds, setTabTotalSeconds] = useState<number>(0)

  // Check-in functionality
  const {
    isCheckInPending,
    pendingCheckIn,
    formattedAwayTime,
    resumeTimer,
    skipCheckIn,
  } = useCheckIn()

  useEffect(() => {
    if (!authLoading) {
      loadProjects()
      loadTabs()
    }
  }, [loadProjects, loadTabs, authLoading])

  useEffect(() => {
    if (authLoading) return
    let cancelled = false
    void getValidToken().then((token) => {
      if (!token || cancelled) return
      for (const project of projects) {
        for (const step of project.steps) {
          if (step.timerCount > 0 && !loadedTimerSteps.current.has(step.id)) {
            loadedTimerSteps.current.add(step.id)
            void loadTimers(step.id)
          }
        }
      }
    })
    return () => {
      cancelled = true
    }
  }, [projects, authLoading, getValidToken, loadTimers])

  // Load tab total time when active tab changes
  useEffect(() => {
    let cancelled = false
    if (activeTabId && isAdmin) {
      fetchTabTotalTime(activeTabId)
        .then((data) => {
          if (!cancelled) setTabTotalSeconds(data.totalSeconds)
        })
        .catch(() => {
          if (!cancelled) setTabTotalSeconds(0)
        })
    } else {
      setTabTotalSeconds(0)
    }
    return () => {
      cancelled = true
    }
  }, [activeTabId, isAdmin])

  const active = activeProjectsSorted(projects, activeTabId)
  const archived = archivedProjectsSorted(projects, activeTabId)

  const activeTabName = tabs.find((t) => t.id === activeTabId)?.name ?? 'Project'

  // Format tab total time
  const formattedTabTotal = useMemo(() => {
    if (tabTotalSeconds === 0) return null
    const hours = Math.floor(tabTotalSeconds / 3600)
    const minutes = Math.floor((tabTotalSeconds % 3600) / 60)
    const seconds = tabTotalSeconds % 60
    if (hours > 0) {
      return `⏱ Total investment: ${hours}h ${minutes}m ${seconds}s`
    } else if (minutes > 0) {
      return `⏱ Total investment: ${minutes}m ${seconds}s`
    }
    return `⏱ Total investment: ${seconds}s`
  }, [tabTotalSeconds])

  const handleAddProject = useCallback(() => {
    addProject({
      title: 'New Project',
      description: null,
      isPublic: true,
      isArchived: false,
      dueDate: null,
      tabId: activeTabId ?? null,
    })
  }, [addProject, activeTabId])

  return (
    <div className="min-h-screen bg-gray-950 text-white p-4 md:p-6 overflow-y-auto">
      <TabBar isAdmin={isAdmin} />

      <div className="flex flex-col gap-4 mb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col">
          <h1 className="text-2xl font-bold tracking-tight neon-title">{activeTabName} Project Stack</h1>
          {formattedTabTotal && (
            <span className="text-xs text-gray-400 font-mono mt-1">{formattedTabTotal}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col items-stretch gap-3 sm:items-end">
          <RunningTimerSummary isAdmin={isAdmin} />
          <div className="flex flex-wrap items-center justify-end gap-3">
            {authLoading ? (
              <span className="text-xs text-gray-500">Loading…</span>
            ) : isAdmin ? (
              <>
                <span className="text-xs text-emerald-400 border border-emerald-400/30 px-2 py-1 rounded">Admin</span>
                <CheckInSettings />
                <button
                  className="px-4 py-2 bg-neon-blue/20 text-neon-blue border border-neon-blue/40 rounded-lg text-sm font-medium active:bg-neon-blue/30 transition-colors tap-active"
                  onClick={handleAddProject}
                >
                  + Project
                </button>
                <button
                  onClick={logout}
                  className="px-4 py-2 bg-neon-blue/20 text-neon-blue border border-neon-blue/40 rounded-lg text-sm font-medium active:bg-neon-blue/30 transition-colors tap-active"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <CheckInSettings />
                <Link
                  to="/login"
                  className="px-4 py-2 bg-gray-800 text-gray-300 border border-gray-700 rounded-lg text-sm font-medium active:bg-gray-700 transition-colors tap-active"
                >
                  Login
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {isLoading && projects.length === 0 && (
        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      )}

      {error && (
        <div className="mb-4 flex items-center gap-3 text-xs text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2 min-h-[50px]">
          <span>{error}</span>
          <button
            onClick={() => setError(null)}
            className="text-gray-400 hover:text-white ml-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      <ProjectStack projects={active} isAdmin={isAdmin} onReorder={reorderProjects} />
      <ArchivedRow projects={archived} isAdmin={isAdmin} />

      {/* Check-in modal */}
      <CheckInModal
        isOpen={isAdmin && isCheckInPending}
        timer={isAdmin ? pendingCheckIn?.timer ?? null : null}
        formattedAwayTime={formattedAwayTime}
        onResume={resumeTimer}
        onSkip={skipCheckIn}
      />
    </div>
  )
})

function App() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />} />
      <Route path="/login" element={<LoginPage />} />
    </Routes>
  )
}

export default App