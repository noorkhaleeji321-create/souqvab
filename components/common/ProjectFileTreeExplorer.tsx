import React, { useState, useMemo, useEffect } from 'react';
import {
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Eye,
  X,
  Trash2,
  Lock,
  Check,
  AlertTriangle,
  FileCode,
  FileText,
  Database,
  Settings,
  Archive,
  Layers,
  FolderTree,
  List,
  Sparkles
} from 'lucide-react';
import { ProjectSecureFile } from '../../types';

export interface FileTreeNode {
  id: string;
  name: string;
  fullPath: string;
  isFolder: boolean;
  file?: ProjectSecureFile;
  children: FileTreeNode[];
  size: number;
  fileCount: number;
  folderCount: number;
}

interface ProjectFileTreeExplorerProps {
  files: ProjectSecureFile[];
  onRemoveFile?: (fileId: string) => void;
  onRemoveFolder?: (folderPath: string, fileIds: string[]) => void;
  onPreviewFile?: (file: ProjectSecureFile) => void;
  readOnly?: boolean;
  searchQuery?: string;
  categoryFilter?: 'all' | 'code' | 'db' | 'config' | 'docs';
}

// Clean File Size Formatter
export const formatFileSizeClean = (bytes?: number, fallbackMb: number = 0): string => {
  if (bytes === 0) return '0 B';
  if (!bytes || bytes < 0 || isNaN(bytes)) {
    return fallbackMb > 0 ? `${fallbackMb.toFixed(2)} MB` : '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

// Extension and category styling helper
export const getFileCategoryInfo = (filename: string) => {
  const safeName = String(filename || '');
  const ext = safeName.split('.').pop()?.toLowerCase() || '';
  if (['tsx', 'jsx', 'ts', 'js'].includes(ext)) {
    return { ext: ext.toUpperCase(), label: 'Code', color: 'bg-blue-50 text-blue-800 border-blue-200', category: 'code' };
  }
  if (['sql', 'db', 'sqlite', 'prisma'].includes(ext)) {
    return { ext: 'SQL', label: 'Database', color: 'bg-amber-50 text-amber-800 border-amber-200', category: 'db' };
  }
  if (['json', 'yaml', 'yml', 'toml', 'xml'].includes(ext)) {
    return { ext: 'JSON', label: 'Config', color: 'bg-yellow-50 text-yellow-800 border-yellow-200', category: 'config' };
  }
  if (['env', 'example'].includes(ext) || safeName.includes('.env')) {
    return { ext: 'ENV', label: 'Environment', color: 'bg-emerald-50 text-emerald-800 border-emerald-200', category: 'config' };
  }
  if (['md', 'txt', 'pdf', 'doc', 'docx'].includes(ext)) {
    return { ext: ext.toUpperCase(), label: 'Docs', color: 'bg-purple-50 text-purple-800 border-purple-200', category: 'docs' };
  }
  if (['css', 'scss', 'less', 'html'].includes(ext)) {
    return { ext: ext.toUpperCase(), label: 'Style/UI', color: 'bg-teal-50 text-teal-800 border-teal-200', category: 'code' };
  }
  if (['zip', 'gz', 'tar', 'rar'].includes(ext)) {
    return { ext: 'ZIP', label: 'Archive', color: 'bg-orange-50 text-orange-800 border-orange-200', category: 'code' };
  }
  return { ext: ext.toUpperCase() || 'FILE', label: 'File', color: 'bg-gray-50 text-gray-800 border-gray-200', category: 'code' };
};

// Build hierarchical tree from flat files
export const buildFileTree = (files: ProjectSecureFile[]): { rootNodes: FileTreeNode[]; totalFolders: number } => {
  const root: { [key: string]: any } = {};
  let totalFolderCount = 0;

  // Filter out pure container wrappers if extracted files exist
  const effectiveFiles = files.filter(f => !f.isZipContainer || files.length === 1);

  effectiveFiles.forEach((file) => {
    const rawPath = file.path || file.name;
    const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = normalized.split('/');

    let current = root;
    let accumulatedPath = '';

    parts.forEach((part, index) => {
      const isFile = index === parts.length - 1;
      accumulatedPath = accumulatedPath ? `${accumulatedPath}/${part}` : part;

      if (isFile) {
        current[`__file__${part}`] = {
          id: file.id,
          name: part,
          fullPath: accumulatedPath,
          isFolder: false,
          file,
          children: [],
          size: file.size || 0,
          fileCount: 1,
          folderCount: 0
        };
      } else {
        if (!current[part]) {
          totalFolderCount++;
          current[part] = {
            id: `folder-${accumulatedPath}`,
            name: part,
            fullPath: accumulatedPath,
            isFolder: true,
            childrenMap: {},
            size: 0,
            fileCount: 0,
            folderCount: 0
          };
        }
        current = current[part].childrenMap;
      }
    });
  });

  // Convert nested maps to array of tree nodes recursively
  const convertToArray = (nodeMap: { [key: string]: any }): FileTreeNode[] => {
    const nodes: FileTreeNode[] = [];

    Object.keys(nodeMap).forEach((key) => {
      const item = nodeMap[key];
      if (item.isFolder) {
        const childNodes = convertToArray(item.childrenMap);
        const folderSize = childNodes.reduce((acc, c) => acc + c.size, 0);
        const fileCount = childNodes.reduce((acc, c) => acc + c.fileCount, 0);
        const folderCount = childNodes.reduce((acc, c) => acc + (c.isFolder ? 1 + c.folderCount : 0), 0);

        nodes.push({
          id: item.id,
          name: item.name,
          fullPath: item.fullPath,
          isFolder: true,
          children: childNodes,
          size: folderSize,
          fileCount,
          folderCount
        });
      } else {
        nodes.push(item);
      }
    });

    // Sort folders first, then files alphabetically
    return nodes.sort((a, b) => {
      if (a.isFolder && !b.isFolder) return -1;
      if (!a.isFolder && b.isFolder) return 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  };

  const rootNodes = convertToArray(root);
  return { rootNodes, totalFolders: totalFolderCount };
};

export const ProjectFileTreeExplorer: React.FC<ProjectFileTreeExplorerProps> = ({
  files,
  onRemoveFile,
  onRemoveFolder,
  onPreviewFile,
  readOnly = false,
  searchQuery = '',
  categoryFilter = 'all'
}) => {
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<'tree' | 'flat'>('tree');

  // Build the tree
  const { rootNodes, totalFolders } = useMemo(() => {
    return buildFileTree(files);
  }, [files]);

  // Expand all folders by default only when a new file set is loaded
  useEffect(() => {
    if (rootNodes.length > 0 && expandedFolders.size === 0) {
      const allFolderPaths = new Set<string>();
      const collectFolderPaths = (nodes: FileTreeNode[]) => {
        nodes.forEach(node => {
          if (node.isFolder) {
            allFolderPaths.add(node.fullPath);
            collectFolderPaths(node.children);
          }
        });
      };
      collectFolderPaths(rootNodes);
      setExpandedFolders(allFolderPaths);
    }
  }, [rootNodes]);

  // When search query is active, ensure relevant folders are expanded
  useEffect(() => {
    if (!searchQuery.trim()) return;
    const query = searchQuery.toLowerCase();
    const matchingFolders = new Set<string>();

    const checkAndExpand = (node: FileTreeNode): boolean => {
      if (node.isFolder) {
        let hasMatchingChild = false;
        node.children.forEach(child => {
          if (checkAndExpand(child)) {
            hasMatchingChild = true;
          }
        });
        if (hasMatchingChild || node.name.toLowerCase().includes(query)) {
          matchingFolders.add(node.fullPath);
          return true;
        }
        return false;
      } else {
        const match =
          (node.name || '').toLowerCase().includes(query) ||
          (node.fullPath || '').toLowerCase().includes(query);
        return match;
      }
    };

    rootNodes.forEach(node => checkAndExpand(node));
    if (matchingFolders.size > 0) {
      setExpandedFolders(prev => new Set([...prev, ...matchingFolders]));
    }
  }, [searchQuery, rootNodes]);

  const toggleFolder = (folderPath: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(folderPath)) {
        next.delete(folderPath);
      } else {
        next.add(folderPath);
      }
      return next;
    });
  };

  const expandAll = () => {
    const allFolderPaths = new Set<string>();
    const collectFolderPaths = (nodes: FileTreeNode[]) => {
      nodes.forEach(node => {
        if (node.isFolder) {
          allFolderPaths.add(node.fullPath);
          collectFolderPaths(node.children);
        }
      });
    };
    collectFolderPaths(rootNodes);
    setExpandedFolders(allFolderPaths);
  };

  const collapseAll = () => {
    setExpandedFolders(new Set());
  };

  // Collect all file IDs within a folder node
  const collectFileIdsInNode = (node: FileTreeNode): string[] => {
    const ids: string[] = [];
    if (!node.isFolder && node.file?.id) {
      ids.push(node.file.id);
    } else if (node.isFolder) {
      node.children.forEach(child => {
        ids.push(...collectFileIdsInNode(child));
      });
    }
    return ids;
  };

  // Filter node by search and category
  const nodeMatchesFilter = (node: FileTreeNode): boolean => {
    if (node.isFolder) {
      return node.children.some(child => nodeMatchesFilter(child));
    }
    const file = node.file;
    if (!file) return false;

    const info = getFileCategoryInfo(file.name || file.path || '');
    if (categoryFilter !== 'all' && info.category !== categoryFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const nameMatch = (file.name || '').toLowerCase().includes(query);
      const pathMatch = (file.path || '').toLowerCase().includes(query);
      return nameMatch || pathMatch;
    }

    return true;
  };

  // Render a tree node recursively
  const renderTreeNode = (node: FileTreeNode, depth: number = 0): React.ReactNode => {
    if (!nodeMatchesFilter(node)) return null;

    if (node.isFolder) {
      const isExpanded = expandedFolders.has(node.fullPath);
      const visibleChildren = node.children.filter(c => nodeMatchesFilter(c));

      return (
        <div key={node.id} className="select-none">
          <div
            onClick={() => toggleFolder(node.fullPath)}
            style={{ paddingLeft: `${Math.max(8, depth * 18 + 8)}px` }}
            className={`py-2 pr-3 flex items-center justify-between rounded-xl transition-all cursor-pointer group ${
              isExpanded
                ? 'bg-amber-50/70 border border-amber-200/80 text-amber-950 font-bold'
                : 'hover:bg-stone-100/80 text-[#2C2A26] font-semibold border border-transparent'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-amber-700 p-0.5">
                {isExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </span>

              <div className="p-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-200 flex items-center justify-center shrink-0">
                {isExpanded ? (
                  <FolderOpen className="w-3.5 h-3.5 text-amber-800" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-amber-700" />
                )}
              </div>

              <span className="text-xs font-mono truncate">{node.name}/</span>

              <span className="text-[10px] font-sans font-medium text-amber-800/80 bg-amber-100/60 px-2 py-0.5 rounded-full border border-amber-200/50">
                {node.fileCount} {node.fileCount === 1 ? 'file' : 'files'} • {formatFileSizeClean(node.size)}
              </span>
            </div>

            {!readOnly && onRemoveFolder && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const fileIds = collectFileIdsInNode(node);
                  onRemoveFolder(node.fullPath, fileIds);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all cursor-pointer"
                title={`Delete folder ${node.name}/ and its ${node.fileCount} files`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isExpanded && visibleChildren.length > 0 && (
            <div className="border-l-2 border-amber-200/60 ml-4 pl-1 space-y-1 my-1">
              {visibleChildren.map(child => renderTreeNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    // File Node
    const file = node.file!;
    const catInfo = getFileCategoryInfo(file.name || file.path || '');
    const formattedSize = formatFileSizeClean(file.size);

    return (
      <div
        key={file.id}
        style={{ paddingLeft: `${Math.max(8, depth * 18 + 8)}px` }}
        className="py-1.5 pr-3 bg-white hover:bg-amber-50/40 border border-[#E2DDD3] hover:border-amber-300 rounded-xl flex items-center justify-between gap-2 transition-all shadow-2xs group"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase border shrink-0 ${catInfo.color}`}>
            {catInfo.ext}
          </span>

          <div className="min-w-0">
            <span className="font-mono text-xs text-[#2C2A26] font-medium truncate block" title={file.path || file.name}>
              {node.name}
            </span>
          </div>

          <span className="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded shrink-0">
            {formattedSize}
          </span>

          {file.securityStatus === 'FLAGGED' ? (
            <span className="text-[10px] text-red-700 font-mono font-bold flex items-center gap-0.5 bg-red-50 px-1.5 py-0.2 rounded border border-red-200 shrink-0">
              <AlertTriangle className="w-2.5 h-2.5 text-red-600" /> Flagged
            </span>
          ) : (
            <span className="text-[10px] text-emerald-700 font-mono flex items-center gap-0.5 shrink-0 hidden sm:inline-flex">
              <Check className="w-2.5 h-2.5 text-emerald-600" /> Verified
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onPreviewFile && (
            <button
              type="button"
              onClick={() => onPreviewFile(file)}
              className="px-2 py-1 text-[11px] font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              title="Preview code snippet"
            >
              <Eye className="w-3 h-3" />
              <span className="hidden md:inline">Inspect</span>
            </button>
          )}

          {!readOnly && onRemoveFile && (
            <button
              type="button"
              onClick={() => onRemoveFile(file.id)}
              className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              title="Remove file"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  // Flat List filtered files
  const flatFilteredFiles = useMemo(() => {
    return files.filter(f => {
      if (f.isZipContainer && files.length > 1) return false;
      const info = getFileCategoryInfo(f.name || f.path || '');
      if (categoryFilter !== 'all' && info.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (f.name || '').toLowerCase().includes(q) || (f.path || '').toLowerCase().includes(q);
      }
      return true;
    });
  }, [files, categoryFilter, searchQuery]);

  const totalVaultBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  const actualFileCount = files.filter(f => !f.isZipContainer || files.length === 1).length;

  return (
    <div className="space-y-3">
      {/* Controls Bar: Folder Count, Tree vs Flat Toggle, Expand/Collapse */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#F9F7F2] rounded-xl border border-[#E2DDD3] text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 font-bold text-[#2C2A26]">
            <FolderTree className="w-4 h-4 text-amber-700" />
            <span>Structure Explorer</span>
          </div>

          <div className="flex items-center gap-1 font-mono text-[11px] text-[#5D5A53]">
            <span className="bg-amber-100/70 text-amber-900 px-2 py-0.5 rounded-md font-bold border border-amber-200">
              📁 {totalFolders} {totalFolders === 1 ? 'Folder' : 'Folders'}
            </span>
            <span className="bg-slate-100 text-slate-900 px-2 py-0.5 rounded-md font-bold border border-slate-200">
              📄 {actualFileCount} {actualFileCount === 1 ? 'File' : 'Files'}
            </span>
            <span className="bg-emerald-50 text-emerald-900 px-2 py-0.5 rounded-md font-bold border border-emerald-200">
              🔒 {formatFileSizeClean(totalVaultBytes)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {viewMode === 'tree' && totalFolders > 0 && (
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={expandAll}
                className="px-2 py-1 bg-white hover:bg-amber-50 text-amber-950 border border-[#E2DDD3] rounded-lg font-semibold cursor-pointer transition-colors"
              >
                Expand All
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2 py-1 bg-white hover:bg-stone-50 text-[#5D5A53] border border-[#E2DDD3] rounded-lg font-semibold cursor-pointer transition-colors"
              >
                Collapse All
              </button>
            </div>
          )}

          <div className="flex items-center bg-white p-0.5 rounded-lg border border-[#E2DDD3]">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'tree'
                  ? 'bg-[#2C2A26] text-white shadow-xs'
                  : 'text-[#5D5A53] hover:text-[#2C2A26]'
              }`}
              title="Hierarchical Folder & File Tree View"
            >
              <FolderTree className="w-3 h-3" />
              <span>Tree View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('flat')}
              className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                viewMode === 'flat'
                  ? 'bg-[#2C2A26] text-white shadow-xs'
                  : 'text-[#5D5A53] hover:text-[#2C2A26]'
              }`}
              title="Flat List View"
            >
              <List className="w-3 h-3" />
              <span>Flat List</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      {files.length === 0 ? (
        <div className="p-8 bg-white border border-[#E2DDD3] rounded-2xl text-center space-y-2">
          <Archive className="w-8 h-8 text-amber-700 mx-auto opacity-50" />
          <p className="text-xs text-[#8C8275] font-medium">
            No files uploaded yet. Click "Upload Entire Folder (Fast Bundle)" or drop your project here.
          </p>
        </div>
      ) : viewMode === 'tree' ? (
        <div className="p-3 bg-[#FDFCF9] border-2 border-[#E2DDD3] rounded-2xl max-h-[460px] overflow-y-auto space-y-1.5 shadow-2xs">
          {rootNodes.map(node => renderTreeNode(node, 0))}
        </div>
      ) : (
        /* Flat List View */
        <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
          {flatFilteredFiles.length === 0 ? (
            <div className="p-6 bg-white border border-[#E2DDD3] rounded-2xl text-center text-xs text-gray-500">
              No files found matching criteria.
            </div>
          ) : (
            flatFilteredFiles.map((file) => {
              const catInfo = getFileCategoryInfo(file.name || file.path || '');
              const formattedSize = formatFileSizeClean(file.size);

              return (
                <div
                  key={file.id}
                  className="p-3 bg-white border-2 border-[#E2DDD3] rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-[#2C2A26] transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className={`px-2.5 py-1 rounded-xl text-[10px] font-bold uppercase border shrink-0 font-mono ${catInfo.color}`}>
                      {catInfo.ext}
                    </span>

                    <div className="min-w-0">
                      <h5 className="font-bold text-xs text-[#2C2A26] truncate font-mono" title={file.path || file.name}>
                        {file.path || file.name}
                      </h5>
                      <p className="text-[10px] text-[#8C8275] flex items-center gap-2 mt-0.5 font-sans">
                        <span className="font-mono font-bold text-slate-800 bg-slate-100 px-1.5 py-0.2 rounded">{formattedSize}</span>
                        <span>•</span>
                        <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                          <Lock className="w-2.5 h-2.5 text-emerald-600" /> Vault Protected
                        </span>
                        {file.securityStatus === 'FLAGGED' && (
                          <span className="text-red-700 font-bold font-mono">
                            <AlertTriangle className="w-2.5 h-2.5 text-red-600 inline" /> Flagged
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {onPreviewFile && (
                      <button
                        type="button"
                        onClick={() => onPreviewFile(file)}
                        className="px-2.5 py-1.5 text-xs font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Inspect</span>
                      </button>
                    )}

                    {!readOnly && onRemoveFile && (
                      <button
                        type="button"
                        onClick={() => onRemoveFile(file.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
