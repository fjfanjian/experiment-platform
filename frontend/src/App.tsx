import { Routes, Route } from 'react-router-dom'
import Layout from '@/components/layout/Layout'
import DashboardPage from '@/pages/DashboardPage'
import QueuePage from '@/pages/QueuePage'
import QueueDetailPage from '@/pages/QueueDetailPage'
import PipelinePage from '@/pages/PipelinePage'
import RunDetailPage from '@/pages/RunDetailPage'
import ExperimentsPage from '@/pages/ExperimentsPage'
import ResourcesPage from '@/pages/ResourcesPage'
import LogsPage from '@/pages/LogsPage'
import SettingsPage from '@/pages/SettingsPage'
import ServicesPage from '@/pages/ServicesPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/queue" element={<QueuePage />} />
        <Route path="/queue/:id" element={<QueueDetailPage />} />
        <Route path="/pipeline" element={<PipelinePage />} />
        <Route path="/experiments" element={<ExperimentsPage />} />
        <Route path="/experiments/:runId" element={<RunDetailPage />} />
        <Route path="/resources" element={<ResourcesPage />} />
        <Route path="/logs" element={<LogsPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}
