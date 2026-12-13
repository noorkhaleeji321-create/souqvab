import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Lock,
  Code,
  ShieldCheck,
  FileText,
  Save,
  Trash2,
  Key,
  X,
  Settings,
  CheckCircle2,
  ShieldAlert,
  RefreshCw,
  Database,
  Copy,
  Check,
  Terminal,
  ChevronDown,
  ChevronUp,
  Activity
} from 'lucide-react';
import { setAdminKey, getAdminHeaders } from '../../services/adminService';

interface BotSpec {
  id: string;
  name: string;
  icon: any;
  badge?: string;
  desc: string;
}

const BOTS: BotSpec[] = [
  {
    id: 'escrow',
    name: 'Escrow Guardian Bot',
    icon: Lock,
    badge: 'Core Payment Engine',
    desc: 'Secures buyer funds for 48h inspection, freezes on disputes, and powers PayPal, CMI & Attijariwafa Bank checkout credentials.'
  },
  {
    id: 'advisor',
    name: 'AI Advisor',
    icon: Sparkles,
    desc: 'Powers the 24/7 SOUQVAB shopping and seller assistant via Gemini AI with real Supabase product search.'
  },
  {
    id: 'security',
    name: 'AI Sentinel Scanner',
    icon: Code,
    desc: 'Runs automated product moderation, scam/counterfeit checks, and GuardBot static security scans.'
  },
  {
    id: 'guard',
    name: 'GuardBot',
    icon: ShieldCheck,
    desc: 'Blocks XSS, prompt injection, phishing links, and automated bot signups in real time.'
  },
  {
    id: 'fraud',
    name: 'FraudBot',
    icon: ShieldCheck,
    desc: 'Prevents checkout collusion/self-dealing and manages SMTP email credentials for OTP & security alerts.'
  },
  {
    id: 'audit',
    name: 'AuditLogBot',
    icon: FileText,
    desc: 'Records orders, approvals, and critical platform events immutably to Supabase audit_logs.'
  }
];

interface BotHealthEntry {
  botId: string;
  configured: boolean;
  operational: boolean;
  details: string;
}

export const BotControlCenter: React.FC = () => {
  const [keys, setKeys] = useState<Record<string, boolean>>({});
  const [botHealth, setBotHealth] = useState<Record<string, BotHealthEntry>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [testingBots, setTestingBots] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [savingAdminKey, setSavingAdminKey] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isEscrowModalOpen, setIsEscrowModalOpen] = useState(false);
  const [activeBotConfigModal, setActiveBotConfigModal] = useState<BotSpec | null>(null);
  const [botConfigs, setBotConfigs] = useState<Record<string, any>>({
    escrow: { geminiApiKey: '' },
    advisor: { geminiApiKey: '', primaryModel: 'gemini-3.7-flash', aiModel: 'gemini-3.7-flash' },
    security: { geminiApiKey: '', scanMode: 'strict' },
    guard: { geminiApiKey: '', strictPromptFilter: true, blockBotRegistrations: true },
    fraud: { geminiApiKey: '', emailUser: '', emailPass: '' },
    audit: { geminiApiKey: '', immutableSupabaseSync: true }
  });
  const [activeEscrowTab, setActiveEscrowTab] = useState<'paypal' | 'local' | 'gemini'>('local');
  const [isAdminKeyConfigured, setIsAdminKeyConfigured] = useState<boolean>(false);
  const [supabaseDiagnostic, setSupabaseDiagnostic] = useState<{
    connected: boolean;
    isWritable: boolean;
    writeError?: string;
    rowCount: number;
    activeBotsCount?: number;
    botIds?: string[];
    obsoleteBotIds?: string[];
    allActiveBotsConfigured?: boolean;
    missingBots?: string[];
    botHealth?: Record<string, BotHealthEntry>;
    sqlFix?: string;
  } | null>(null);
  const [syncingKeys, setSyncingKeys] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSqlDrawer, setShowSqlDrawer] = useState(false);

  const [escrowConfig, setEscrowConfig] = useState({
    geminiApiKey: '',
    paypalClientId: '',
    paypalClientSecret: '',
    paypalMode: 'live',
    cmiMerchantId: '',
    cmiGatewayUrl: 'https://payment.cmi.co.ma/fim/est3Dgate',
    localBeneficiaryName: '',
    localAttijariRib: '',
    localAttijariSwift: '',
    localInstructions: ''
  });

  const handleSaveMasterAdminKey = async () => {
    if (!adminKeyInput || adminKeyInput.trim().length < 6) {
      setStatusMsg({ type: 'error', text: 'Please enter a strong admin key of at least 6 characters.' });
      return;
    }

    setSavingAdminKey(true);
    setStatusMsg(null);
    try {
      const headers = await getAdminHeaders({ 'Content-Type': 'application/json' });
      const response = await fetch('/api/system/save-admin-key', {
        method: 'POST',
        headers,
        body: JSON.stringify({ newAdminKey: adminKeyInput.trim() })
      });

      const text = await response.text();
      if (!text || text.trim().startsWith('<')) {
        throw new Error('Unable to connect to the server.');
      }
      const data = JSON.parse(text);
      if (response.ok && data.success) {
        setAdminKey(adminKeyInput.trim(), true);
        setAdminKeyInput('');
        setIsAdminKeyConfigured(true);
        setStatusMsg({
          type: 'success',
          text: 'Admin Master Passcode successfully encrypted and saved to Supabase (AES-256)!'
        });
        await checkDiagnostic();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to save admin key.' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Error communicating with server.' });
    } finally {
      setSavingAdminKey(false);
    }
  };

  const checkDiagnostic = async () => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/system/bot-keys-diagnostic', { headers });
      if (res.ok) {
        const data = await res.json();
        setSupabaseDiagnostic(data);
        if (data?.botHealth && typeof data.botHealth === 'object') {
          setBotHealth(data.botHealth);
        }
      }
    } catch (err) {
      console.error('Error checking bot keys diagnostic:', err);
    }
  };

  const handleVerifyAllBots = async () => {
    setTestingBots(true);
    setStatusMsg(null);
    try {
      const headers = await getAdminHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/system/bots/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.results)) {
        const nextHealth: Record<string, BotHealthEntry> = {};
        for (const r of data.results) {
          if (r?.botId) nextHealth[r.botId] = r;
        }
        setBotHealth(nextHealth);
        const operationalCount = data.results.filter((r: BotHealthEntry) => r.operational).length;
        setStatusMsg({
          type: 'success',
          text: `Live Bot Check Complete: ${operationalCount}/${data.results.length} active SOUQVAB bots verified and operational.`
        });
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to run bot diagnostics.' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Error testing bots.' });
    } finally {
      setTestingBots(false);
    }
  };

  const fetchAllBotKeys = async () => {
    try {
      const headers = await getAdminHeaders();
      for (const bot of BOTS) {
        try {
          const response = await fetch(`/api/config/agents/${bot.id}`, { headers });
          const text = await response.text();
          if (!text || text.trim().startsWith('<')) continue;
          const data = JSON.parse(text);
          if (response.ok && data?.hasKey) {
            setKeys(prev => ({ ...prev, [bot.id]: true }));

            try {
              const decResponse = await fetch(`/api/config/agents/${bot.id}?decrypt=true`, { headers });
              if (decResponse.ok) {
                const decText = await decResponse.text();
                if (decText && !decText.trim().startsWith('<')) {
                  const decData = JSON.parse(decText);
                  if (decData?.success && decData?.apiKey) {
                    if (bot.id === 'escrow') {
                      try {
                        const parsed = JSON.parse(decData.apiKey);
                        setEscrowConfig(prev => ({ ...prev, ...parsed }));
                        setBotConfigs(prev => ({
                          ...prev,
                          escrow: { ...(prev.escrow || {}), ...parsed }
                        }));
                      } catch {}
                    } else {
                      try {
                        const parsed = JSON.parse(decData.apiKey);
                        if (parsed && typeof parsed === 'object') {
                          setBotConfigs(prev => ({
                            ...prev,
                            [bot.id]: {
                              ...(prev[bot.id] || {}),
                              ...parsed
                            }
                          }));
                        }
                      } catch {
                        setBotConfigs(prev => ({
                          ...prev,
                          [bot.id]: {
                            ...(prev[bot.id] || {}),
                            geminiApiKey: decData.apiKey
                          }
                        }));
                      }
                    }
                  }
                }
              }
            } catch {}
          }
        } catch {}
      }
    } catch (err) {
      console.error('Error in fetchAllBotKeys:', err);
    }
  };

  const handleSyncKeys = async () => {
    setSyncingKeys(true);
    setStatusMsg(null);
    try {
      const headers = await getAdminHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/system/bot-keys-sync', {
        method: 'POST',
        headers
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStatusMsg({
          type: 'success',
          text: data.message || `Successfully encrypted & synced all ${BOTS.length} active bots to Supabase!`
        });
        await checkDiagnostic();
        await fetchAllBotKeys();
      } else {
        setStatusMsg({
          type: 'error',
          text: data.message || (data.errors ? data.errors.join(', ') : 'Failed to sync to Supabase.')
        });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Error syncing keys to Supabase.' });
    } finally {
      setSyncingKeys(false);
    }
  };

  const handleCopySql = () => {
    const sql = supabaseDiagnostic?.sqlFix || `-- Run in Supabase SQL Editor:
CREATE TABLE IF NOT EXISTS public.bot_keys (
    bot_id TEXT PRIMARY KEY,
    encrypted_key TEXT NOT NULL,
    fallback_keys TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.bot_keys DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.bot_keys TO anon, authenticated, service_role;`;
    navigator.clipboard?.writeText(sql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 3000);
  };

  useEffect(() => {
    let isMounted = true;
    checkDiagnostic();

    const checkAdminKeyStatus = async () => {
      try {
        const headers = await getAdminHeaders();
        const res = await fetch('/api/system/admin-key-status', { headers });
        if (res.ok) {
          const data = await res.json();
          if (isMounted && data?.isConfigured) {
            setIsAdminKeyConfigured(true);
          }
        }
      } catch {}
    };

    checkAdminKeyStatus();
    fetchAllBotKeys();

    return () => {
      isMounted = false;
    };
  }, []);

  const saveKey = async (botId: string, customVal?: string) => {
    if (!customVal || customVal.trim() === '') {
      setStatusMsg({ type: 'error', text: 'Please fill in the configuration before saving.' });
      return;
    }

    setLoading(prev => ({ ...prev, [botId]: true }));
    try {
      setStatusMsg(null);
      const headers = await getAdminHeaders({ 'Content-Type': 'application/json' });
      const response = await fetch('/api/config/agents', {
        method: 'POST',
        headers,
        body: JSON.stringify({ botId, apiKey: customVal.trim() })
      });
      const text = await response.text();
      if (!text || text.trim().startsWith('<')) {
        throw new Error(`Unable to connect to API service (${response.status}).`);
      }
      const data = JSON.parse(text);

      if (response.ok && data.success) {
        setKeys(prev => ({ ...prev, [botId]: true }));
        setStatusMsg({
          type: 'success',
          text: data.savedToCloud
            ? `Settings for ${botId} encrypted (AES-256) and saved directly to Supabase bot_keys.`
            : `Settings for ${botId} encrypted and saved locally.`
        });
        await checkDiagnostic();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to save key.' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'An error occurred while connecting to the server.' });
    } finally {
      setLoading(prev => ({ ...prev, [botId]: false }));
    }
  };

  const removeKey = async (botId: string) => {
    setLoading(prev => ({ ...prev, [botId]: true }));
    try {
      setStatusMsg(null);
      const headers = await getAdminHeaders();
      const response = await fetch(`/api/config/agents/${botId}`, {
        method: 'DELETE',
        headers
      });
      const text = await response.text();
      if (!text || text.trim().startsWith('<')) {
        throw new Error(`Unable to connect to API service (${response.status}).`);
      }
      const data = JSON.parse(text);

      if (response.ok && data.success) {
        setKeys(prev => ({ ...prev, [botId]: false }));
        setStatusMsg({ type: 'success', text: `Keys for ${botId} removed successfully.` });
        await checkDiagnostic();
      } else {
        setStatusMsg({ type: 'error', text: data.error || 'Failed to delete key.' });
      }
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'An error occurred during deletion.' });
    } finally {
      setLoading(prev => ({ ...prev, [botId]: false }));
    }
  };

  return (
    <div className="bg-white border border-[#E2DDD3] rounded-3xl p-6 space-y-6 shadow-sm">
      <div className="border-b border-[#E2DDD3] pb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif font-bold text-xl text-[#2C2A26]">AI Sentinel Hub & Bot Controller</h2>
          <p className="text-xs text-[#5D5A53]">Monitor, verify, and configure the {BOTS.length} active automated bots running on SOUQVAB.</p>
        </div>
        <button
          onClick={handleVerifyAllBots}
          disabled={testingBots}
          className="px-3.5 py-2 bg-[#F5F2EB] hover:bg-[#EBE6DC] text-[#2C2A26] border border-[#D5CFBF] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
        >
          <Activity className={`w-3.5 h-3.5 text-emerald-700 ${testingBots ? 'animate-spin' : ''}`} />
          <span>{testingBots ? 'Testing Bots...' : `Verify All ${BOTS.length} Bots`}</span>
        </button>
      </div>

      {statusMsg && (
        <div className={`p-3 rounded-xl text-xs font-medium border ${statusMsg.type === 'success' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
          {statusMsg.text}
        </div>
      )}

      {/* Supabase bot_keys Cloud Synchronization & Diagnostics */}
      <div className="p-4 bg-[#F8F6F1] border border-[#E2DDD3] rounded-2xl space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2C2A26] text-amber-300 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-[#2C2A26]">Supabase `bot_keys` Table Storage</h3>
                {supabaseDiagnostic?.isWritable ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    {supabaseDiagnostic.allActiveBotsConfigured
                      ? `All ${BOTS.length} Active Bots Encrypted & Synced`
                      : `Cloud Sync Active (${supabaseDiagnostic.rowCount}/${BOTS.length} Bots)`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    <ShieldAlert className="w-3 h-3 text-amber-600" />
                    Checking Supabase Sync...
                  </span>
                )}
                {supabaseDiagnostic?.obsoleteBotIds && supabaseDiagnostic.obsoleteBotIds.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                    {supabaseDiagnostic.obsoleteBotIds.length} unused legacy bot(s) pending cleanup
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#787165]">
                {supabaseDiagnostic?.isWritable
                  ? 'All active bot credentials and Escrow payment settings are encrypted with AES-256 and loaded directly from Supabase.'
                  : 'Run the SQL setup below in Supabase SQL Editor if bot_keys permissions need to be initialized.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              onClick={handleSyncKeys}
              disabled={syncingKeys}
              className="px-3 py-1.5 bg-[#2C2A26] hover:bg-[#423E38] text-amber-300 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              title="Sync active bots to Supabase and remove unused legacy bots"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingKeys ? 'animate-spin' : ''}`} />
              <span>{syncingKeys ? 'Syncing & Cleaning...' : `Sync ${BOTS.length} Bots & Clean Unused`}</span>
            </button>
            <button
              onClick={() => setShowSqlDrawer(prev => !prev)}
              className="p-1.5 border border-[#D5CFBF] bg-white text-[#5D5A53] hover:text-[#2C2A26] rounded-xl text-xs"
              title="Show / Hide SQL script details"
            >
              {showSqlDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {showSqlDrawer && (
          <div className="p-3.5 bg-[#24221E] text-[#E8E2D5] rounded-xl space-y-2 border border-[#3E3A33] font-mono text-[11px]">
            <div className="flex items-center justify-between border-b border-[#3E3A33] pb-2 text-amber-300 font-sans font-bold text-xs">
              <div className="flex items-center gap-2">
                <Terminal className="w-4 h-4" />
                <span>Supabase SQL Editor Script (`bot_keys` table)</span>
              </div>
              <button
                onClick={handleCopySql}
                className="px-2 py-1 bg-[#33302A] hover:bg-[#423E38] text-amber-300 rounded text-[10px] flex items-center gap-1"
              >
                {copiedSql ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSql ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto p-2 bg-[#1C1A17] rounded text-emerald-400 leading-relaxed select-all">
{supabaseDiagnostic?.sqlFix || `CREATE TABLE IF NOT EXISTS public.bot_keys (
    bot_id TEXT PRIMARY KEY,
    encrypted_key TEXT NOT NULL,
    fallback_keys TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.bot_keys DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.bot_keys TO anon, authenticated, service_role;`}
            </pre>
          </div>
        )}
      </div>

      {/* Admin Master Key Storage (Supabase Encrypted AES-256) */}
      <div className="p-5 bg-[#FDFBF7] border border-[#E2DDD3] rounded-2xl space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#2C2A26] text-amber-300 flex items-center justify-center">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#2C2A26]">Master Admin Passcode (Supabase Encrypted AES-256)</h3>
                {isAdminKeyConfigured ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Active & Encrypted
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                    <ShieldAlert className="w-3 h-3 text-amber-600" />
                    Not Set
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8C8275]">
                Save your admin master passcode encrypted (AES-256) in Supabase to authorize administrative actions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <input
            type="password"
            placeholder="Enter new master admin passcode (min. 6 characters)"
            value={adminKeyInput}
            onChange={(e) => setAdminKeyInput(e.target.value)}
            disabled={savingAdminKey}
            className="flex-1 bg-white border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26] disabled:opacity-50"
          />
          <button
            onClick={handleSaveMasterAdminKey}
            disabled={savingAdminKey || !adminKeyInput.trim()}
            className="px-4 py-2 bg-[#2C2A26] text-amber-300 rounded-xl text-xs font-semibold hover:bg-[#423E38] transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <Save className={`w-4 h-4 ${savingAdminKey ? 'animate-spin' : ''}`} />
            <span>Save to Supabase</span>
          </button>
        </div>
      </div>

      {/* 6 Active SOUQVAB Bots Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {BOTS.map((bot) => {
          const Icon = bot.icon;
          const isActive = !!keys[bot.id];
          const health = botHealth[bot.id];
          const isOperational = health ? health.operational : isActive;
          const isLoading = !!loading[bot.id];
          const isEscrow = bot.id === 'escrow';

          return (
            <div
              key={bot.id}
              className={`p-4 border rounded-2xl space-y-3 hover:shadow-sm transition-all flex flex-col justify-between ${
                isEscrow ? 'border-amber-400 bg-amber-50/20' : 'border-[#E2DDD3] bg-white'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3 justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isActive ? 'bg-amber-100 text-amber-900' : 'bg-[#2C2A26] text-amber-300'}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold text-[#2C2A26]">{bot.name}</h3>
                        {bot.badge && (
                          <span className="px-2 py-0.5 bg-[#2C2A26] text-amber-300 rounded-full text-[9px] font-bold">
                            {bot.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={`w-2 h-2 rounded-full ${isOperational ? 'bg-emerald-500' : isActive ? 'bg-amber-500' : 'bg-red-500'}`} />
                        <p className="text-[10px] text-[#8C8275]">
                          {isOperational ? 'Active & Working' : isActive ? 'Configured (Needs Keys)' : 'Inactive'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-[#5D5A53] leading-relaxed">{bot.desc}</p>
                {health?.details && (
                  <div className={`text-[10px] px-2.5 py-1.5 rounded-lg border font-medium ${
                    health.operational
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}>
                    {health.details}
                  </div>
                )}
              </div>

              <div className="pt-2">
                {isEscrow ? (
                  <div className="space-y-2 w-full">
                    <button
                      onClick={() => setIsEscrowModalOpen(true)}
                      className="w-full py-2 bg-[#2C2A26] text-amber-300 hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border border-[#E2DDD3] shadow-sm"
                    >
                      <Settings className="w-4 h-4 text-amber-300" />
                      <span>Configure Payment & Escrow Gateways</span>
                    </button>
                    <button
                      onClick={() => setActiveBotConfigModal(bot)}
                      className="w-full py-2 bg-[#F5F2EB] text-[#2C2A26] hover:bg-[#EBE6DC] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border border-[#E2DDD3]"
                    >
                      <Sparkles className="w-4 h-4 text-amber-600" />
                      <span>Gemini AI Key Settings</span>
                    </button>
                    {isActive && (
                      <button
                        onClick={() => removeKey(bot.id)}
                        disabled={isLoading}
                        className="w-full py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-[10px] font-semibold transition-all flex items-center justify-center gap-1.5 border border-rose-200 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Deactivate & Remove Keys</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 w-full">
                    <button
                      onClick={() => setActiveBotConfigModal(bot)}
                      className="w-full py-2 bg-[#2C2A26] text-amber-300 hover:bg-[#423E38] rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 border border-[#E2DDD3] shadow-sm"
                    >
                      <Settings className="w-4 h-4 text-amber-300" />
                      <span>Configure Bot Keys</span>
                    </button>
                    {isActive && (
                      <button
                        onClick={() => removeKey(bot.id)}
                        disabled={isLoading}
                        className="w-full py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 rounded-xl text-[10px] font-semibold transition-all flex items-center justify-center gap-1.5 border border-rose-200 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>Deactivate & Remove Keys</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Escrow Guardian Bot Gateway Configuration Modal */}
      {isEscrowModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh]">
            <div className="p-5 border-b border-[#E2DDD3] flex items-center justify-between bg-[#FDFBF7] rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#2C2A26] text-amber-300 flex items-center justify-center">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#2C2A26]">Configure Escrow & Payment Gateways (AES-256)</h3>
                  <p className="text-[11px] text-[#8C8275]">Configure Attijariwafa Bank, Moroccan CMI, and PayPal credentials stored in Supabase.</p>
                </div>
              </div>
              <button
                onClick={() => setIsEscrowModalOpen(false)}
                className="p-2 hover:bg-[#F5F2EB] rounded-full text-[#8C8275] hover:text-[#2C2A26] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex border-b border-[#E2DDD3] overflow-x-auto bg-[#FAF8F5]">
              <button
                onClick={() => setActiveEscrowTab('local')}
                className={`flex-1 py-3 px-4 text-xs font-bold border-b-2 transition-all whitespace-nowrap text-center ${
                  activeEscrowTab === 'local' ? 'border-[#2C2A26] text-[#2C2A26] bg-white' : 'border-transparent text-[#8C8275] hover:text-[#2C2A26]'
                }`}
              >
                Attijariwafa Bank & CMI
              </button>
              <button
                onClick={() => setActiveEscrowTab('paypal')}
                className={`flex-1 py-3 px-4 text-xs font-bold border-b-2 transition-all whitespace-nowrap text-center ${
                  activeEscrowTab === 'paypal' ? 'border-[#2C2A26] text-[#2C2A26] bg-white' : 'border-transparent text-[#8C8275] hover:text-[#2C2A26]'
                }`}
              >
                PayPal (International)
              </button>
              <button
                onClick={() => setActiveEscrowTab('gemini')}
                className={`flex-1 py-3 px-4 text-xs font-bold border-b-2 transition-all whitespace-nowrap text-center flex items-center justify-center gap-1.5 ${
                  activeEscrowTab === 'gemini' ? 'border-[#2C2A26] text-[#2C2A26] bg-white' : 'border-transparent text-[#8C8275] hover:text-[#2C2A26]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Gemini AI Key</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-left">
              {activeEscrowTab === 'local' && (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-[11px] leading-relaxed">
                    Configure your <strong>Attijariwafa Bank</strong> account and optional <strong>CMI Morocco</strong> merchant settings for local checkout.
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block">Beneficiary Full Name</label>
                    <input
                      type="text"
                      placeholder="Enter Beneficiary Full Legal Name"
                      value={escrowConfig.localBeneficiaryName || ''}
                      onChange={(e) => setEscrowConfig(prev => ({ ...prev, localBeneficiaryName: e.target.value }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#2C2A26] block">Attijariwafa Bank RIB (24 Digits)</label>
                      <input
                        type="text"
                        placeholder="007 ..."
                        value={escrowConfig.localAttijariRib || ''}
                        onChange={(e) => setEscrowConfig(prev => ({ ...prev, localAttijariRib: e.target.value }))}
                        className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#2C2A26] block">Attijariwafa Bank SWIFT / BIC</label>
                      <input
                        type="text"
                        placeholder="BCMAMAMC"
                        value={escrowConfig.localAttijariSwift || ''}
                        onChange={(e) => setEscrowConfig(prev => ({ ...prev, localAttijariSwift: e.target.value }))}
                        className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2DDD3]">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#2C2A26] block">CMI Merchant ID (Optional)</label>
                      <input
                        type="text"
                        placeholder="CMI Client ID"
                        value={escrowConfig.cmiMerchantId || ''}
                        onChange={(e) => setEscrowConfig(prev => ({ ...prev, cmiMerchantId: e.target.value }))}
                        className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#2C2A26] block">CMI Gateway URL (Optional)</label>
                      <input
                        type="text"
                        placeholder="https://payment.cmi.co.ma/fim/est3Dgate"
                        value={escrowConfig.cmiGatewayUrl || ''}
                        onChange={(e) => setEscrowConfig(prev => ({ ...prev, cmiGatewayUrl: e.target.value }))}
                        className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block">Wire Deposit Instructions</label>
                    <textarea
                      rows={2}
                      placeholder="Include your Order ID in the transfer reference and upload receipt."
                      value={escrowConfig.localInstructions || ''}
                      onChange={(e) => setEscrowConfig(prev => ({ ...prev, localInstructions: e.target.value }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                </div>
              )}

              {activeEscrowTab === 'paypal' && (
                <div className="space-y-4">
                  <div className="p-3 bg-blue-50 text-blue-900 border border-blue-100 rounded-xl text-[11px] leading-relaxed">
                    PayPal is the default gateway for international transactions. Credentials are encrypted with AES-256 and stored in Supabase.
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block">PayPal Client ID</label>
                    <input
                      type="text"
                      placeholder="Enter PayPal Client ID"
                      value={escrowConfig.paypalClientId || ''}
                      onChange={(e) => setEscrowConfig(prev => ({ ...prev, paypalClientId: e.target.value }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block">PayPal Client Secret</label>
                    <input
                      type="password"
                      placeholder="Enter PayPal Client Secret"
                      value={escrowConfig.paypalClientSecret || ''}
                      onChange={(e) => setEscrowConfig(prev => ({ ...prev, paypalClientSecret: e.target.value }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block">PayPal Environment Mode</label>
                    <select
                      value={escrowConfig.paypalMode || 'live'}
                      onChange={(e) => setEscrowConfig(prev => ({ ...prev, paypalMode: e.target.value }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                    >
                      <option value="sandbox">Sandbox (Testing / Demo)</option>
                      <option value="live">Live (Real Transactions)</option>
                    </select>
                  </div>
                </div>
              )}

              {activeEscrowTab === 'gemini' && (
                <div className="space-y-4">
                  <div className="p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-[11px] leading-relaxed flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Gemini AI Key for Escrow Guardian Bot:</p>
                      <p className="text-[10px] opacity-90 mt-0.5">Powers intelligent dispute arbitration and automated escrow transaction checks.</p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Gemini API Key</span>
                    </label>
                    <input
                      type="password"
                      placeholder="AIzaSy..."
                      value={escrowConfig.geminiApiKey || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEscrowConfig(prev => ({ ...prev, geminiApiKey: val }));
                        setBotConfigs(prev => ({ ...prev, escrow: { ...(prev.escrow || {}), geminiApiKey: val } }));
                      }}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="p-5 border-t border-[#E2DDD3] bg-[#FDFBF7] flex items-center justify-end gap-3 rounded-b-3xl">
              <button
                onClick={() => setIsEscrowModalOpen(false)}
                className="px-4 py-2 border border-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-semibold hover:bg-[#F5F2EB] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await saveKey('escrow', JSON.stringify(escrowConfig));
                  setIsEscrowModalOpen(false);
                }}
                className="px-5 py-2.5 bg-[#2C2A26] text-amber-300 rounded-xl text-xs font-bold hover:bg-[#423E38] transition-all flex items-center gap-2 shadow"
              >
                <Save className="w-4 h-4" />
                <span>Save Gateway Keys (AES-256)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Generic Bot Configuration Modal */}
      {activeBotConfigModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-[#E2DDD3] rounded-3xl w-full max-w-lg shadow-2xl flex flex-col">
            <div className="p-5 border-b border-[#E2DDD3] flex items-center justify-between bg-[#FDFBF7] rounded-t-3xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#2C2A26] text-amber-300 flex items-center justify-center">
                  <activeBotConfigModal.icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#2C2A26]">Configure Bot: {activeBotConfigModal.name}</h3>
                  <p className="text-[11px] text-[#8C8275]">{activeBotConfigModal.desc}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveBotConfigModal(null)}
                className="p-2 hover:bg-[#F5F2EB] rounded-full text-[#8C8275] hover:text-[#2C2A26] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-left">
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>Gemini API Key</span>
                </label>
                <input
                  type="password"
                  placeholder="AIzaSy..."
                  value={botConfigs[activeBotConfigModal.id]?.geminiApiKey || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBotConfigs(prev => ({
                      ...prev,
                      [activeBotConfigModal.id]: {
                        ...(prev[activeBotConfigModal.id] || {}),
                        geminiApiKey: val
                      }
                    }));
                  }}
                  className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                />
              </div>

              {activeBotConfigModal.id === 'advisor' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1.5">
                    <Key className="w-3.5 h-3.5 text-amber-700" />
                    <span>Primary Gemini Model</span>
                  </label>
                  <select
                    value={botConfigs.advisor?.primaryModel || 'gemini-3.7-flash'}
                    onChange={(e) =>
                      setBotConfigs(prev => ({
                        ...prev,
                        advisor: { ...prev.advisor, primaryModel: e.target.value, aiModel: e.target.value }
                      }))
                    }
                    className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                  >
                    <option value="gemini-3.7-flash">gemini-3.7-flash (Recommended)</option>
                    <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Fastest)</option>
                  </select>
                </div>
              )}

              {activeBotConfigModal.id === 'security' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#2C2A26] block">Moderation & Scan Sensitivity</label>
                  <select
                    value={botConfigs.security?.scanMode || 'strict'}
                    onChange={(e) =>
                      setBotConfigs(prev => ({
                        ...prev,
                        security: { ...prev.security, scanMode: e.target.value }
                      }))
                    }
                    className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-[#2C2A26]"
                  >
                    <option value="strict">Strict (Auto-flag suspicious prices, spam & secrets)</option>
                    <option value="balanced">Balanced (Standard product moderation)</option>
                  </select>
                </div>
              )}

              {activeBotConfigModal.id === 'guard' && (
                <div className="space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#2C2A26] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={botConfigs.guard?.strictPromptFilter ?? true}
                      onChange={(e) =>
                        setBotConfigs(prev => ({
                          ...prev,
                          guard: { ...prev.guard, strictPromptFilter: e.target.checked }
                        }))
                      }
                    />
                    <span>Enable Strict XSS & Prompt-Injection Filtering</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#2C2A26] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={botConfigs.guard?.blockBotRegistrations ?? true}
                      onChange={(e) =>
                        setBotConfigs(prev => ({
                          ...prev,
                          guard: { ...prev.guard, blockBotRegistrations: e.target.checked }
                        }))
                      }
                    />
                    <span>Block Automated Bot Signups</span>
                  </label>
                </div>
              )}

              {activeBotConfigModal.id === 'fraud' && (
                <>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-700" />
                      <span>Alert & OTP Sender Email (EMAIL_USER)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="your-email@gmail.com"
                      value={botConfigs.fraud?.emailUser || ''}
                      onChange={(e) => setBotConfigs(prev => ({ ...prev, fraud: { ...prev.fraud, emailUser: e.target.value } }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#2C2A26] block flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-amber-700" />
                      <span>Gmail App Password (EMAIL_PASS)</span>
                    </label>
                    <input
                      type="password"
                      placeholder="App password"
                      value={botConfigs.fraud?.emailPass || ''}
                      onChange={(e) => setBotConfigs(prev => ({ ...prev, fraud: { ...prev.fraud, emailPass: e.target.value } }))}
                      className="w-full bg-[#FAF8F5] border border-[#E2DDD3] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#2C2A26]"
                    />
                  </div>
                </>
              )}

              {activeBotConfigModal.id === 'audit' && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#2C2A26] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={botConfigs.audit?.immutableSupabaseSync ?? true}
                    onChange={(e) =>
                      setBotConfigs(prev => ({
                        ...prev,
                        audit: { ...prev.audit, immutableSupabaseSync: e.target.checked }
                      }))
                    }
                  />
                  <span>Sync Order & Moderation Logs Immutably to Supabase `audit_logs`</span>
                </label>
              )}
            </div>

            <div className="p-5 border-t border-[#E2DDD3] bg-[#FDFBF7] flex items-center justify-end gap-3 rounded-b-3xl">
              <button
                onClick={() => setActiveBotConfigModal(null)}
                className="px-4 py-2 border border-[#E2DDD3] text-[#2C2A26] rounded-xl text-xs font-semibold hover:bg-[#F5F2EB] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const cfg = botConfigs[activeBotConfigModal.id] || { geminiApiKey: '' };
                  if (activeBotConfigModal.id === 'escrow') {
                    const mergedEscrow = {
                      ...escrowConfig,
                      geminiApiKey: cfg.geminiApiKey || escrowConfig.geminiApiKey
                    };
                    setEscrowConfig(mergedEscrow);
                    await saveKey('escrow', JSON.stringify(mergedEscrow));
                  } else {
                    await saveKey(activeBotConfigModal.id, JSON.stringify(cfg));
                  }
                  setActiveBotConfigModal(null);
                }}
                className="px-5 py-2.5 bg-[#2C2A26] text-amber-300 rounded-xl text-xs font-bold hover:bg-[#423E38] transition-all flex items-center gap-2 shadow"
              >
                <Save className="w-4 h-4" />
                <span>Save Key (AES-256)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
