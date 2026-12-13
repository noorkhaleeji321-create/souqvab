import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Send, 
  ShieldCheck, 
  Headphones, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  MessageSquare, 
  HelpCircle, 
  FileText, 
  Landmark, 
  UserCheck, 
  Sparkles,
  ArrowRight,
  RefreshCw,
  ChevronRight,
  Inbox
} from 'lucide-react';
import { 
  SupportTicket, 
  getStoredSupportTickets, 
  createSupportTicket, 
  replyToSupportTicket, 
  fetchServerSupportTickets 
} from '../services/supportTicketStore.js';
import { getCurrentLoggedInEmail } from '../services/sellerStore.js';
import { useTranslation } from '../src/context/I18nContext.js';

interface ContactAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  userRole?: string;
  initialCategory?: string;
}

export const ContactAdminModal: React.FC<ContactAdminModalProps> = ({
  isOpen,
  onClose,
  userRole = 'BUYER',
  initialCategory = 'general'
}) => {
  const { t, isRTL } = useTranslation();
  const [activeTab, setActiveTab] = useState<'new-ticket' | 'my-tickets'>('new-ticket');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);

  // Form states
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [category, setCategory] = useState<any>(initialCategory);
  const [priority, setPriority] = useState<any>('medium');
  const [subject, setSubject] = useState('');
  const [messageText, setMessageText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState<string | null>(null);

  // Chat message reply state
  const [replyInput, setReplyInput] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [isEmailLocked, setIsEmailLocked] = useState(false);
  const isFetchingRef = useRef(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Load verified user data on open
  useEffect(() => {
    if (typeof window !== 'undefined' && isOpen) {
      const loggedEmail = getCurrentLoggedInEmail();
      if (loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local') {
        setSenderEmail(loggedEmail);
        setIsEmailLocked(true);
      } else {
        setIsEmailLocked(false);
        const visitorEmail = localStorage.getItem('aiwebcrafter_visitor_email') || '';
        if (visitorEmail) setSenderEmail(visitorEmail);
      }
      try {
        const localUser = JSON.parse(localStorage.getItem('aiwebcrafter_local_user') || '{}');
        const storedName = localUser.fullName || localUser.name || localStorage.getItem('aiwebcrafter_user_name') || '';
        if (storedName) {
          setSenderName(storedName);
        }
      } catch {}
    }
  }, [isOpen]);

  // Load tickets strictly for the verified user (or scoped guest ticket receipts)
  const loadTickets = () => {
    const list = getStoredSupportTickets();
    const loggedEmail = getCurrentLoggedInEmail();
    const effectiveEmail = (loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local' ? loggedEmail : senderEmail).trim().toLowerCase();
    const filtered = effectiveEmail
      ? list.filter((t) => (t.senderEmail || '').toLowerCase() === effectiveEmail)
      : [];

    setTickets(filtered);

    setSelectedTicketId((prev) => {
      if (!prev && filtered.length > 0) return filtered[0].id;
      if (prev && !filtered.some((t) => t.id === prev)) {
        return filtered.length > 0 ? filtered[0].id : null;
      }
      return prev;
    });
  };

  useEffect(() => {
    let interval: any;

    if (isOpen) {
      loadTickets();

      const fetchLiveTickets = () => {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (isFetchingRef.current || isSubmitting || isReplying) return;
        const loggedEmail = getCurrentLoggedInEmail();
        const effectiveEmail = (loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local' ? loggedEmail : senderEmail).trim().toLowerCase();
        isFetchingRef.current = true;
        fetchServerSupportTickets(effectiveEmail, false)
          .then(() => {
            loadTickets();
          })
          .finally(() => {
            isFetchingRef.current = false;
          });
      };

      fetchLiveTickets();

      interval = setInterval(fetchLiveTickets, 4000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isOpen, senderEmail]);

  useEffect(() => {
    const handleUpdate = () => loadTickets();
    window.addEventListener('support-tickets-updated', handleUpdate);
    return () => window.removeEventListener('support-tickets-updated', handleUpdate);
  }, [senderEmail]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [selectedTicketId, tickets]);

  if (!isOpen) return null;

  const selectedTicket = tickets.find(t => t.id === selectedTicketId);

  const handleSubmitNewTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const loggedEmail = getCurrentLoggedInEmail();
    const finalEmail = (loggedEmail && loggedEmail !== 'guest@aiwebcrafter.local' ? loggedEmail : senderEmail).trim().toLowerCase();
    if (!senderName.trim() || !finalEmail || !subject.trim() || !messageText.trim()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const newTicket = await createSupportTicket({
        senderName: senderName.trim(),
        senderEmail: finalEmail,
        senderRole: (userRole as any) || 'BUYER',
        subject: subject.trim(),
        category,
        priority,
        message: messageText.trim()
      });

      setSubmitSuccessMsg(`Ticket #${newTicket.id} has been submitted directly to Administration!`);
      setSubject('');
      setMessageText('');
      loadTickets();
      setSelectedTicketId(newTicket.id);

      setTimeout(() => {
        setSubmitSuccessMsg(null);
        setActiveTab('my-tickets');
      }, 1500);
    } catch (err: any) {
      console.error('Error creating ticket:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReplying || !replyInput.trim() || !selectedTicketId) return;

    const textToSend = replyInput.trim();
    setReplyInput('');
    setIsReplying(true);
    try {
      await replyToSupportTicket(
        selectedTicketId,
        'user',
        senderName || 'Client',
        textToSend
      );
      loadTickets();
    } catch (err: any) {
      console.error('Error sending reply:', err);
    } finally {
      setIsReplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-[#F5F2EB] border border-[#E2DDD3] rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-scale-up">
        
        {/* Header */}
        <div className="bg-[#2C2A26] text-[#F5F2EB] p-4 sm:p-5 flex items-center justify-between border-b border-[#423E38]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-300 text-[#2C2A26] flex items-center justify-center font-bold shadow-md">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif font-bold text-base sm:text-lg text-white">
                  {t('contactAdminTitle')}
                </span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-400/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3 text-emerald-400" />
                  <span>{t('officialSupportDesk')}</span>
                </span>
              </div>
              <p className="text-xs text-[#D6D1C7]">
                {t('contactAdminSub')}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-[#D6D1C7] hover:text-white p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            title={t('closeBtn')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center justify-between px-6 pt-4 pb-2 border-b border-[#E2DDD3] bg-white">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('new-ticket')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'new-ticket'
                  ? 'bg-[#2C2A26] text-[#F5F2EB] shadow-xs'
                  : 'text-[#5D5A53] hover:bg-[#F5F2EB]'
              }`}
            >
              <Send className="w-3.5 h-3.5 text-amber-300" />
              <span>{t('newMsgToAdminTab')}</span>
            </button>
            <button
              onClick={() => setActiveTab('my-tickets')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all relative cursor-pointer ${
                activeTab === 'my-tickets'
                  ? 'bg-[#2C2A26] text-[#F5F2EB] shadow-xs'
                  : 'text-[#5D5A53] hover:bg-[#F5F2EB]'
              }`}
            >
              <Inbox className="w-3.5 h-3.5 text-amber-300" />
              <span>{t('myInquiriesTab')} ({tickets.length})</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#5D5A53]">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            <span>{t('avgResponseTime')}</span>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F2EB]">
          {activeTab === 'new-ticket' ? (
            <div className="max-w-2xl mx-auto bg-white border border-[#E2DDD3] rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
              <div>
                <h3 className="font-serif font-bold text-lg text-[#2C2A26]">
                  {t('submitDirectInquiryTitle')}
                </h3>
                <p className="text-xs text-[#5D5A53]">
                  {t('submitDirectInquirySub')}
                </p>
              </div>

              {submitSuccessMsg && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl text-xs flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{submitSuccessMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmitNewTicket} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                      {t('yourFullNameLabel')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Yassine Alami"
                      className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                      {t('emailAddressLabel')} *
                    </label>
                    <input
                      type="email"
                      required
                      readOnly={isEmailLocked}
                      value={senderEmail}
                      onChange={(e) => {
                        if (!isEmailLocked) setSenderEmail(e.target.value);
                      }}
                      placeholder="you@example.com"
                      className={`w-full border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none ${
                        isEmailLocked ? 'bg-[#F5F2EB] text-[#5D5A53] cursor-not-allowed' : 'bg-[#FDFCF9]'
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                      {t('inquiryCategoryLabel')}
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none font-medium"
                    >
                      <option value="escrow">💳 {t('catPaymentOption')}</option>
                      <option value="verification">🛡️ {t('catVerifyOption')}</option>
                      <option value="order">📦 {t('catOrderOption')}</option>
                      <option value="dispute">⚖️ {t('catDisputeOption')}</option>
                      <option value="technical">🛠️ {t('catTechOption')}</option>
                      <option value="general">💬 {t('catGeneralOption')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                      {t('urgencyLevelLabel')}
                    </label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value)}
                      className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none font-medium"
                    >
                      <option value="low">{t('prioLow')}</option>
                      <option value="medium">{t('prioMedium')}</option>
                      <option value="high">{t('prioHigh')}</option>
                      <option value="urgent">{t('prioUrgent')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                    {t('subjectLabel')} *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={t('subjectLabel')}
                    className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#2C2A26] mb-1">
                    {t('messageDetailsLabel')} *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder={t('messageDetailsLabel')}
                    className="w-full bg-[#FDFCF9] border border-[#E2DDD3] rounded-xl p-3 text-xs text-[#2C2A26] focus:border-[#2C2A26] outline-none resize-none leading-relaxed"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#8C8275]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{t('officialChannelNote')}</span>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-[#2C2A26] hover:bg-[#423E38] text-[#F5F2EB] px-5 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>{t('sendingBtn')}</span>
                      </>
                    ) : (
                      <>
                        <Send className={`w-3.5 h-3.5 text-amber-300 ${isRTL ? '-scale-x-100' : ''}`} />
                        <span>{t('sendToAdminBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* My Tickets & Live Admin Chat */
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 h-[460px]">
              {/* Tickets List */}
              <div className="bg-white border border-[#E2DDD3] rounded-2xl p-3 flex flex-col overflow-hidden shadow-xs">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E2DDD3]">
                  <span className="font-serif font-bold text-xs text-[#2C2A26]">
                    {t('yourInquiriesTitle')} ({tickets.length})
                  </span>
                  <button
                    onClick={loadTickets}
                    className="text-[#8C8275] hover:text-[#2C2A26] p-1 rounded transition-colors cursor-pointer"
                    title="Refresh"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {tickets.length === 0 ? (
                    <div className="text-center py-10 text-[#8C8275] space-y-2">
                      <Inbox className="w-8 h-8 mx-auto text-[#D6D1C7]" />
                      <p className="text-xs">{t('noInquiriesYet')}</p>
                      <button
                        onClick={() => setActiveTab('new-ticket')}
                        className="text-xs text-amber-800 font-bold underline cursor-pointer"
                      >
                        {t('createFirstInquiry')}
                      </button>
                    </div>
                  ) : (
                    tickets.map((ticket) => {
                      const isSelected = ticket.id === selectedTicketId;
                      return (
                        <div
                          key={ticket.id}
                          onClick={() => setSelectedTicketId(ticket.id)}
                          className={`p-2.5 rounded-xl border transition-all cursor-pointer ${isRTL ? 'text-right' : 'text-left'} ${
                            isSelected
                              ? 'bg-[#2C2A26] text-[#F5F2EB] border-[#2C2A26] shadow-xs'
                              : 'bg-[#FDFCF9] hover:bg-[#F5F2EB] border-[#E2DDD3] text-[#2C2A26]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className={`text-[10px] font-mono font-bold ${isSelected ? 'text-amber-300' : 'text-amber-800'}`}>
                              #{ticket.id}
                            </span>
                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                              ticket.status === 'RESOLVED' 
                                ? 'bg-emerald-100 text-emerald-900' 
                                : ticket.status === 'IN_PROGRESS' 
                                ? 'bg-blue-100 text-blue-900'
                                : 'bg-amber-100 text-amber-950'
                            }`}>
                              {ticket.status}
                            </span>
                          </div>
                          <h4 className="text-xs font-bold truncate leading-tight">
                            {ticket.subject}
                          </h4>
                          <div className="flex items-center justify-between mt-1 text-[10px] opacity-75">
                            <span>{ticket.messages?.length || 0}</span>
                            <span>{new Date(ticket.updatedAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Chat Thread with Admin */}
              <div className="md:col-span-2 bg-white border border-[#E2DDD3] rounded-2xl flex flex-col overflow-hidden shadow-xs">
                {selectedTicket ? (
                  <>
                    {/* Thread Header */}
                    <div className="p-3 bg-[#FDFCF9] border-b border-[#E2DDD3] flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-amber-900">
                            #{selectedTicket.id}
                          </span>
                          <h4 className="font-bold text-xs text-[#2C2A26]">
                            {selectedTicket.subject}
                          </h4>
                        </div>
                        <span className="text-[10px] text-[#8C8275] block">
                          {selectedTicket.category} • {selectedTicket.priority}
                        </span>
                      </div>

                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        selectedTicket.status === 'RESOLVED'
                          ? 'bg-emerald-100 text-emerald-900'
                          : selectedTicket.status === 'IN_PROGRESS'
                          ? 'bg-blue-100 text-blue-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}>
                        {selectedTicket.status}
                      </span>
                    </div>

                    {/* Messages Scroll Area */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F2EB]" ref={chatScrollRef}>
                      {selectedTicket.messages.map((m, idx) => {
                        const isAdminMsg = m.sender === 'admin';
                        return (
                          <div
                            key={m.id || idx}
                            className={`flex ${isAdminMsg ? 'justify-start' : 'justify-end'}`}
                          >
                            <div className="max-w-[85%]">
                              <div className="flex items-center gap-1 mb-0.5 text-[10px] font-bold">
                                {isAdminMsg ? (
                                  <span className="text-amber-900 flex items-center gap-1">
                                    <ShieldCheck className="w-3 h-3 text-amber-600" />
                                    {t('souqvabAdministration')}
                                  </span>
                                ) : (
                                  <span className="text-[#5D5A53]">
                                    {m.senderName || t('buyerLabel')}
                                  </span>
                                )}
                                <span className="text-[#8C8275] text-[9px] font-normal">
                                  • {m.date || new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>

                              <div
                                className={`p-3 rounded-2xl text-xs leading-relaxed ${
                                  isAdminMsg
                                    ? 'bg-amber-50 border-2 border-amber-300 text-[#2C2A26] shadow-2xs font-medium'
                                    : 'bg-[#2C2A26] text-[#F5F2EB]'
                                }`}
                              >
                                {m.text}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Reply Input */}
                    <form onSubmit={handleSendReply} className="p-2.5 bg-white border-t border-[#E2DDD3] flex gap-2">
                      <input
                        type="text"
                        value={replyInput}
                        onChange={(e) => setReplyInput(e.target.value)}
                        placeholder={t('replyToAdminPlaceholder')}
                        className="flex-1 bg-[#F5F2EB] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs text-[#2C2A26] outline-none focus:border-[#2C2A26]"
                      />
                      <button
                        type="submit"
                        disabled={!replyInput.trim() || isReplying}
                        className="bg-[#2C2A26] text-white px-3.5 py-2 rounded-xl text-xs font-bold hover:bg-[#423E38] transition-colors disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                      >
                        <Send className={`w-3 h-3 text-amber-300 ${isRTL ? '-scale-x-100' : ''}`} />
                        <span>{t('sendShortBtn')}</span>
                      </button>
                    </form>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-[#8C8275]">
                    <MessageSquare className="w-8 h-8 text-[#D6D1C7] mb-2" />
                    <p className="text-xs">{t('selectInquiryPrompt')}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Info Strip */}
        <div className="bg-[#2C2A26] text-[#D6D1C7] px-6 py-2.5 flex flex-col sm:flex-row items-center justify-between text-[11px] border-t border-[#423E38] gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{t('directAdminDispatch')} <strong>aiwebcraft6@gmail.com</strong></span>
          </div>
          <div className="flex items-center gap-3">
            <span>🛡️ {t('footerCodProtection')}</span>
            <button
              onClick={() => setActiveTab('new-ticket')}
              className="text-amber-300 hover:text-white font-bold underline cursor-pointer"
            >
              {t('submitAnotherInquiry')}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default ContactAdminModal;
