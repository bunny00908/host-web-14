import React, { useState } from 'react';
import { Boxes, Plus, Search, Filter } from 'lucide-react';
import { Project, ProjectType } from '../types/index.js';
import { ProjectCard } from '../components/ProjectCard.js';

interface ProjectsViewProps {
  projects: Project[];
  onSelectProject: (project: Project) => void;
  onDeployProject: (project: Project) => void;
  onStopProject: (project: Project) => void;
  onRestartProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onOpenCreateModal: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  onSelectProject,
  onDeployProject,
  onStopProject,
  onRestartProject,
  onDeleteProject,
  onOpenCreateModal,
}) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredProjects = projects.filter((p) => {
    const matchesType = filterType === 'all' || p.type === filterType;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      p.sandboxId.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="space-y-5">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight">Projects Management</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Manage your Daytona sandboxes, execution processes, and configurations.
          </p>
        </div>

        <button
          onClick={onOpenCreateModal}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Project</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl border border-zinc-800 bg-zinc-900/40">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto">
          {['all', 'telegram', 'python-api', 'static', 'nodejs', 'custom'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer whitespace-nowrap ${
                filterType === t
                  ? 'bg-zinc-800 text-white border border-zinc-700 font-semibold shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900'
              }`}
            >
              {t === 'all'
                ? `All (${projects.length})`
                : t === 'telegram'
                ? 'Telegram'
                : t === 'python-api'
                ? 'Python API'
                : t === 'static'
                ? 'Static HTML'
                : t === 'nodejs'
                ? 'Node.js'
                : 'Custom'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects or sandbox ID..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-700"
          />
        </div>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-zinc-800 rounded-2xl bg-zinc-900/20">
          <Boxes className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
          <p className="text-xs text-zinc-400 font-medium">No matching projects found</p>
          <span className="text-[11px] text-zinc-500">Try adjusting your filter or search query</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onSelect={onSelectProject}
              onDeploy={onDeployProject}
              onStop={onStopProject}
              onRestart={onRestartProject}
              onDelete={onDeleteProject}
            />
          ))}
        </div>
      )}
    </div>
  );
};
