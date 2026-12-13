
// AuditLogBot: Records all critical actions to server memory & Supabase audit_logs
export const AuditLogBot = {
  log: (action: string, details: any) => {
    const entry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      action,
      details,
      timestamp: new Date().toISOString()
    };

    if (typeof window === 'undefined') {
      import('../server/routes/admin/aiSentinelRoutes.js')
        .then(({ recordServerAuditLog }) =>
          recordServerAuditLog(
            {
              id: entry.id,
              adminUser: details?.buyerEmail || details?.actorEmail || 'AuditLogBot',
              adminRole: 'SYSTEM_BOT',
              projectId: String(details?.orderId || details?.projectId || ''),
              projectTitle: String(details?.projectTitle || action),
              action: action.toUpperCase().includes('REJECT') || action.toUpperCase().includes('BLOCK') ? 'REJECTED' : 'APPROVED',
              previousStatus: String(details?.previousStatus || 'Active'),
              newStatus: String(details?.newStatus || action),
              reason: typeof details === 'string' ? details : JSON.stringify(details),
              timestamp: entry.timestamp
            },
            details?.orderId ? 'order' : 'system'
          )
        )
        .catch(() => {});
    }

    return entry;
  }
};
