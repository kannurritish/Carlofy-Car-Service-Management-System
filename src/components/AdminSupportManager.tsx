import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Inbox,
  Lock,
  Paperclip,
  PhoneCall,
  Plus,
  Search,
  Send,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import {
  AdminTicketPageResponse,
  AdminUserListResponse,
  AdminUserRow,
  SupportAnalytics,
  SupportCallbackRequest,
  SupportCategory,
  SupportFaq,
  SupportSettings,
  SupportTicketDetail,
  SupportTicketSummary,
} from '../types';

interface AdminSupportManagerProps {
  onOpenCountChange?: (count: number) => void;
  onJumpToServiceRequest?: (srId: number) => void;
}

type AdminSupportTab = 'inbox' | 'faqs' | 'settings' | 'callbacks' | 'analytics';

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  IN_PROGRESS: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  WAITING_FOR_CUSTOMER: 'bg-purple-500/15 border-purple-500/40 text-purple-300',
  RESOLVED: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  CLOSED: 'bg-slate-500/15 border-slate-500/40 text-slate-400',
};

export const AdminSupportManager: React.FC<AdminSupportManagerProps> = ({
  onOpenCountChange,
  onJumpToServiceRequest,
}) => {
  const [subTab, setSubTab] = useState<AdminSupportTab>('inbox');
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Inbox & Filters
  const [ticketPage, setTicketPage] = useState<AdminTicketPageResponse | null>(null);
  const [inboxLoading, setInboxLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pageNum, setPageNum] = useState(0);

  // Ticket Detail
  const [activeDetail, setActiveDetail] = useState<SupportTicketDetail | null>(null);
  const [admins, setAdmins] = useState<AdminUserRow[]>([]);
  const [replyText, setReplyText] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [replyBusy, setReplyBusy] = useState(false);

  // Categories & FAQs
  const [categories, setCategories] = useState<SupportCategory[]>([]);
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [catName, setCatName] = useState('');
  const [catOrder, setCatOrder] = useState('0');
  const [editingCat, setEditingCat] = useState<SupportCategory | null>(null);
  const [editingFaq, setEditingFaq] = useState<SupportFaq | null>(null);
  const [faqForm, setFaqForm] = useState({
    categoryId: '',
    question: '',
    answer: '',
    displayOrder: '0',
    active: true,
  });

  // Settings
  const [settings, setSettings] = useState<SupportSettings>({
    phone: '',
    email: '',
    address: '',
    workingHours: '',
    callbacksEnabled: true,
  });
  const [settingsBusy, setSettingsBusy] = useState(false);

  // Callbacks & Analytics
  const [callbacks, setCallbacks] = useState<SupportCallbackRequest[]>([]);
  const [analytics, setAnalytics] = useState<SupportAnalytics | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchCategoriesAndAdmins = async () => {
    try {
      const [catRes, adminRes] = await Promise.all([
        api.get<SupportCategory[]>('/admin/support/categories'),
        api.get<AdminUserListResponse>('/admin/users', { params: { role: 'ADMIN', size: 50 } }),
      ]);
      setCategories(catRes.data || []);
      setAdmins(adminRes.data?.users || []);
      if (catRes.data?.length && !faqForm.categoryId) {
        setFaqForm((p) => ({ ...p, categoryId: String(catRes.data[0].id) }));
      }
    } catch {
      // ignore
    }
  };

  const fetchTickets = async (targetPage = pageNum) => {
    setInboxLoading(true);
    try {
      const res = await api.get<AdminTicketPageResponse>('/admin/tickets', {
        params: {
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          categoryId: categoryFilter || undefined,
          priority: priorityFilter !== 'ALL' ? priorityFilter : undefined,
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          search: searchQuery.trim() || undefined,
          page: targetPage,
          size: 10,
        },
      });
      setTicketPage(res.data);
      onOpenCountChange?.(res.data.openCount);
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to load tickets.', type: 'error' });
    } finally {
      setInboxLoading(false);
    }
  };

  const fetchFaqs = async () => {
    try {
      const [catRes, faqRes] = await Promise.all([
        api.get<SupportCategory[]>('/admin/support/categories'),
        api.get<SupportFaq[]>('/admin/support/faqs'),
      ]);
      setCategories(catRes.data || []);
      setFaqs(faqRes.data || []);
    } catch {
      setToast({ text: 'Failed to load FAQs.', type: 'error' });
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await api.get<SupportSettings>('/admin/support/settings');
      setSettings(res.data);
    } catch {
      setToast({ text: 'Failed to load support settings.', type: 'error' });
    }
  };

  const fetchCallbacks = async () => {
    try {
      const res = await api.get<SupportCallbackRequest[]>('/admin/support/callbacks');
      setCallbacks(res.data || []);
    } catch {
      setToast({ text: 'Failed to load callbacks.', type: 'error' });
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await api.get<SupportAnalytics>('/admin/support/analytics');
      setAnalytics(res.data);
    } catch {
      setToast({ text: 'Failed to load analytics.', type: 'error' });
    }
  };

  useEffect(() => {
    fetchCategoriesAndAdmins();
  }, []);

  useEffect(() => {
    if (subTab === 'inbox') fetchTickets(pageNum);
    else if (subTab === 'faqs') fetchFaqs();
    else if (subTab === 'settings') fetchSettings();
    else if (subTab === 'callbacks') fetchCallbacks();
    else if (subTab === 'analytics') fetchAnalytics();
  }, [subTab, pageNum, statusFilter, categoryFilter, priorityFilter, fromDate, toDate]);

  const openTicket = async (id: number) => {
    try {
      const res = await api.get<SupportTicketDetail>(`/admin/tickets/${id}`);
      setActiveDetail(res.data);
      setReplyText('');
      setIsInternal(false);
      setReplyFiles([]);
      setTicketPage((prev) =>
        prev
          ? {
              ...prev,
              tickets: prev.tickets.map((t) =>
                t.id === id ? { ...t, unreadForAdmin: false } : t
              ),
            }
          : prev
      );
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to load ticket.', type: 'error' });
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDetail) return;
    if (!replyText.trim() && replyFiles.length === 0) {
      setToast({ text: 'Enter a reply or attach a file.', type: 'error' });
      return;
    }
    setReplyBusy(true);
    try {
      const form = new FormData();
      if (replyText.trim()) form.append('message', replyText.trim());
      form.append('isInternal', String(isInternal));
      replyFiles.forEach((f) => form.append('files', f));
      const res = await api.post<SupportTicketDetail>(
        `/admin/tickets/${activeDetail.ticket.id}/messages`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setActiveDetail(res.data);
      setReplyText('');
      setReplyFiles([]);
      setIsInternal(false);
      fetchTickets(pageNum);
      setToast({ text: isInternal ? 'Internal note added.' : 'Reply sent to customer.', type: 'success' });
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to send reply.', type: 'error' });
    } finally {
      setReplyBusy(false);
    }
  };

  const updateTicketField = async (
    ticketId: number,
    endpoint: 'status' | 'priority' | 'assign',
    payload: Record<string, any>
  ) => {
    try {
      const res = await api.patch<SupportTicketSummary>(`/admin/tickets/${ticketId}/${endpoint}`, payload);
      setActiveDetail((prev) => (prev ? { ...prev, ticket: res.data } : prev));
      fetchTickets(pageNum);
      setToast({ text: 'Ticket updated.', type: 'success' });
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Update failed.', type: 'error' });
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      if (editingCat) {
        await api.put(`/admin/support/categories/${editingCat.id}`, {
          name: catName.trim(),
          displayOrder: Number(catOrder) || 0,
        });
        setEditingCat(null);
      } else {
        await api.post('/admin/support/categories', {
          name: catName.trim(),
          displayOrder: Number(catOrder) || 0,
          active: true,
        });
      }
      setCatName('');
      setCatOrder('0');
      fetchFaqs();
      setToast({ text: 'Category saved.', type: 'success' });
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to save category.', type: 'error' });
    }
  };

  const toggleCategoryActive = async (cat: SupportCategory) => {
    try {
      await api.put(`/admin/support/categories/${cat.id}`, { active: !cat.active });
      fetchFaqs();
    } catch {
      setToast({ text: 'Failed to update category.', type: 'error' });
    }
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqForm.categoryId || !faqForm.question.trim() || !faqForm.answer.trim()) {
      setToast({ text: 'Category, question, and answer are required.', type: 'error' });
      return;
    }
    try {
      const payload = {
        categoryId: Number(faqForm.categoryId),
        question: faqForm.question.trim(),
        answer: faqForm.answer.trim(),
        displayOrder: Number(faqForm.displayOrder) || 0,
        active: faqForm.active,
      };
      if (editingFaq) {
        await api.put(`/admin/support/faqs/${editingFaq.id}`, payload);
        setEditingFaq(null);
      } else {
        await api.post('/admin/support/faqs', payload);
      }
      setFaqForm({
        categoryId: categories[0] ? String(categories[0].id) : '',
        question: '',
        answer: '',
        displayOrder: '0',
        active: true,
      });
      fetchFaqs();
      setToast({ text: 'FAQ saved.', type: 'success' });
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to save FAQ.', type: 'error' });
    }
  };

  const toggleFaqActive = async (faq: SupportFaq) => {
    try {
      await api.put(`/admin/support/faqs/${faq.id}`, { active: !faq.active });
      fetchFaqs();
    } catch {
      setToast({ text: 'Failed to update FAQ.', type: 'error' });
    }
  };

  const handleDeleteFaq = async (id: number) => {
    if (!confirm('Delete this FAQ?')) return;
    try {
      await api.delete(`/admin/support/faqs/${id}`);
      fetchFaqs();
      setToast({ text: 'FAQ deleted.', type: 'success' });
    } catch {
      setToast({ text: 'Failed to delete FAQ.', type: 'error' });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsBusy(true);
    try {
      const res = await api.put<SupportSettings>('/admin/support/settings', settings);
      setSettings(res.data);
      setToast({ text: 'Support settings updated.', type: 'success' });
    } catch (err: any) {
      setToast({ text: err.response?.data?.message || 'Failed to save settings.', type: 'error' });
    } finally {
      setSettingsBusy(false);
    }
  };

  const handleMarkCallbackDone = async (id: number) => {
    try {
      await api.patch(`/admin/support/callbacks/${id}/done`);
      fetchCallbacks();
      setToast({ text: 'Callback marked as done.', type: 'success' });
    } catch {
      setToast({ text: 'Failed to update callback.', type: 'error' });
    }
  };

  return (
    <div className="space-y-8">
      {toast && (
        <div
          className={cn(
            'fixed top-6 right-6 z-[200] max-w-sm px-5 py-3.5 rounded-2xl border shadow-2xl backdrop-blur-xl text-sm font-bold flex items-center gap-3',
            toast.type === 'error'
              ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
              : 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
          )}
        >
          {toast.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="ml-auto text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header + Sub-tabs */}
      <div className="glass-card p-6 md:p-8 border-accent/20 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="px-3 py-1 rounded-full bg-accent/15 border border-accent/30 text-accent text-[10px] font-black uppercase tracking-widest">
            Customer Care Desk
          </span>
          <h2 className="text-2xl font-black text-white italic uppercase tracking-tight mt-2">
            Support Management
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'inbox', label: 'Ticket Inbox', icon: Inbox },
              { id: 'faqs', label: 'FAQs & Categories', icon: HelpCircle },
              { id: 'callbacks', label: 'Callbacks', icon: PhoneCall },
              { id: 'settings', label: 'Settings', icon: Settings },
              { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id);
                if (t.id !== 'inbox') setActiveDetail(null);
              }}
              className={cn(
                'px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1.5 border transition-all',
                subTab === t.id
                  ? 'bg-accent text-black border-accent'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:border-accent/40'
              )}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* INBOX + DETAIL */}
      {subTab === 'inbox' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Left: Filters + List */}
          <div className={cn('space-y-4', activeDetail ? 'xl:col-span-5' : 'xl:col-span-12')}>
            <div className="glass-card p-5 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setPageNum(0);
                        fetchTickets(0);
                      }
                    }}
                    placeholder="Search ticket #, subject, customer..."
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl pl-10 pr-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPageNum(0);
                    fetchTickets(0);
                  }}
                  className="btn-primary px-4 py-2 text-[10px] font-black uppercase"
                >
                  Search
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPageNum(0);
                  }}
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="WAITING_FOR_CUSTOMER">WAITING FOR CUSTOMER</option>
                  <option value="RESOLVED">RESOLVED</option>
                  <option value="CLOSED">CLOSED</option>
                </select>

                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPageNum(0);
                  }}
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={priorityFilter}
                  onChange={(e) => {
                    setPriorityFilter(e.target.value);
                    setPageNum(0);
                  }}
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="ALL">All Priorities</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="URGENT">URGENT</option>
                </select>

                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPageNum(0);
                  }}
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  title="From Date"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPageNum(0);
                  }}
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  title="To Date"
                />
              </div>
            </div>

            <div className="glass-card p-4 space-y-2.5">
              {inboxLoading ? (
                <div className="p-10 text-center text-xs font-black uppercase text-slate-400 animate-pulse">
                  Loading Tickets...
                </div>
              ) : !ticketPage || ticketPage.tickets.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  No tickets match your current filters.
                </div>
              ) : (
                ticketPage.tickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTicket(t.id)}
                    className={cn(
                      'w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3',
                      activeDetail?.ticket.id === t.id
                        ? 'bg-accent/10 border-accent'
                        : 'bg-white/[0.02] border-white/10 hover:border-accent/40'
                    )}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {t.unreadForAdmin && (
                          <span className="w-2 h-2 rounded-full bg-accent animate-pulse" title="Unread" />
                        )}
                        <span className="text-xs font-black text-accent font-mono">{t.ticketNo}</span>
                        <span className="text-[10px] text-slate-400 font-bold">{t.categoryName}</span>
                        {t.priority === 'URGENT' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[9px] font-black uppercase">
                            URGENT
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-white truncate">{t.subject}</p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {t.customerName} ({t.customerEmail})
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      <span
                        className={cn(
                          'inline-block px-2.5 py-0.5 rounded-full border text-[9px] font-black uppercase',
                          STATUS_BADGE[t.status] || STATUS_BADGE.OPEN
                        )}
                      >
                        {t.status.replace(/_/g, ' ')}
                      </span>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {new Date(t.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </button>
                ))
              )}

              {ticketPage && ticketPage.totalPages > 1 && (
                <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs text-slate-400">
                  <span>
                    Page {ticketPage.page + 1} of {ticketPage.totalPages} ({ticketPage.totalElements} total)
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={pageNum === 0}
                      onClick={() => setPageNum((p) => Math.max(0, p - 1))}
                      className="p-1.5 rounded-lg bg-white/5 border border-white/10 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={pageNum + 1 >= ticketPage.totalPages}
                      onClick={() => setPageNum((p) => p + 1)}
                      className="p-1.5 rounded-lg bg-white/5 border border-white/10 disabled:opacity-40"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Ticket Detail */}
          {activeDetail && (
            <div className="xl:col-span-7 glass-card p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-accent font-mono">{activeDetail.ticket.ticketNo}</span>
                    <span className="text-xs text-slate-400">{activeDetail.ticket.categoryName}</span>
                  </div>
                  <h3 className="text-lg font-black text-white italic mt-1">{activeDetail.ticket.subject}</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Customer: <strong className="text-slate-200">{activeDetail.ticket.customerName}</strong> •{' '}
                    {activeDetail.ticket.customerEmail} • {activeDetail.ticket.contactPhone || activeDetail.ticket.customerPhone || 'No phone'}
                  </p>
                  {activeDetail.ticket.serviceRequestId && (
                    <p className="text-xs text-accent mt-1">
                      Linked Service Request:{' '}
                      {onJumpToServiceRequest ? (
                        <button
                          type="button"
                          onClick={() => onJumpToServiceRequest(activeDetail.ticket.serviceRequestId!)}
                          className="underline font-bold"
                        >
                          {activeDetail.ticket.serviceRequestLabel}
                        </button>
                      ) : (
                        <strong>{activeDetail.ticket.serviceRequestLabel}</strong>
                      )}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDetail(null)}
                  className="text-slate-400 hover:text-white text-xs font-black uppercase"
                >
                  Close
                </button>
              </div>

              {/* Admin Controls: Status, Priority, Assign */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Status</label>
                  <select
                    value={activeDetail.ticket.status}
                    onChange={(e) => updateTicketField(activeDetail.ticket.id, 'status', { status: e.target.value })}
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="OPEN">OPEN</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="WAITING_FOR_CUSTOMER">WAITING_FOR_CUSTOMER</option>
                    <option value="RESOLVED">RESOLVED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Priority</label>
                  <select
                    value={activeDetail.ticket.priority}
                    onChange={(e) => updateTicketField(activeDetail.ticket.id, 'priority', { priority: e.target.value })}
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="NORMAL">NORMAL</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase block mb-1">Assigned Admin</label>
                  <select
                    value={activeDetail.ticket.assignedAdminId ?? ''}
                    onChange={(e) =>
                      updateTicketField(activeDetail.ticket.id, 'assign', {
                        adminId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                  >
                    <option value="">Unassigned</option>
                    {admins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Conversation */}
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {activeDetail.messages.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'p-4 rounded-2xl border space-y-2',
                      m.isInternal
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : m.senderRole === 'ADMIN'
                        ? 'bg-sky-500/10 border-sky-500/30'
                        : 'bg-white/[0.03] border-white/10'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-black uppercase">
                      <span className={m.isInternal ? 'text-amber-300' : m.senderRole === 'ADMIN' ? 'text-sky-300' : 'text-accent'}>
                        {m.senderName} ({m.senderRole})
                        {m.isInternal && (
                          <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" /> Internal Note
                          </span>
                        )}
                      </span>
                      <span className="text-slate-500 font-mono">{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-sm text-slate-200 whitespace-pre-wrap">{m.message}</p>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {m.attachments.map((att) =>
                          att.contentType?.startsWith('image/') ? (
                            <a key={att.id} href={att.fileUrl} target="_blank" rel="noreferrer">
                              <img
                                src={att.fileUrl}
                                alt={att.fileName}
                                className="w-16 h-16 object-cover rounded-xl border border-white/15"
                              />
                            </a>
                          ) : (
                            <a
                              key={att.id}
                              href={att.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1 rounded-xl bg-white/5 border border-white/15 text-xs text-accent inline-flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" /> {att.fileName}
                            </a>
                          )
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Reply / Internal Note Form */}
              <form onSubmit={handleSendReply} className="space-y-3 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                      className="rounded"
                    />
                    <Lock className="w-3.5 h-3.5" />
                    Internal Note (never visible to customer)
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={isInternal ? 'Write internal team note...' : 'Write reply to customer...'}
                  className={cn(
                    'w-full bg-[#0f131b] border rounded-xl px-4 py-3 text-sm text-white',
                    isInternal ? 'border-amber-500/40' : 'border-white/15'
                  )}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-slate-300 cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5 text-accent" />
                    <span>Attach ({replyFiles.length}/3)</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => setReplyFiles((Array.from(e.target.files || []) as File[]).slice(0, 3))}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={replyBusy}
                    className={cn(
                      'px-5 py-2.5 rounded-xl text-xs font-black uppercase inline-flex items-center gap-2',
                      isInternal ? 'bg-amber-500 text-black' : 'btn-primary'
                    )}
                  >
                    <Send className="w-3.5 h-3.5" />
                    {replyBusy ? 'Sending...' : isInternal ? 'Add Internal Note' : 'Send Reply'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* FAQ & CATEGORY MANAGER */}
      {subTab === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Categories */}
          <div className="lg:col-span-4 glass-card p-6 space-y-5">
            <h3 className="text-lg font-black text-white italic uppercase">Categories</h3>
            <form onSubmit={handleSaveCategory} className="space-y-3">
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(e.target.value)}
                  placeholder="Order"
                  className="w-24 bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
                <button type="submit" className="btn-primary flex-1 py-2 text-[10px] font-black uppercase">
                  {editingCat ? 'Update' : 'Add Category'}
                </button>
              </div>
            </form>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className={cn('font-bold', c.active ? 'text-white' : 'text-slate-500 line-through')}>
                      {c.name}
                    </p>
                    <span className="text-[10px] text-slate-500">Order: {c.displayOrder}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCat(c);
                        setCatName(c.name);
                        setCatOrder(String(c.displayOrder));
                      }}
                      className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-accent"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCategoryActive(c)}
                      className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-accent"
                      title={c.active ? 'Hide' : 'Show'}
                    >
                      {c.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FAQs */}
          <div className="lg:col-span-8 glass-card p-6 space-y-5">
            <h3 className="text-lg font-black text-white italic uppercase">
              {editingFaq ? 'Edit FAQ' : 'Add FAQ'}
            </h3>
            <form onSubmit={handleSaveFaq} className="space-y-3 bg-white/[0.02] p-4 rounded-2xl border border-white/10">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={faqForm.categoryId}
                  onChange={(e) => setFaqForm((p) => ({ ...p, categoryId: e.target.value }))}
                  className="md:col-span-2 bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={faqForm.displayOrder}
                  onChange={(e) => setFaqForm((p) => ({ ...p, displayOrder: e.target.value }))}
                  placeholder="Display Order"
                  className="bg-[#0f131b] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                />
              </div>
              <input
                type="text"
                value={faqForm.question}
                onChange={(e) => setFaqForm((p) => ({ ...p, question: e.target.value }))}
                placeholder="Question"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white"
              />
              <textarea
                rows={3}
                value={faqForm.answer}
                onChange={(e) => setFaqForm((p) => ({ ...p, answer: e.target.value }))}
                placeholder="Answer"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white"
              />
              <div className="flex justify-end gap-2">
                {editingFaq && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingFaq(null);
                      setFaqForm({
                        categoryId: categories[0] ? String(categories[0].id) : '',
                        question: '',
                        answer: '',
                        displayOrder: '0',
                        active: true,
                      });
                    }}
                    className="px-4 py-2 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn-primary px-5 py-2 text-[10px] font-black uppercase inline-flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5" /> {editingFaq ? 'Save FAQ' : 'Create FAQ'}
                </button>
              </div>
            </form>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {faqs.map((f) => (
                <div
                  key={f.id}
                  className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase">
                      <span className="text-accent">{f.categoryName}</span>
                      <span className="text-slate-500">Order {f.displayOrder}</span>
                      <span className="text-emerald-300">+{f.helpfulYes}</span>
                      <span className="text-rose-300">-{f.helpfulNo}</span>
                    </div>
                    <p className={cn('text-sm font-bold', f.active ? 'text-white' : 'text-slate-500 line-through')}>
                      {f.question}
                    </p>
                    <p className="text-xs text-slate-400">{f.answer}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFaq(f);
                        setFaqForm({
                          categoryId: String(f.categoryId),
                          question: f.question,
                          answer: f.answer,
                          displayOrder: String(f.displayOrder),
                          active: f.active,
                        });
                      }}
                      className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-accent"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFaqActive(f)}
                      className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-accent"
                      title={f.active ? 'Hide' : 'Show'}
                    >
                      {f.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFaq(f.id)}
                      className="p-1.5 rounded-lg bg-white/5 text-slate-300 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUPPORT SETTINGS */}
      {subTab === 'settings' && (
        <form onSubmit={handleSaveSettings} className="glass-card p-6 md:p-8 max-w-2xl space-y-5">
          <h3 className="text-xl font-black text-white italic uppercase">Support Contact Settings</h3>
          <div className="space-y-4">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1.5">Phone</label>
              <input
                type="text"
                required
                value={settings.phone}
                onChange={(e) => setSettings((p) => ({ ...p, phone: e.target.value }))}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1.5">Email</label>
              <input
                type="email"
                required
                value={settings.email}
                onChange={(e) => setSettings((p) => ({ ...p, email: e.target.value }))}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1.5">Address</label>
              <input
                type="text"
                required
                value={settings.address}
                onChange={(e) => setSettings((p) => ({ ...p, address: e.target.value }))}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase block mb-1.5">Working Hours</label>
              <input
                type="text"
                required
                value={settings.workingHours}
                onChange={(e) => setSettings((p) => ({ ...p, workingHours: e.target.value }))}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>
            <label className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.callbacksEnabled}
                onChange={(e) => setSettings((p) => ({ ...p, callbacksEnabled: e.target.checked }))}
              />
              Enable Customer Callback Requests
            </label>
          </div>
          <button type="submit" disabled={settingsBusy} className="btn-primary px-6 py-2.5 text-xs font-black uppercase">
            {settingsBusy ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      )}

      {/* CALLBACK REQUESTS */}
      {subTab === 'callbacks' && (
        <div className="glass-card p-6 md:p-8 space-y-4">
          <h3 className="text-xl font-black text-white italic uppercase">Callback Requests</h3>
          {callbacks.length === 0 ? (
            <p className="text-xs text-slate-400">No callback requests yet.</p>
          ) : (
            <div className="space-y-3">
              {callbacks.map((cb) => (
                <div
                  key={cb.id}
                  className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-sm font-bold text-white">
                      {cb.customerName} • <span className="text-accent">{cb.phone}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      Preferred: <strong className="text-slate-200">{cb.preferredTime}</strong>
                      {cb.notes ? ` • ${cb.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'px-3 py-1 rounded-full text-[10px] font-black uppercase',
                        cb.status === 'DONE'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      )}
                    >
                      {cb.status}
                    </span>
                    {cb.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleMarkCallbackDone(cb.id)}
                        className="btn-primary px-4 py-1.5 text-[10px] font-black uppercase"
                      >
                        Mark as Done
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ANALYTICS */}
      {subTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card p-6">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Tickets</p>
              <p className="text-3xl font-black text-white italic mt-2">{analytics.totalTickets}</p>
            </div>
            <div className="glass-card p-6">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Open Queue</p>
              <p className="text-3xl font-black text-accent italic mt-2">{analytics.openTickets}</p>
            </div>
            <div className="glass-card p-6">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Avg Resolution Time</p>
              <p className="text-3xl font-black text-sky-300 italic mt-2">
                {analytics.averageResolutionHours != null ? `${analytics.averageResolutionHours}h` : '—'}
              </p>
            </div>
            <div className="glass-card p-6">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Avg Rating ({analytics.ratedCount})
              </p>
              <p className="text-3xl font-black text-emerald-300 italic mt-2 inline-flex items-center gap-2">
                {analytics.averageRating != null ? analytics.averageRating : '—'}
                <Star className="w-5 h-5 text-accent fill-accent" />
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="glass-card p-6 space-y-3">
              <h4 className="text-sm font-black text-white italic uppercase">Tickets by Status</h4>
              {Object.entries(analytics.byStatus).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-xs py-1.5 border-b border-white/5">
                  <span className="text-slate-300 font-bold">{k.replace(/_/g, ' ')}</span>
                  <span className="text-accent font-black">{v}</span>
                </div>
              ))}
            </div>
            <div className="glass-card p-6 space-y-3">
              <h4 className="text-sm font-black text-white italic uppercase">Tickets by Category</h4>
              {Object.entries(analytics.byCategory).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between text-xs py-1.5 border-b border-white/5">
                  <span className="text-slate-300 font-bold">{k}</span>
                  <span className="text-accent font-black">{v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
