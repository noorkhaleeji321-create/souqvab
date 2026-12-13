import React, { useState, useMemo } from 'react';
import {
  Search,
  Eye,
  FileEdit,
  Send,
  Trash2,
  ExternalLink,
  Plus,
  LayoutList,
  LayoutGrid,
  Info,
  Clock,
  Check,
  MapPin
} from 'lucide-react';
import { SellerProject, ProductCondition } from '../../types';
import { updateProductStockAndPrice } from '../../services/sellerStore';
import ProjectStatusBadge from './ProjectStatusBadge';

interface ProjectTableProps {
  projects: SellerProject[];
  onAddNewProject: () => void;
  onEditProject: (id: string) => void;
  onPreviewProject: (project: SellerProject) => void;
  onSubmitForReview: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onDeleteAllProjects?: () => void;
  onViewPublicListing?: (project: SellerProject) => void;
  onProjectQuickUpdated?: () => void;
  initialFilterStatus?: string;
}

export const ProjectTable: React.FC<ProjectTableProps> = ({
  projects,
  onAddNewProject,
  onEditProject,
  onPreviewProject,
  onSubmitForReview,
  onDeleteProject,
  onDeleteAllProjects,
  onViewPublicListing,
  onProjectQuickUpdated,
  initialFilterStatus = 'All'
}) => {
  const [statusFilter, setStatusFilter] = useState<string>(initialFilterStatus);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [selectedProjectForReason, setSelectedProjectForReason] = useState<SellerProject | null>(null);

  // Quick inline editing state per project id
  const [quickEdits, setQuickEdits] = useState<Record<string, { price?: string; stock?: string; condition?: ProductCondition }>>({});
  const [savedQuickId, setSavedQuickId] = useState<string | null>(null);

  const handleQuickSave = async (project: SellerProject) => {
    const draft = quickEdits[project.id] || {};
    const nextPrice = draft.price !== undefined ? Number(draft.price) : project.askingPrice;
    const nextStock = draft.stock !== undefined ? Number(draft.stock) : (project.stockQuantity ?? 1);
    const nextCondition = draft.condition || project.condition || 'New';

    await updateProductStockAndPrice(project.id, {
      askingPrice: Math.max(0, nextPrice),
      stockQuantity: Math.max(0, nextStock),
      condition: nextCondition
    });

    setSavedQuickId(project.id);
    setTimeout(() => setSavedQuickId(null), 2000);
    if (onProjectQuickUpdated) onProjectQuickUpdated();
  };

  const handleToggleSold = async (project: SellerProject) => {
    const nextStatus = project.sellerStatus === 'Sold' ? 'Approved' : 'Sold';
    await updateProductStockAndPrice(project.id, {
      sellerStatus: nextStatus,
      stockQuantity: nextStatus === 'Sold' ? 0 : Math.max(1, project.stockQuantity || 1)
    });
    if (onProjectQuickUpdated) onProjectQuickUpdated();
  };

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      if (statusFilter !== 'All' && project.sellerStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesTitle = (project.title || '').toLowerCase().includes(q);
        const matchesDesc = (project.description || '').toLowerCase().includes(q);
        const matchesCat = (project.category || '').toLowerCase().includes(q);
        const matchesCity = (project.city || '').toLowerCase().includes(q);
        if (!matchesTitle && !matchesDesc && !matchesCat && !matchesCity) return false;
      }
      return true;
    });
  }, [projects, statusFilter, searchQuery]);

  return (
    <div className="space-y-6 animate-fade-in-up">
      {/* Header Bar */}
      <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD3] pb-4">
          <div>
            <h1 className="font-serif font-bold text-2xl text-[#2C2A26]">
              My Products & Inventory ({projects.length})
            </h1>
            <p className="text-xs text-[#5D5A53]">
              Update prices, stock quantities, and condition directly, or edit full product details
            </p>
          </div>

          <div className="flex items-center gap-2">
            {projects.length > 0 && (
              <button
                onClick={() => {
                  if (onDeleteAllProjects) {
                    onDeleteAllProjects();
                  } else {
                    projects.forEach((p) => onDeleteProject(p.id));
                  }
                }}
                className="px-3 py-2 bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All</span>
              </button>
            )}

            <button
              onClick={onAddNewProject}
              className="px-4 py-2.5 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all flex items-center gap-2 shrink-0"
            >
              <Plus className="w-4 h-4 text-amber-300" />
              <span>+ Add New Product</span>
            </button>
          </div>
        </div>

        {/* Filter Controls & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F5F2EB] border border-[#E2DDD3] rounded-2xl text-xs font-semibold">
            {['All', 'Draft', 'Pending Review', 'Approved', 'Rejected', 'Sold'].map((st) => {
              const count = st === 'All' ? projects.length : projects.filter((p) => p.sellerStatus === st).length;
              return (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
                    statusFilter === st ? 'bg-white text-[#2C2A26] shadow-2xs font-bold' : 'text-[#5D5A53] hover:text-[#2C2A26]'
                  }`}
                >
                  <span>{st === 'Rejected' ? 'Needs Changes' : st}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold ${
                      statusFilter === st ? 'bg-[#2C2A26] text-[#F5F2EB]' : 'bg-[#EAE5D9] text-[#5D5A53]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 md:w-56">
              <Search className="w-3.5 h-3.5 text-[#8C8275] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products or city..."
                className="w-full pl-8 pr-3 py-2 bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl text-xs focus:outline-none focus:border-[#2C2A26]"
              />
            </div>

            <div className="flex items-center bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl p-0.5">
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg ${viewMode === 'list' ? 'bg-white shadow-2xs text-[#2C2A26]' : 'text-[#8C8275]'}`}
              >
                <LayoutList className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg ${viewMode === 'grid' ? 'bg-white shadow-2xs text-[#2C2A26]' : 'text-[#8C8275]'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedProjectForReason && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start justify-between gap-3 text-xs text-red-900">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold text-red-950 block">Review Feedback for "{selectedProjectForReason.title}":</strong>
              <p className="mt-0.5">{selectedProjectForReason.rejectionReason}</p>
            </div>
          </div>
          <button onClick={() => setSelectedProjectForReason(null)} className="text-xs text-red-800 underline font-bold">
            Dismiss
          </button>
        </div>
      )}

      {filteredProjects.length === 0 ? (
        <div className="bg-white border border-[#E2DDD3] rounded-3xl p-12 text-center space-y-3">
          <Search className="w-10 h-10 text-[#8C8275] mx-auto" />
          <h3 className="font-serif font-bold text-lg text-[#2C2A26]">No Products Found</h3>
          <button
            onClick={() => {
              setStatusFilter('All');
              setSearchQuery('');
            }}
            className="px-4 py-2 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white border border-[#E2DDD3] rounded-3xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2DDD3] bg-[#FDFCF9] text-[11px] font-bold uppercase tracking-wider text-[#8C8275]">
                  <th className="py-3.5 px-4 sm:px-6">Product</th>
                  <th className="py-3.5 px-4">Category & City</th>
                  <th className="py-3.5 px-4">Quick Price & Stock</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD3] text-xs">
                {filteredProjects.map((project) => {
                  const qe = quickEdits[project.id] || {};
                  const priceVal = qe.price !== undefined ? qe.price : String(project.askingPrice || 0);
                  const stockVal = qe.stock !== undefined ? qe.stock : String(project.stockQuantity ?? 1);
                  const condVal = qe.condition || project.condition || 'New';

                  return (
                    <tr key={project.id} className="hover:bg-[#FDFCF9] transition-colors">
                      <td className="py-4 px-4 sm:px-6">
                        <div className="flex items-center gap-3.5 min-w-[200px]">
                          <img
                            src={project.imageUrl || '/souqvab-default-product.jpg'}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/souqvab-default-product.jpg';
                            }}
                            alt={project.title}
                            className="w-12 h-12 rounded-xl object-cover border border-[#E2DDD3] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div>
                            <h4 className="font-serif font-bold text-sm text-[#2C2A26]">{project.title}</h4>
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                              {condVal} • {project.viewsCount || 0} views
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-semibold text-[#2C2A26] block">{project.category}</span>
                        <span className="text-[11px] text-[#8C8275] flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {project.city || 'Casablanca'}
                        </span>
                      </td>

                      {/* Quick Inline Price + Stock Editor */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={priceVal}
                            onChange={(e) =>
                              setQuickEdits((prev) => ({
                                ...prev,
                                [project.id]: { ...(prev[project.id] || {}), price: e.target.value }
                              }))
                            }
                            className="w-20 px-2 py-1 bg-[#FAF8F5] border border-[#E2DDD3] rounded-lg text-xs font-bold text-[#2C2A26]"
                            title="Price (DH)"
                          />
                          <span className="text-[10px] text-[#8C8275]">DH</span>

                          <input
                            type="number"
                            min={0}
                            value={stockVal}
                            onChange={(e) =>
                              setQuickEdits((prev) => ({
                                ...prev,
                                [project.id]: { ...(prev[project.id] || {}), stock: e.target.value }
                              }))
                            }
                            className="w-14 px-2 py-1 bg-[#FAF8F5] border border-[#E2DDD3] rounded-lg text-xs font-bold text-emerald-800"
                            title="Stock quantity"
                          />
                          <span className="text-[10px] text-[#8C8275]">qty</span>

                          <button
                            type="button"
                            onClick={() => handleQuickSave(project)}
                            className="p-1.5 bg-[#2C2A26] hover:bg-black text-white rounded-lg"
                            title="Save price & stock"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          </button>
                        </div>
                        {savedQuickId === project.id && (
                          <span className="text-[10px] text-emerald-700 font-bold block mt-0.5">Saved!</span>
                        )}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <ProjectStatusBadge
                          status={project.sellerStatus}
                          isModified={project.isModifiedAfterApproval || project.hasPendingChanges}
                          rejectionReason={project.rejectionReason}
                          size="sm"
                        />
                        {(project.sellerStatus === 'Approved' || project.sellerStatus === 'Sold') && (
                          <button
                            type="button"
                            onClick={() => handleToggleSold(project)}
                            className="block mt-1 text-[10px] font-bold underline text-[#5D5A53] hover:text-[#2C2A26]"
                          >
                            {project.sellerStatus === 'Sold' ? 'Mark Available' : 'Mark as Sold'}
                          </button>
                        )}
                      </td>

                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => onPreviewProject(project)}
                            className="p-2 text-[#5D5A53] hover:text-[#2C2A26] hover:bg-[#F5F2EB] rounded-lg transition-all"
                            title="Preview Product"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => onEditProject(project.id)}
                            className="p-2 text-amber-700 hover:text-amber-900 hover:bg-amber-50 rounded-lg transition-all"
                            title="Edit Product"
                          >
                            <FileEdit className="w-4 h-4" />
                          </button>

                          {(project.sellerStatus === 'Draft' || project.sellerStatus === 'Rejected') && (
                            <button
                              onClick={() => onSubmitForReview(project.id)}
                              className="px-2.5 py-1 bg-[#2C2A26] text-[#F5F2EB] hover:bg-[#423E38] rounded-lg text-[11px] font-bold transition-all flex items-center gap-1"
                            >
                              <Send className="w-3 h-3 text-amber-300" />
                              <span>Publish</span>
                            </button>
                          )}

                          {project.sellerStatus === 'Approved' && onViewPublicListing && (
                            <button
                              onClick={() => onViewPublicListing(project)}
                              className="px-2.5 py-1 bg-emerald-700 text-white hover:bg-emerald-800 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>View</span>
                            </button>
                          )}

                          {project.sellerStatus === 'Pending Review' && (
                            <span className="px-2 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-semibold flex items-center gap-1">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>In Review</span>
                            </span>
                          )}

                          <button
                            onClick={() => onDeleteProject(project.id)}
                            className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-all"
                            title="Delete Product"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              className="bg-white border border-[#E2DDD3] rounded-3xl p-5 space-y-4 hover:border-[#2C2A26] transition-all shadow-sm flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="relative h-40 rounded-2xl overflow-hidden border border-[#E2DDD3]">
                  <img
                    src={project.imageUrl || '/souqvab-default-product.jpg'}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = '/souqvab-default-product.jpg';
                    }}
                    alt={project.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute top-3 left-3">
                    <ProjectStatusBadge
                      status={project.sellerStatus}
                      isModified={project.isModifiedAfterApproval || project.hasPendingChanges}
                      size="sm"
                    />
                  </div>
                  <div className="absolute bottom-3 right-3 bg-black/75 text-white px-2.5 py-1 rounded-lg text-xs font-bold">
                    {(project.askingPrice || 0).toLocaleString()} DH
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C8275]">
                    {project.category} • {project.condition || 'New'} • {project.city || 'Morocco'}
                  </span>
                  <h4 className="font-serif font-bold text-lg text-[#2C2A26]">{project.title}</h4>
                  <p className="text-xs text-[#5D5A53] line-clamp-2 mt-1">{project.description || project.tagline}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E2DDD3] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-700">
                  Stock: {project.stockQuantity ?? 1}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onPreviewProject(project)}
                    className="px-3 py-1.5 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl text-xs font-semibold text-[#2C2A26]"
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => onEditProject(project.id)}
                    className="px-3.5 py-1.5 bg-[#2C2A26] text-[#F5F2EB] rounded-xl text-xs font-bold"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => onDeleteProject(project.id)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ProjectTable;
