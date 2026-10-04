import React, { useState, useEffect } from 'react';
import { Project, DaytonaSettings } from './types/index.js';
import { api } from './api/client.js';
import { ToastProvider, useToast } from './context/ToastContext.js';
import { Navbar } from './components/Navbar.js';
import { Sidebar, NavView } from './components/Sidebar.js';
import { DashboardView } from './views/DashboardView.js';
import { ProjectsView } from './views/ProjectsView.js';
import { ProjectDetailView } from './views/ProjectDetailView.js';
import { TelegramBotsView } from './views/TelegramBotsView.js';
import { DomainsView } from './views/DomainsView.js';
import { SettingsView } from './views/SettingsView.js';
import { CreateProjectModal } from './components/CreateProjectModal.js';
import { DeleteConfirmModal } from './components/DeleteConfirmModal.js';

function MainApp() {
  const { success, error, info } = useToast();
  const [currentView, setCurrentView] = useState<NavView>('dashboard');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [settings, setSettings] = useState<DaytonaSettings | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [loading, setLoading] = useState(true);

  // Fetch initial data
  const fetchData = async () => {
    try {
      const [projList, setts] = await Promise.all([api.getProjects(), api.getSettings()]);
      setProjects(projList);
      setSettings(setts);
      // Keep selected project updated
      if (selectedProject) {
        const updated = projList.find((p) => p.id === selectedProject.id);
        if (updated) setSelectedProject(updated);
      }
    } catch (err: any) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll project statuses every 3 seconds
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, [selectedProject?.id]);

  // Deployment action
  const handleDeploy = async (project: Project) => {
    try {
      info(`Deploying ${project.name}...`);
      await api.deployProject(project.id);
      success(`Deployment initiated for ${project.name}`);
      fetchData();
    } catch (err: any) {
      error(`Deployment failed: ${err.message}`);
    }
  };

  // Stop action
  const handleStop = async (project: Project) => {
    try {
      await api.stopProject(project.id);
      success(`Stopped ${project.name}`);
      fetchData();
    } catch (err: any) {
      error(`Stop failed: ${err.message}`);
    }
  };

  // Restart action
  const handleRestart = async (project: Project) => {
    try {
      info(`Restarting ${project.name}...`);
      await api.restartProject(project.id);
      success(`Restart initiated for ${project.name}`);
      fetchData();
    } catch (err: any) {
      error(`Restart failed: ${err.message}`);
    }
  };

  // Trigger delete modal
  const handleDelete = (project: Project) => {
    setProjectToDelete(project);
  };

  // Perform confirmed deletion
  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setIsDeletingProject(true);
    try {
      await api.deleteProject(projectToDelete.id);
      success(`Deleted ${projectToDelete.name}`);
      if (selectedProject?.id === projectToDelete.id) {
        setSelectedProject(null);
      }
      setProjectToDelete(null);
      fetchData();
    } catch (err: any) {
      error(`Delete failed: ${err.message}`);
    } finally {
      setIsDeletingProject(false);
    }
  };

  const handleSelectProject = (project: Project) => {
    setSelectedProject(project);
  };

  const handleBackToProjects = () => {
    setSelectedProject(null);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <Navbar onOpenCreateModal={() => setIsCreateModalOpen(true)} settings={settings} />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          currentView={selectedProject ? ('projects' as NavView) : currentView}
          onNavigate={(view) => {
            setSelectedProject(null);
            setCurrentView(view);
          }}
          projects={projects}
        />

        <main className="flex-1 p-6 overflow-y-auto max-w-7xl mx-auto w-full">
          {selectedProject ? (
            <ProjectDetailView
              project={selectedProject}
              onBack={handleBackToProjects}
              onDeploy={handleDeploy}
              onStop={handleStop}
              onRestart={handleRestart}
              onDelete={handleDelete}
              onUpdate={(updated) => {
                setSelectedProject(updated);
                fetchData();
              }}
            />
          ) : currentView === 'dashboard' ? (
            <DashboardView
              projects={projects}
              settings={settings}
              onSelectProject={handleSelectProject}
              onDeployProject={handleDeploy}
              onStopProject={handleStop}
              onRestartProject={handleRestart}
              onDeleteProject={handleDelete}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
            />
          ) : currentView === 'projects' ? (
            <ProjectsView
              projects={projects}
              onSelectProject={handleSelectProject}
              onDeployProject={handleDeploy}
              onStopProject={handleStop}
              onRestartProject={handleRestart}
              onDeleteProject={handleDelete}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
            />
          ) : currentView === 'telegram-bots' ? (
            <TelegramBotsView
              projects={projects}
              onSelectProject={handleSelectProject}
              onDeployProject={handleDeploy}
              onStopProject={handleStop}
              onRestartProject={handleRestart}
              onDeleteProject={handleDelete}
              onOpenCreateModal={() => setIsCreateModalOpen(true)}
              onRefresh={fetchData}
            />
          ) : currentView === 'domains' ? (
            <DomainsView projects={projects} onRefresh={fetchData} />
          ) : currentView === 'settings' && settings ? (
            <SettingsView
              settings={settings}
              onUpdateSettings={(newSettings) => setSettings(newSettings)}
            />
          ) : null}
        </main>
      </div>

      <CreateProjectModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreated={(newProj) => {
          fetchData();
          setSelectedProject(newProj);
        }}
        settings={settings}
      />

      <DeleteConfirmModal
        isOpen={!!projectToDelete}
        projectName={projectToDelete?.name}
        sandboxId={projectToDelete?.sandboxId}
        isDeleting={isDeletingProject}
        onConfirm={handleConfirmDelete}
        onCancel={() => setProjectToDelete(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <MainApp />
    </ToastProvider>
  );
}
