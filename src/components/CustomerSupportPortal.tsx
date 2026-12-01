import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  FileText,
  HelpCircle,
  LifeBuoy,
  Mail,
  MapPin,
  MessageSquare,
  Paperclip,
  Phone,
  PhoneCall,
  PlusCircle,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Star,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { cn } from '../lib/utils';
import {
  ServiceRequest,
  SupportCallbackRequest,
  SupportCategory,
  SupportFaq,
  SupportSettings,
  SupportTicketDetail,
  SupportTicketPriority,
  SupportTicketSummary,
  User,
} from '../types';

interface CustomerSupportPortalProps {
  user: User;
  serviceRequests?: ServiceRequest[];
  onGoToSos: () => void;
}

type SupportSubView = 'home' | 'raise' | 'tickets' | 'detail' | 'contact';

const STATUS_BADGE: Record<string, string> = {
  OPEN: 'bg-sky-500/15 border-sky-500/40 text-sky-300',
  IN_PROGRESS: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
  WAITING_FOR_CUSTOMER: 'bg-purple-500/15 border-purple-500/40 text-purple-300',
  RESOLVED: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
  CLOSED: 'bg-slate-500/15 border-slate-500/40 text-slate-400',
};

const MAX_FILES = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export const CustomerSupportPortal: React.FC<CustomerSupportPortalProps> = ({
  user,
  serviceRequests = [],
  onGoToSos,
}) => {
  const [view, setView] = useState<SupportSubView>('home');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Help Center data
  const [categories, setCategories] = useState<SupportCategory[]>([]);
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [faqQuery, setFaqQuery] = useState('');
  const [expandedFaqId, setExpandedFaqId] = useState<number | null>(null);
  const [votedFaqs, setVotedFaqs] = useState<Record<number, 'yes' | 'no'>>({});

  // Contact & Callbacks
  const [contact, setContact] = useState<SupportSettings | null>(null);
  const [callbacks, setCallbacks] = useState<SupportCallbackRequest[]>([]);
  const [cbPhone, setCbPhone] = useState(user.phone || '');
  const [cbTime, setCbTime] = useState('Today, 2:00 PM - 4:00 PM');
  const [cbNotes, setCbNotes] = useState('');
  const [cbBusy, setCbBusy] = useState(false);

  // Tickets
  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [activeTicket, setActiveTicket] = useState<SupportTicketDetail | null>(null);

  // Raise Ticket form
  const [tCategoryId, setTCategoryId] = useState<string>('');
  const [tServiceRequestId, setTServiceRequestId] = useState<string>('');
  const [tSubject, setTSubject] = useState('');
  const [tDescription, setTDescription] = useState('');
  const [tPriority, setTPriority] = useState<SupportTicketPriority>('NORMAL');
  const [tContactPhone, setTContactPhone] = useState(user.phone || '');
  const [tFiles, setTFiles] = useState<File[]>([]);
  const [tValidationError, setTValidationError] = useState('');
  const [tBusy, setTBusy] = useState(false);

  // Reply / Reopen / Rate
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [replyBusy, setReplyBusy] = useState(false);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingBusy, setRatingBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadInitial = async () => {
    setLoading(true);
    try {
      const [catRes, faqRes, contactRes, ticketRes, cbRes] = await Promise.all([
        api.get<SupportCategory[]>('/support/categories'),
        api.get<SupportFaq[]>('/support/faqs'),
        api.get<SupportSettings>('/support/contact'),
        api.get<SupportTicketSummary[]>('/customer/tickets'),
        api.get<SupportCallbackRequest[]>('/customer/callback-requests').catch(() => ({ data: [] })),
      ]);
      setCategories(catRes.data || []);
      setFaqs(faqRes.data || []);
      setContact(contactRes.data);
      setTickets(ticketRes.data || []);
      setCallbacks(cbRes.data || []);
      if (catRes.data?.length && !tCategoryId) {
        setTCategoryId(String(catRes.data[0].id));
      }
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Failed to load Help & Support data.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitial();
  }, []);

  // Search FAQs when query or category changes
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<SupportFaq[]>('/support/faqs', {
          params: {
            category: selectedCategory !== 'ALL' ? selectedCategory : undefined,
            q: faqQuery.trim() || undefined,
          },
        });
        setFaqs(res.data || []);
      } catch {
        // Keep current list on transient error
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [selectedCategory, faqQuery]);

  const unreadCount = useMemo(
    () => tickets.filter((t) => t.unreadForCustomer).length,
    [tickets]
  );

  const validateSelectedFiles = (files: File[]): string | null => {
    if (files.length > MAX_FILES) {
      return `You can attach up to ${MAX_FILES} files.`;
    }
    for (const f of files) {
      if (f.size > MAX_FILE_BYTES) {
        return `"${f.name}" exceeds the 5 MB limit.`;
      }
      if (!ALLOWED_MIME.has(f.type.toLowerCase())) {
        return `"${f.name}" is not a supported image or PDF file.`;
      }
    }
    return null;
  };

  const handleFaqVote = async (faqId: number, helpful: boolean) => {
    if (votedFaqs[faqId]) return;
    try {
      const res = await api.post<SupportFaq>(`/support/faqs/${faqId}/feedback`, { helpful });
      setFaqs((prev) => prev.map((f) => (f.id === faqId ? res.data : f)));
      setVotedFaqs((prev) => ({ ...prev, [faqId]: helpful ? 'yes' : 'no' }));
      setToast({ text: 'Thanks for your feedback!', type: 'success' });
    } catch {
      setToast({ text: 'Could not save feedback.', type: 'error' });
    }
  };

  const handleRaiseTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTValidationError('');
    if (!tCategoryId) {
      setTValidationError('Please select a category.');
      return;
    }
    if (!tSubject.trim() || tSubject.trim().length < 4) {
      setTValidationError('Please enter a brief subject (at least 4 characters).');
      return;
    }
    if (!tDescription.trim() || tDescription.trim().length < 10) {
      setTValidationError('Please describe your issue (at least 10 characters).');
      return;
    }
    const fileErr = validateSelectedFiles(tFiles);
    if (fileErr) {
      setTValidationError(fileErr);
      return;
    }

    setTBusy(true);
    try {
      const form = new FormData();
      form.append('categoryId', tCategoryId);
      if (tServiceRequestId) form.append('serviceRequestId', tServiceRequestId);
      form.append('subject', tSubject.trim());
      form.append('description', tDescription.trim());
      form.append('priority', tPriority);
      if (tContactPhone.trim()) form.append('contactPhone', tContactPhone.trim());
      tFiles.forEach((f) => form.append('files', f));

      const res = await api.post<SupportTicketDetail>('/customer/tickets', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setToast({
        text: `Ticket ${res.data.ticket.ticketNo} created! Our team will respond shortly.`,
        type: 'success',
      });
      setTSubject('');
      setTDescription('');
      setTServiceRequestId('');
      setTPriority('NORMAL');
      setTFiles([]);

      const listRes = await api.get<SupportTicketSummary[]>('/customer/tickets');
      setTickets(listRes.data || []);
      setActiveTicket(res.data);
      setView('detail');
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Failed to create support ticket.',
        type: 'error',
      });
    } finally {
      setTBusy(false);
    }
  };

  const openTicketDetail = async (id: number) => {
    try {
      const res = await api.get<SupportTicketDetail>(`/customer/tickets/${id}`);
      setActiveTicket(res.data);
      setTickets((prev) =>
        prev.map((t) => (t.id === id ? { ...t, unreadForCustomer: false } : t))
      );
      setReplyText('');
      setReplyFiles([]);
      setView('detail');
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Could not load ticket details.',
        type: 'error',
      });
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;
    if (!replyText.trim() && replyFiles.length === 0) {
      setToast({ text: 'Enter a message or attach a file.', type: 'error' });
      return;
    }
    const fileErr = validateSelectedFiles(replyFiles);
    if (fileErr) {
      setToast({ text: fileErr, type: 'error' });
      return;
    }

    setReplyBusy(true);
    try {
      const form = new FormData();
      if (replyText.trim()) form.append('message', replyText.trim());
      replyFiles.forEach((f) => form.append('files', f));
      const res = await api.post<SupportTicketDetail>(
        `/customer/tickets/${activeTicket.ticket.id}/messages`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setActiveTicket(res.data);
      setReplyText('');
      setReplyFiles([]);
      const listRes = await api.get<SupportTicketSummary[]>('/customer/tickets');
      setTickets(listRes.data || []);
      setToast({ text: 'Reply sent.', type: 'success' });
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Failed to send reply.',
        type: 'error',
      });
    } finally {
      setReplyBusy(false);
    }
  };

  const handleReopen = async () => {
    if (!activeTicket) return;
    setReplyBusy(true);
    try {
      const res = await api.post<SupportTicketDetail>(
        `/customer/tickets/${activeTicket.ticket.id}/reopen`,
        { reason: 'Issue still needs assistance.' }
      );
      setActiveTicket(res.data);
      const listRes = await api.get<SupportTicketSummary[]>('/customer/tickets');
      setTickets(listRes.data || []);
      setToast({ text: 'Ticket reopened.', type: 'success' });
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Could not reopen ticket.',
        type: 'error',
      });
    } finally {
      setReplyBusy(false);
    }
  };

  const handleRateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket) return;
    setRatingBusy(true);
    try {
      const res = await api.post<SupportTicketSummary>(
        `/customer/tickets/${activeTicket.ticket.id}/rate`,
        { rating: ratingValue, comment: ratingComment.trim() || null }
      );
      setActiveTicket((prev) => (prev ? { ...prev, ticket: res.data } : prev));
      setTickets((prev) => prev.map((t) => (t.id === res.data.id ? res.data : t)));
      setToast({ text: 'Thank you for rating our support!', type: 'success' });
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Failed to submit rating.',
        type: 'error',
      });
    } finally {
      setRatingBusy(false);
    }
  };

  const handleCallbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cbPhone.trim() || !cbTime.trim()) {
      setToast({ text: 'Phone number and preferred time are required.', type: 'error' });
      return;
    }
    setCbBusy(true);
    try {
      const res = await api.post<SupportCallbackRequest>('/customer/callback-requests', {
        phone: cbPhone.trim(),
        preferredTime: cbTime.trim(),
        notes: cbNotes.trim() || null,
      });
      setCallbacks((prev) => [res.data, ...prev]);
      setCbNotes('');
      setToast({ text: 'Callback requested! Our team will call you at your preferred time.', type: 'success' });
    } catch (err: any) {
      setToast({
        text: err.response?.data?.message || 'Could not request callback.',
        type: 'error',
      });
    } finally {
      setCbBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="glass-card h-36 bg-white/[0.03]" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="glass-card h-28 bg-white/[0.03]" />
          ))}
        </div>
        <div className="glass-card h-64 bg-white/[0.03]" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Toast */}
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
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-auto text-xs font-black text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Navigation Bar */}
      <div className="glass-card p-6 md:p-8 border-accent/20 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="px-3 py-1 rounded-full bg-accent/15 border border-accent/30 text-accent text-[10px] font-black uppercase tracking-widest">
            Carlofy Care
          </span>
          <h2 className="text-2xl md:text-3xl font-black text-white italic uppercase tracking-tight mt-2">
            Help &amp; Support Center
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Search FAQs, raise a support ticket, or request a callback.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'home', label: 'FAQs & Home', icon: HelpCircle },
              { id: 'raise', label: 'Raise Ticket', icon: PlusCircle },
              { id: 'tickets', label: `My Tickets (${tickets.length})`, icon: Ticket, badge: unreadCount },
              { id: 'contact', label: 'Contact Us', icon: PhoneCall },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={cn(
                'px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-2 transition-all border',
                view === tab.id || (view === 'detail' && tab.id === 'tickets')
                  ? 'bg-accent text-black border-accent shadow-[0_0_20px_rgba(217,255,63,0.25)]'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:border-accent/40 hover:text-white'
              )}
            >
              <tab.icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {'badge' in tab && tab.badge ? (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* HOME: Search + Quick Actions + Categories + FAQs */}
      {view === 'home' && (
        <div className="space-y-8">
          {/* Quick Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => setView('raise')}
              className="glass-card p-6 text-left hover:border-accent/50 transition-all group"
            >
              <div className="w-11 h-11 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent mb-4 group-hover:scale-105 transition-transform">
                <PlusCircle className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-black text-white italic uppercase">Raise a Ticket</h3>
              <p className="text-xs text-slate-400 mt-1">Get help with bookings, bills, or repairs.</p>
            </button>

            <button
              type="button"
              onClick={() => setView('tickets')}
              className="glass-card p-6 text-left hover:border-accent/50 transition-all group relative"
            >
              {unreadCount > 0 && (
                <span className="absolute top-4 right-4 px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">
                  {unreadCount} New
                </span>
              )}
              <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-300 mb-4 group-hover:scale-105 transition-transform">
                <Ticket className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-black text-white italic uppercase">My Tickets</h3>
              <p className="text-xs text-slate-400 mt-1">Track open conversations &amp; replies.</p>
            </button>

            <button
              type="button"
              onClick={() => setView('contact')}
              className="glass-card p-6 text-left hover:border-accent/50 transition-all group"
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-300 mb-4 group-hover:scale-105 transition-transform">
                <PhoneCall className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-black text-white italic uppercase">Contact Us</h3>
              <p className="text-xs text-slate-400 mt-1">Call, email, or request a callback.</p>
            </button>

            <button
              type="button"
              onClick={onGoToSos}
              className="glass-card p-6 text-left border-rose-500/35 bg-rose-500/[0.06] hover:border-rose-400 transition-all group"
            >
              <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-300 mb-4 group-hover:scale-105 transition-transform">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-black text-rose-200 italic uppercase">Emergency? Use SOS</h3>
              <p className="text-xs text-rose-300/80 mt-1">Immediate roadside breakdown dispatch.</p>
            </button>
          </div>

          {/* Search & Category Chips */}
          <div className="glass-card p-6 md:p-8 space-y-5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Search FAQs (e.g. pickup OTP, reschedule, UPI, extra work)..."
                className="w-full bg-[#0f131b] border border-white/15 rounded-2xl pl-11 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-accent outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={cn(
                  'px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border transition-all',
                  selectedCategory === 'ALL'
                    ? 'bg-accent text-black border-accent'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:border-accent/40'
                )}
              >
                All Topics
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(String(cat.id))}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border transition-all',
                    selectedCategory === String(cat.id)
                      ? 'bg-accent text-black border-accent'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:border-accent/40'
                  )}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* FAQ Accordion */}
            <div className="space-y-3 pt-2">
              {faqs.map((faq) => {
                const open = expandedFaqId === faq.id;
                const voted = votedFaqs[faq.id];
                return (
                  <div
                    key={faq.id}
                    className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedFaqId(open ? null : faq.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors"
                    >
                      <div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-accent">
                          {faq.categoryName}
                        </span>
                        <p className="text-sm font-bold text-white mt-0.5">{faq.question}</p>
                      </div>
                      {open ? (
                        <ChevronUp className="w-4 h-4 text-accent shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {open && (
                      <div className="px-5 pb-5 pt-1 border-t border-white/5 space-y-4">
                        <p className="text-sm text-slate-300 leading-relaxed">{faq.answer}</p>
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/5">
                          <span className="text-[11px] font-bold text-slate-400">
                            Was this helpful?
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(voted)}
                              onClick={() => handleFaqVote(faq.id, true)}
                              className={cn(
                                'px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all',
                                voted === 'yes'
                                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                  : 'bg-white/5 border-white/10 text-slate-300 hover:border-accent/40 disabled:opacity-50'
                              )}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" /> Yes ({faq.helpfulYes})
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(voted)}
                              onClick={() => handleFaqVote(faq.id, false)}
                              className={cn(
                                'px-3 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all',
                                voted === 'no'
                                  ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                                  : 'bg-white/5 border-white/10 text-slate-300 hover:border-rose-400/40 disabled:opacity-50'
                              )}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" /> No ({faq.helpfulNo})
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {faqs.length === 0 && (
                <div className="p-10 text-center rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
                  <LifeBuoy className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-sm font-bold text-slate-300">No matching FAQs found.</p>
                  <button
                    type="button"
                    onClick={() => setView('raise')}
                    className="btn-primary px-5 py-2 text-xs font-black uppercase"
                  >
                    Raise a Support Ticket
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RAISE A TICKET */}
      {view === 'raise' && (
        <form onSubmit={handleRaiseTicketSubmit} className="glass-card p-6 md:p-8 space-y-6">
          <div>
            <h3 className="text-xl font-black text-white italic uppercase">Raise a Support Ticket</h3>
            <p className="text-xs text-slate-400 mt-1">
              You&apos;ll receive a tracking number (e.g. TKT-1042) immediately.
            </p>
          </div>

          {tValidationError && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-bold">
              {tValidationError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Category *
              </label>
              <select
                value={tCategoryId}
                onChange={(e) => setTCategoryId(e.target.value)}
                required
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Linked Service Request (Optional)
              </label>
              <select
                value={tServiceRequestId}
                onChange={(e) => setTServiceRequestId(e.target.value)}
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white"
              >
                <option value="">None / General Question</option>
                {serviceRequests.map((sr) => (
                  <option key={sr.id} value={sr.id}>
                    SR-{sr.id} • {sr.serviceType} ({sr.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Priority
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['NORMAL', 'URGENT'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setTPriority(p)}
                    className={cn(
                      'py-2.5 rounded-xl border text-xs font-black uppercase transition-all',
                      tPriority === p
                        ? p === 'URGENT'
                          ? 'bg-rose-500 text-white border-rose-400'
                          : 'bg-accent text-black border-accent'
                        : 'bg-white/5 border-white/10 text-slate-300'
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                Contact Number
              </label>
              <input
                type="tel"
                value={tContactPhone}
                onChange={(e) => setTContactPhone(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          {tPriority === 'URGENT' && (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-rose-200 font-bold">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                <span>For a breakdown use SOS; in a life-threatening emergency call 112.</span>
              </div>
              <button
                type="button"
                onClick={onGoToSos}
                className="px-3.5 py-1.5 rounded-xl bg-rose-500 text-white text-[10px] font-black uppercase"
              >
                Open SOS
              </button>
            </div>
          )}

          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
              Subject *
            </label>
            <input
              type="text"
              value={tSubject}
              onChange={(e) => setTSubject(e.target.value)}
              placeholder="Short summary of your issue"
              required
              maxLength={255}
              className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
              Description *
            </label>
            <textarea
              rows={4}
              value={tDescription}
              onChange={(e) => setTDescription(e.target.value)}
              placeholder="Share details so our support team can resolve this quickly..."
              required
              className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white"
            />
          </div>

          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
              Attachments (Optional • Images or PDF • Max 3 files, 5 MB each)
            </label>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-slate-300 hover:border-accent/40 cursor-pointer">
              <Paperclip className="w-4 h-4 text-accent" />
              <span>Select Files</span>
              <input
                type="file"
                multiple
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  const chosen = Array.from(e.target.files || []) as File[];
                  const err = validateSelectedFiles(chosen);
                  if (err) {
                    setTValidationError(err);
                  } else {
                    setTValidationError('');
                    setTFiles(chosen);
                  }
                }}
              />
            </label>
            {tFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {tFiles.map((f, idx) => (
                  <span
                    key={idx}
                    className="px-3 py-1 rounded-full bg-white/5 border border-white/15 text-xs text-slate-300 inline-flex items-center gap-2"
                  >
                    {f.name}
                    <button
                      type="button"
                      onClick={() => setTFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setView('home')}
              className="px-5 py-2.5 rounded-xl bg-white/5 text-xs font-black uppercase text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={tBusy}
              className="btn-primary px-6 py-2.5 text-xs font-black uppercase disabled:opacity-40"
            >
              {tBusy ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>
      )}

      {/* MY TICKETS LIST */}
      {view === 'tickets' && (
        <div className="glass-card p-6 md:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xl font-black text-white italic uppercase">My Support Tickets</h3>
            <button
              type="button"
              onClick={() => setView('raise')}
              className="btn-primary px-4 py-2 text-[10px] font-black uppercase inline-flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" /> New Ticket
            </button>
          </div>

          {tickets.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-white/10 bg-white/[0.02] space-y-3">
              <Ticket className="w-9 h-9 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-slate-300">You haven&apos;t raised any support tickets yet.</p>
              <button
                type="button"
                onClick={() => setView('raise')}
                className="btn-primary px-5 py-2 text-xs font-black uppercase"
              >
                Raise Your First Ticket
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openTicketDetail(t.id)}
                  className="w-full p-5 rounded-2xl border border-white/10 bg-white/[0.02] hover:border-accent/40 transition-all text-left flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.unreadForCustomer && (
                        <span className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse" title="New reply" />
                      )}
                      <span className="text-xs font-black text-accent font-mono">{t.ticketNo}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-black uppercase text-slate-300">
                        {t.categoryName}
                      </span>
                      {t.priority === 'URGENT' && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase">
                          URGENT
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-white truncate">{t.subject}</p>
                    {t.serviceRequestLabel && (
                      <p className="text-[11px] text-slate-400">{t.serviceRequestLabel}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <span
                      className={cn(
                        'inline-block px-3 py-1 rounded-full border text-[10px] font-black uppercase',
                        STATUS_BADGE[t.status] || STATUS_BADGE.OPEN
                      )}
                    >
                      {t.status.replace(/_/g, ' ')}
                    </span>
                    <p className="text-[10px] text-slate-500 font-mono">
                      Updated {new Date(t.updatedAt).toLocaleString()}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TICKET DETAIL CONVERSATION */}
      {view === 'detail' && activeTicket && (
        <div className="glass-card p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setView('tickets')}
                className="text-[10px] font-black uppercase text-accent hover:underline"
              >
                ← Back to My Tickets
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-black text-accent font-mono">{activeTicket.ticket.ticketNo}</span>
                <span
                  className={cn(
                    'px-3 py-0.5 rounded-full border text-[10px] font-black uppercase',
                    STATUS_BADGE[activeTicket.ticket.status] || STATUS_BADGE.OPEN
                  )}
                >
                  {activeTicket.ticket.status.replace(/_/g, ' ')}
                </span>
                {activeTicket.ticket.priority === 'URGENT' && (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase">
                    URGENT
                  </span>
                )}
              </div>
              <h3 className="text-xl font-black text-white italic">{activeTicket.ticket.subject}</h3>
              <p className="text-xs text-slate-400">
                Category: <strong className="text-slate-200">{activeTicket.ticket.categoryName}</strong>
                {activeTicket.ticket.serviceRequestLabel && (
                  <> • Linked: <strong className="text-accent">{activeTicket.ticket.serviceRequestLabel}</strong></>
                )}
              </p>
            </div>

            {activeTicket.ticket.status === 'RESOLVED' && activeTicket.ticket.canReopen && (
              <button
                type="button"
                disabled={replyBusy}
                onClick={handleReopen}
                className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500 hover:text-black text-xs font-black uppercase inline-flex items-center gap-1.5 transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Reopen Ticket
              </button>
            )}
          </div>

          {activeTicket.ticket.priority === 'URGENT' && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 font-bold flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>For a breakdown use SOS; in a life-threatening emergency call 112.</span>
            </div>
          )}

          {/* Messages Thread */}
          <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
            {activeTicket.messages.map((m) => {
              const isCust = m.senderRole === 'CUSTOMER';
              return (
                <div
                  key={m.id}
                  className={cn(
                    'p-4 rounded-2xl border max-w-2xl space-y-2',
                    isCust
                      ? 'ml-auto bg-accent/10 border-accent/30 text-white'
                      : 'mr-auto bg-white/[0.04] border-white/10 text-slate-200'
                  )}
                >
                  <div className="flex items-center justify-between gap-4 text-[10px] font-black uppercase tracking-wider">
                    <span className={isCust ? 'text-accent' : 'text-sky-300'}>
                      {isCust ? 'You' : `${m.senderName} (Support)`}
                    </span>
                    <span className="text-slate-500 font-mono">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap">{m.message}</p>
                  {m.attachments && m.attachments.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.attachments.map((att) =>
                        att.contentType?.startsWith('image/') ? (
                          <a key={att.id} href={att.fileUrl} target="_blank" rel="noreferrer">
                            <img
                              src={att.fileUrl}
                              alt={att.fileName}
                              className="w-20 h-20 object-cover rounded-xl border border-white/15 hover:border-accent"
                            />
                          </a>
                        ) : (
                          <a
                            key={att.id}
                            href={att.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs text-accent inline-flex items-center gap-1.5 hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" /> {att.fileName}
                          </a>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Rating Widget when RESOLVED or CLOSED */}
          {(activeTicket.ticket.status === 'RESOLVED' || activeTicket.ticket.status === 'CLOSED') && (
            <div className="p-5 rounded-2xl bg-emerald-500/[0.06] border border-emerald-500/30 space-y-3">
              {activeTicket.ticket.rating ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase text-emerald-300">Your Rating:</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={cn(
                            'w-4 h-4',
                            s <= (activeTicket.ticket.rating || 0)
                              ? 'text-accent fill-accent'
                              : 'text-slate-600'
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  {activeTicket.ticket.ratingComment && (
                    <p className="text-xs text-slate-300 italic">&ldquo;{activeTicket.ticket.ratingComment}&rdquo;</p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleRateSubmit} className="space-y-3">
                  <p className="text-xs font-black uppercase text-emerald-300">
                    Rate your support experience
                  </p>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setRatingValue(s)}
                        className="p-1"
                      >
                        <Star
                          className={cn(
                            'w-6 h-6 transition-transform hover:scale-110',
                            s <= ratingValue ? 'text-accent fill-accent' : 'text-slate-600'
                          )}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                      placeholder="Optional feedback comment..."
                      className="flex-1 min-w-[200px] bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2 text-xs text-white"
                    />
                    <button
                      type="submit"
                      disabled={ratingBusy}
                      className="btn-primary px-4 py-2 text-[10px] font-black uppercase"
                    >
                      {ratingBusy ? 'Saving...' : 'Submit Rating'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Reply Form */}
          {activeTicket.ticket.status === 'CLOSED' ? (
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 text-xs text-slate-400 text-center">
              This ticket is closed and can no longer receive replies. Need further help?{' '}
              <button
                type="button"
                onClick={() => setView('raise')}
                className="text-accent font-black underline ml-1"
              >
                Raise a new ticket
              </button>
            </div>
          ) : (
            <form onSubmit={handleReplySubmit} className="space-y-3 pt-2 border-t border-white/10">
              <textarea
                rows={3}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-3 text-sm text-white"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-slate-300 cursor-pointer hover:border-accent/40">
                  <Paperclip className="w-3.5 h-3.5 text-accent" />
                  <span>Attach ({replyFiles.length}/3)</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => {
                      const chosen = Array.from(e.target.files || []) as File[];
                      const err = validateSelectedFiles(chosen);
                      if (err) setToast({ text: err, type: 'error' });
                      else setReplyFiles(chosen);
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={replyBusy}
                  className="btn-primary px-5 py-2.5 text-xs font-black uppercase inline-flex items-center gap-2 disabled:opacity-40"
                >
                  <Send className="w-3.5 h-3.5" /> {replyBusy ? 'Sending...' : 'Send Reply'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* CONTACT US & CALLBACK REQUEST */}
      {view === 'contact' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card p-6 md:p-8 space-y-5">
            <h3 className="text-xl font-black text-white italic uppercase">Contact Carlofy Support</h3>
            {contact && (
              <div className="space-y-4 text-sm">
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start gap-3">
                  <Phone className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Phone</p>
                    <a href={`tel:${contact.phone}`} className="text-white font-bold hover:text-accent">
                      {contact.phone}
                    </a>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start gap-3">
                  <Mail className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Email</p>
                    <a href={`mailto:${contact.email}`} className="text-white font-bold hover:text-accent">
                      {contact.email}
                    </a>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Address</p>
                      <p className="text-slate-200">{contact.address}</p>
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-accent/15 border border-accent/35 text-accent text-[10px] font-black uppercase inline-flex items-center gap-1 shrink-0 hover:bg-accent hover:text-black transition-all"
                  >
                    Open in Maps <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 flex items-start gap-3">
                  <Clock className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Working Hours</p>
                    <p className="text-slate-200">{contact.workingHours}</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="glass-card p-6 md:p-8 space-y-5">
            <h3 className="text-xl font-black text-white italic uppercase">Request a Call Back</h3>
            {contact?.callbacksEnabled === false ? (
              <p className="text-xs text-slate-400">
                Callback scheduling is currently offline. Please raise a ticket or call us directly.
              </p>
            ) : (
              <form onSubmit={handleCallbackSubmit} className="space-y-4">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={cbPhone}
                    onChange={(e) => setCbPhone(e.target.value)}
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                    Preferred Time *
                  </label>
                  <input
                    type="text"
                    required
                    value={cbTime}
                    onChange={(e) => setCbTime(e.target.value)}
                    placeholder="e.g. Today 4:00 PM - 6:00 PM"
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                    Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={cbNotes}
                    onChange={(e) => setCbNotes(e.target.value)}
                    placeholder="Topic you'd like to discuss"
                    className="w-full bg-[#0f131b] border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={cbBusy}
                  className="btn-primary w-full py-3 text-xs font-black uppercase"
                >
                  {cbBusy ? 'Requesting...' : 'Request Call Back'}
                </button>
              </form>
            )}

            {callbacks.length > 0 && (
              <div className="pt-4 border-t border-white/10 space-y-2">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Your Recent Callback Requests
                </p>
                {callbacks.slice(0, 3).map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-white/[0.02] border border-white/10 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-200">{c.preferredTime}</span>
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase',
                        c.status === 'DONE'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      )}
                    >
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
