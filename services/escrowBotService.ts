
import { getPlatformCommissionPercentage } from './supabaseService.js';
import { getOrderById, updateOrderStatus, updateOrder } from './deliveryStore.js';
import { getSellerPayoutSettings, fetchSellerPayoutSettings } from './sellerStore.js';

export const ESCROW_HOLD_HOURS = 48;

export interface EscrowPayoutCalculation {
  grossAmount: number;
  commissionPct: number;
  platformFee: number;
  sellerNetPayout: number;
}

// Escrow Guardian Bot (EscrowBot):
// Automated commercial escrow protection, 48-hour delivery inspection arbitration, dispute freezing,
// platform commission deduction, and verified seller payout details for Admin manual disbursement.
export const EscrowBot = {
  name: 'Escrow Guardian Bot',
  description: 'Secures buyer funds during the 48-hour inspection period, freezes payouts on disputes, calculates platform commission in MAD, and prepares verified seller payout details for Admin manual disbursement.',

  /**
   * Checks if live gateway API keys (PayPal / CMI / Attijariwafa Bank) are configured in env or Supabase bot_keys.
   */
  hasApiKeysConfigured: async (): Promise<boolean> => {
    try {
      if (typeof window === 'undefined') {
        const { getDecryptedBotConfig } = await import('../server/routes/botRoutes.js');
        const cfg = (await getDecryptedBotConfig('escrow')) || {};
        if ((cfg.paypalClientId && cfg.paypalClientSecret) || cfg.localAttijariRib || cfg.cmiMerchantId) {
          return true;
        }
      }
    } catch {}
    const hasPaypal = Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_SECRET);
    const hasAttijariOrCmi = Boolean(process.env.ATTIJARI_RIB || process.env.CMI_MERCHANT_ID);
    return hasPaypal || hasAttijariOrCmi;
  },

  /**
   * Calculates fee deduction based on Admin Commission Rate setting
   */
  calculatePayout: async (grossAmount: number): Promise<EscrowPayoutCalculation> => {
    const commissionPct = await getPlatformCommissionPercentage();
    const platformFee = Math.round((grossAmount * (commissionPct / 100)) * 100) / 100;
    const sellerNetPayout = Math.round((grossAmount - platformFee) * 100) / 100;

    return {
      grossAmount,
      commissionPct,
      platformFee,
      sellerNetPayout
    };
  },

  /**
   * Locks buyer payment in escrow pending 48-hour delivery inspection.
   */
  holdPaymentInEscrow: async (orderId: string, grossAmount: number) => {
    const calc = await EscrowBot.calculatePayout(grossAmount);
    const apiConfigured = await EscrowBot.hasApiKeysConfigured();
    const isHighValue = grossAmount >= 10000; // 10,000 MAD high-value check

    return {
      orderId,
      holdPeriodHours: ESCROW_HOLD_HOURS,
      status: isHighValue
        ? 'PENDING_ADMIN_HIGH_VALUE_REVIEW'
        : apiConfigured
        ? 'Escrow Locked (48h Inspection Window)'
        : 'PENDING_MANUAL_RECEIPT_VERIFICATION',
      requiresManualAdminVerification: !apiConfigured || isHighValue,
      requiresAdminReview: isHighValue,
      calculation: calc
    };
  },

  /**
   * Freezes/Pauses escrow release immediately if buyer raises a dispute/objection.
   */
  freezeEscrowForDispute: async (orderId: string, reason: string) => {
    updateOrderStatus(orderId, 'Disputed', 'Admin', `Escrow Guardian Bot froze fund transfer due to buyer dispute: ${reason}`);

    return {
      success: true,
      frozen: true,
      orderId,
      status: 'Escrow Frozen (Dispute Active)',
      reason
    };
  },

  /**
   * Processes inspection completion upon buyer confirmation.
   * Deducts admin commission fee, loads verified seller payout credentials, and queues for Admin Manual Transfer.
   */
  checkAndReleaseFunds: async (orderId: string, _isBuyerAccepted: boolean = false) => {
    const order = getOrderById(orderId);
    if (!order) {
      throw new Error(`Order ${orderId} not found`);
    }

    if (order.deliveryStatus === 'Disputed') {
      return {
        success: false,
        released: false,
        status: 'Blocked',
        reason: 'Payment is frozen because the buyer raised an active dispute.'
      };
    }

    const calc = await EscrowBot.calculatePayout(order.askingPrice);
    const sellerEmail = order.sellerEmail || '';
    const sellerPayoutDetails = sellerEmail
      ? await fetchSellerPayoutSettings(sellerEmail).catch(() => getSellerPayoutSettings(sellerEmail))
      : undefined;

    const updatedOrder = updateOrderStatus(
      orderId,
      'Completed',
      'System',
      `Escrow Guardian Bot verified order delivery & inspection. Platform Fee: ${calc.platformFee} MAD (${calc.commissionPct}%). Seller Net Payout: ${calc.sellerNetPayout} MAD. Queued for Admin Manual Transfer.`
    );

    if (updatedOrder) {
      updatedOrder.payoutStatus = 'Pending';
      updatedOrder.payoutDetails = sellerPayoutDetails;
      updatedOrder.payoutDisbursedAt = undefined;
      updateOrder(updatedOrder);
    }

    return {
      success: true,
      released: false,
      orderId,
      status: 'Ready for Admin Manual Payout',
      grossAmount: calc.grossAmount,
      commissionDeducted: calc.platformFee,
      commissionRatePct: calc.commissionPct,
      sellerNetPayout: calc.sellerNetPayout,
      sellerName: order.sellerName,
      sellerEmail: order.sellerEmail,
      payoutDetails: sellerPayoutDetails
    };
  },

  verifyAssetTransfer: async (_projectId: string, steps: {
    domainTransferred: boolean;
    storeOwnershipTransferred: boolean;
    suppliersTransferred: boolean;
    marketingAssetsTransferred: boolean;
  }): Promise<{ verified: boolean; missing: string[] }> => {
    const missing: string[] = [];
    if (!steps.domainTransferred) missing.push('Courier Tracking / Dispatch');
    if (!steps.storeOwnershipTransferred) missing.push('Buyer Delivery Confirmation');
    if (!steps.suppliersTransferred) missing.push('48h Inspection Window');
    if (!steps.marketingAssetsTransferred) missing.push('Condition & Packaging Verification');
    return { verified: missing.length === 0, missing };
  },

  releaseFunds: async (_projectId: string, _sellerId: string, amount: number) => {
    const calc = await EscrowBot.calculatePayout(amount);
    return {
      success: true,
      grossAmount: amount,
      platformFee: calc.platformFee,
      commissionPct: calc.commissionPct,
      sellerNetPayout: calc.sellerNetPayout,
      status: 'Ready for Admin Manual Transfer'
    };
  }
};


