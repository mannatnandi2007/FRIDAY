import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Clock,
  FileText,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AuthRequiredView,
  EmptyStateView,
  ErrorStateView,
  LoadingSkeleton,
} from '../components/StateViews';
import { knowledgeApi } from '../services/api/knowledge.api';
import type {
  AuthUserProfile,
  KnowledgeDocument,
  ViewLoadState,
} from '../types/friday';

interface KnowledgeBasePageProps {
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function KnowledgeBasePage({
  authUser,
  onOpenAuth,
  onNotify,
}: KnowledgeBasePageProps) {
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [viewState, setViewState] = useState<ViewLoadState>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocument | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('General');
  const [docSource, setDocSource] = useState('Operator Entry');
  const [docKeywords, setDocKeywords] = useState('');
  const [docContent, setDocContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<KnowledgeDocument | null>(
    null,
  );

  const loadDocuments = useCallback(async () => {
    if (!authUser) return;
    setViewState('loading');
    setErrorMsg('');
    try {
      const data = await knowledgeApi.list({
        q: searchQuery.trim() || undefined,
        category: categoryFilter !== 'All' ? categoryFilter : undefined,
      });
      setDocs(data);
      if (data.length > 0) {
        setSelectedId((prev) =>
          prev && data.some((d) => d.id === prev) ? prev : data[0].id,
        );
        setViewState('ready');
      } else {
        setViewState('empty');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load knowledge documents.',
      );
      setViewState('error');
    }
  }, [authUser, searchQuery, categoryFilter]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All', 'General', 'Scheduling', 'Policies', 'SOP']);
    for (const d of docs) {
      if (d.category) set.add(d.category);
    }
    return Array.from(set);
  }, [docs]);

  const selectedDoc = docs.find((d) => d.id === selectedId) || docs[0] || null;

  if (!authUser) {
    return (
      <AuthRequiredView
        title="Sign in to manage Knowledge Base"
        description="Search, add, edit, and organize documents used by FRIDAY's retrieval system."
        onSignIn={onOpenAuth}
      />
    );
  }

  const openCreateModal = () => {
    setEditingDoc(null);
    setDocTitle('');
    setDocCategory('General');
    setDocSource('Operator Entry');
    setDocKeywords('');
    setDocContent('');
    setEditorOpen(true);
  };

  const openEditModal = (doc: KnowledgeDocument) => {
    setEditingDoc(doc);
    setDocTitle(doc.title);
    setDocCategory(doc.category);
    setDocSource(doc.source || 'Operator Entry');
    setDocKeywords(doc.keywords.join(', '));
    setDocContent(doc.content);
    setEditorOpen(true);
  };

  const handleSaveDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    setSubmitting(true);
    const keywords = docKeywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    try {
      if (editingDoc) {
        const updated = await knowledgeApi.update(editingDoc.id, {
          title: docTitle.trim(),
          category: docCategory.trim() || 'General',
          source: docSource.trim() || 'Operator Entry',
          keywords,
          content: docContent.trim(),
        });
        setSelectedId(updated.id);
        onNotify('success', `Updated "${updated.title}".`);
      } else {
        const created = await knowledgeApi.create({
          title: docTitle.trim(),
          category: docCategory.trim() || 'General',
          source: docSource.trim() || 'Operator Entry',
          keywords,
          content: docContent.trim(),
        });
        setSelectedId(created.id);
        onNotify('success', `Added "${created.title}" to Knowledge Base.`);
      }
      setEditorOpen(false);
      await loadDocuments();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Failed to save document.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await knowledgeApi.remove(deleteTarget.id);
      onNotify('info', `Deleted "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadDocuments();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Failed to delete document.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Knowledge Base
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Documents indexed for FRIDAY retrieval-augmented responses.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Document
        </button>
      </div>

      {/* Search & Category Filter */}
      <div className="liquid-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search knowledge documents..."
            aria-label="Search knowledge base"
            className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {viewState === 'loading' && <LoadingSkeleton rows={4} />}
      {viewState === 'error' && (
        <ErrorStateView message={errorMsg} onRetry={loadDocuments} />
      )}
      {viewState === 'empty' && (
        <EmptyStateView
          title="No knowledge documents found"
          description={
            searchQuery || categoryFilter !== 'All'
              ? 'No documents match your current search or category filter.'
              : 'Add your first policy, FAQ, or operational guide so FRIDAY can reference it.'
          }
          actionLabel={
            searchQuery || categoryFilter !== 'All'
              ? 'Reset Filters'
              : 'Add Document'
          }
          onAction={() => {
            if (searchQuery || categoryFilter !== 'All') {
              setSearchQuery('');
              setCategoryFilter('All');
            } else {
              openCreateModal();
            }
          }}
        />
      )}

      {viewState === 'ready' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {docs.map((doc) => {
              const isSelected = selectedDoc?.id === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedId(doc.id)}
                  className={`w-full text-left liquid-glass rounded-2xl p-4 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-cyan-500/50 bg-cyan-500/[0.06]'
                      : 'hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      <span className="font-medium text-sm text-slate-900 dark:text-white truncate">
                        {doc.title}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-200/70 dark:bg-white/[0.06] shrink-0">
                      {doc.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 line-clamp-2">
                    {doc.content}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedDoc && (
            <div className="lg:col-span-7 liquid-glass rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
                <div>
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {selectedDoc.title}
                    </h3>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>Source: {selectedDoc.source}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Updated{' '}
                      {new Date(selectedDoc.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                {selectedDoc.content}
              </div>

              {selectedDoc.keywords.length > 0 && (
                <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400 mr-1" />
                  {selectedDoc.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-0.5 rounded-full text-[11px] bg-slate-200/70 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Document Modal */}
      <AnimatePresence>
        {editorOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kb-editor-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#12161f] border border-slate-200 dark:border-white/10 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3
                  id="kb-editor-title"
                  className="font-display text-base font-semibold"
                >
                  {editingDoc ? 'Edit Document' : 'Add Knowledge Document'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveDoc} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Appointment Rescheduling Policy"
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      required
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value)}
                      placeholder="Policies"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Source
                    </label>
                    <input
                      type="text"
                      value={docSource}
                      onChange={(e) => setDocSource(e.target.value)}
                      placeholder="Internal SOP"
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Keywords (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={docKeywords}
                    onChange={(e) => setDocKeywords(e.target.value)}
                    placeholder="reschedule, pin, calendar"
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Content
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={docContent}
                    onChange={(e) => setDocContent(e.target.value)}
                    placeholder="Document text used for retrieval..."
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50"
                  >
                    {submitting
                      ? 'Saving...'
                      : editingDoc
                        ? 'Save Changes'
                        : 'Create Document'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Knowledge Document"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.title}"?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        busy={submitting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
