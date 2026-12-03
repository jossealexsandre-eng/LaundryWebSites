import type {
  PaymentAttemptStatus,
  PaymentEnvironment,
  PaymentStatus,
} from "@prisma/client";
import { DomainError, type AuthenticatedActor } from "@/lib/auth-guard";
import {
  computeMidtransSignature,
  computeProviderEventDedupKey,
  generateMerchantReference,
} from "@/lib/crypto";
import { isAttemptTerminal, LAUNDRY_STATUS_LABELS } from "@/lib/domain/status";
import { prisma } from "@/lib/prisma";

export interface MidtransRuntimeConfig {
  configured: boolean;
  environment: PaymentEnvironment;
  serverKey: string;
  clientKey: string;
  snapBaseUrl: string;
  coreBaseUrl: string;
}

export function getMidtransConfig(): MidtransRuntimeConfig {
  const envStr = (process.env.MIDTRANS_ENV || "sandbox").trim().toLowerCase();
  const isProd = envStr === "production";
  const environment: PaymentEnvironment = isProd ? "PRODUCTION" : "SANDBOX";
  const serverKey = isProd
    ? (process.env.MIDTRANS_PRODUCTION_SERVER_KEY || "").trim()
    : (process.env.MIDTRANS_SANDBOX_SERVER_KEY || "").trim();
  const clientKey = isProd
    ? (process.env.MIDTRANS_PRODUCTION_CLIENT_KEY || "").trim()
    : (process.env.MIDTRANS_SANDBOX_CLIENT_KEY || "").trim();

  return {
    configured: Boolean(serverKey),
    environment,
    serverKey,
    clientKey,
    snapBaseUrl: isProd
      ? "https://app.midtrans.com"
      : "https://app.sandbox.midtrans.com",
    coreBaseUrl: isProd
      ? "https://api.midtrans.com"
      : "https://api.sandbox.midtrans.com",
  };
}

export interface MidtransStatusPayload {
  order_id: string;
  transaction_id?: string;
  transaction_status: string;
  status_code?: string;
  gross_amount: string;
  currency?: string;
  payment_type?: string;
  fraud_status?: string;
  settlement_time?: string;
  transaction_time?: string;
  expiry_time?: string;
  status_message?: string;
}

export type SnapCreatorFn = (params: {
  merchantReference: string;
  grossAmount: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  finishUrl: string;
  orderNumber: string;
}) => Promise<{ token: string; redirect_url: string }>;

export type StatusFetcherFn = (
  merchantReference: string
) => Promise<MidtransStatusPayload>;

function authHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

export async function createMidtransSnapHostedCheckout(params: {
  merchantReference: string;
  grossAmount: number;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  finishUrl: string;
  orderNumber: string;
}): Promise<{ token: string; redirect_url: string }> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    throw new DomainError(
      "Pembayaran digital belum diaktifkan toko. Silakan gunakan pembayaran tunai atau hubungi gerai.",
      { status: 503, code: "MIDTRANS_NOT_CONFIGURED" }
    );
  }

  const body = {
    transaction_details: {
      order_id: params.merchantReference,
      gross_amount: Math.round(params.grossAmount),
    },
    customer_details: {
      first_name: params.customerName.slice(0, 64),
      email: params.customerEmail || undefined,
      phone: params.customerPhone,
    },
    item_details: [
      {
        id: params.orderNumber,
        price: Math.round(params.grossAmount),
        quantity: 1,
        name: `Tagihan Laundry ${params.orderNumber}`.slice(0, 50),
      },
    ],
    callbacks: {
      finish: params.finishUrl,
    },
  };

  const res = await fetch(`${cfg.snapBaseUrl}/snap/v1/transactions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: authHeader(cfg.serverKey),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
  };

  if (!res.ok || !data.token || !data.redirect_url) {
    throw new DomainError(
      data.error_messages?.join("; ") ||
        `Gagal membuat halaman pembayaran Midtrans (HTTP ${res.status}).`,
      { status: 502, code: "MIDTRANS_SNAP_ERROR" }
    );
  }

  return { token: data.token, redirect_url: data.redirect_url };
}

export async function fetchMidtransTransactionStatus(
  merchantReference: string
): Promise<MidtransStatusPayload> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    throw new DomainError("Pembayaran digital belum dikonfigurasi pada server.", {
      status: 503,
      code: "MIDTRANS_NOT_CONFIGURED",
    });
  }

  const res = await fetch(
    `${cfg.coreBaseUrl}/v2/${encodeURIComponent(merchantReference)}/status`,
    {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: authHeader(cfg.serverKey),
      },
      signal: AbortSignal.timeout(15000),
    }
  );

  const data = (await res.json().catch(() => ({}))) as MidtransStatusPayload;
  if (!res.ok || !data.transaction_status) {
    throw new DomainError(
      data.status_message ||
        `Gagal memeriksa status transaksi Midtrans (HTTP ${res.status}).`,
      { status: 502, code: "MIDTRANS_STATUS_ERROR" }
    );
  }

  return data;
}

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string | null
): {
  attemptStatus: PaymentAttemptStatus;
  orderPaymentStatus: PaymentStatus | null;
  isRefundOrAdjustment: boolean;
  label: string;
} {
  const ts = transactionStatus.toLowerCase();
  const fs = (fraudStatus || "").toLowerCase();

  if (ts === "settlement") {
    return {
      attemptStatus: "PAID",
      orderPaymentStatus: "PAID_DIGITAL",
      isRefundOrAdjustment: false,
      label: "Pembayaran digital terverifikasi",
    };
  }
  if (ts === "capture") {
    if (!fs || fs === "accept") {
      return {
        attemptStatus: "PAID",
        orderPaymentStatus: "PAID_DIGITAL",
        isRefundOrAdjustment: false,
        label: "Pembayaran kartu terverifikasi",
      };
    }
    if (fs === "challenge") {
      return {
        attemptStatus: "PENDING",
        orderPaymentStatus: "DIGITAL_PENDING",
        isRefundOrAdjustment: false,
        label: "Menunggu verifikasi keamanan transaksi kartu",
      };
    }
    return {
      attemptStatus: "DENIED",
      orderPaymentStatus: "FAILED_OR_EXPIRED",
      isRefundOrAdjustment: false,
      label: "Pembayaran kartu ditolak pemeriksaan fraud",
    };
  }
  if (ts === "pending") {
    return {
      attemptStatus: "PENDING",
      orderPaymentStatus: "DIGITAL_PENDING",
      isRefundOrAdjustment: false,
      label: "Menunggu penyelesaian pembayaran",
    };
  }
  if (ts === "deny") {
    return {
      attemptStatus: "DENIED",
      orderPaymentStatus: "FAILED_OR_EXPIRED",
      isRefundOrAdjustment: false,
      label: "Pembayaran ditolak penyedia",
    };
  }
  if (ts === "cancel") {
    return {
      attemptStatus: "CANCELLED",
      orderPaymentStatus: "FAILED_OR_EXPIRED",
      isRefundOrAdjustment: false,
      label: "Pembayaran dibatalkan",
    };
  }
  if (ts === "expire") {
    return {
      attemptStatus: "EXPIRED",
      orderPaymentStatus: "FAILED_OR_EXPIRED",
      isRefundOrAdjustment: false,
      label: "Tautan pembayaran kedaluwarsa",
    };
  }
  if (
    ts === "refund" ||
    ts === "partial_refund" ||
    ts === "chargeback" ||
    ts === "partial_chargeback"
  ) {
    return {
      attemptStatus: "PAID",
      orderPaymentStatus: "REFUNDED_OR_ADJUSTED",
      isRefundOrAdjustment: true,
      label: "Terdapat refund/reversal dari penyedia pembayaran",
    };
  }

  return {
    attemptStatus: "UNCERTAIN",
    orderPaymentStatus: "DIGITAL_PENDING",
    isRefundOrAdjustment: false,
    label: "Status pembayaran menunggu pemeriksaan",
  };
}

/**
 * Initiates or resumes the single active Midtrans Snap checkout attempt for an order.
 * Prevents duplicate active attempts on double-clicks / reloads via `activeLockKey`.
 */
export async function initiateOrResumeDigitalCheckout(params: {
  orderId: string;
  actor: AuthenticatedActor;
  snapCreator?: SnapCreatorFn;
  statusFetcher?: StatusFetcherFn;
}) {
  const cfg = getMidtransConfig();
  const snapCreator = params.snapCreator ?? createMidtransSnapHostedCheckout;
  const statusFetcher = params.statusFetcher ?? fetchMidtransTransactionStatus;

  if (!params.snapCreator && !cfg.configured) {
    throw new DomainError(
      "Pembayaran digital belum diaktifkan toko. Hubungi gerai atau gunakan tunai.",
      { status: 503, code: "MIDTRANS_NOT_CONFIGURED" }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id: params.orderId },
    include: {
      paymentAttempts: {
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!order) {
    throw new DomainError("Pesanan tidak ditemukan.", { status: 404 });
  }

  if (params.actor.role !== "ADMIN" && order.customerId !== params.actor.id) {
    throw new DomainError("Anda tidak berwenang membayar pesanan ini.", {
      status: 403,
    });
  }

  if (order.paymentMethod !== "DIGITAL") {
    throw new DomainError(
      "Pesanan ini menggunakan metode pembayaran tunai, bukan pembayaran digital.",
      { status: 400 }
    );
  }

  if (order.approvedQuoteVersion == null || order.finalTotal == null) {
    throw new DomainError(
      "Tagihan final harus disetujui terlebih dahulu sebelum pembayaran digital dibuat.",
      { status: 400 }
    );
  }

  if (order.paymentStatus === "PAID_DIGITAL") {
    throw new DomainError("Tagihan pesanan ini sudah lunas.", { status: 400 });
  }

  if (order.laundryStatus !== "APPROVED") {
    throw new DomainError(
      `Pembayaran digital tidak tersedia pada status "${LAUNDRY_STATUS_LABELS[order.laundryStatus]}".`,
      { status: 400 }
    );
  }

  // Check if an active non-terminal attempt already exists
  const activeAttempt = order.paymentAttempts.find((a) => a.activeLockKey === order.id);
  if (activeAttempt) {
    // If previous creation dropped after sending request (UNCERTAIN or missing redirectUrl), reconcile first!
    if (!activeAttempt.redirectUrl || activeAttempt.status === "UNCERTAIN") {
      try {
        const reconciled = await reconcileMidtransAttempt({
          merchantReference: activeAttempt.merchantReference,
          source: "MANUAL_SYNC",
          statusFetcher,
        });
        if (!isAttemptTerminal(reconciled.attempt.status)) {
          return {
            resumed: true,
            attempt: reconciled.attempt,
            orderPaymentStatus: reconciled.orderPaymentStatus,
          };
        }
        // If reconciliation revealed it became terminal (e.g. EXPIRED/CANCELLED), fall through to create new attempt!
      } catch {
        // Still uncertain: preserve same bill & tell client to check status
        return {
          resumed: true,
          attempt: activeAttempt,
          orderPaymentStatus: order.paymentStatus,
          uncertain: true,
        };
      }
    } else {
      // Resume existing active attempt (handles double clicks, reloads, closed checkout!)
      return {
        resumed: true,
        attempt: activeAttempt,
        orderPaymentStatus: order.paymentStatus,
      };
    }
  }

  // Persist merchantReference BEFORE calling Midtrans Snap API
  const attemptNumber = order.paymentAttempts.length + 1;
  const merchantReference = generateMerchantReference(
    order.orderNumber,
    attemptNumber
  );

  let createdAttempt;
  try {
    createdAttempt = await prisma.paymentAttempt.create({
      data: {
        orderId: order.id,
        quoteVersion: order.approvedQuoteVersion,
        provider: "MIDTRANS",
        environment: cfg.environment,
        merchantReference,
        grossAmount: order.finalTotal,
        currency: "IDR",
        status: "INITIATED",
        activeLockKey: order.id,
        createdByUserId: params.actor.id,
      },
    });
  } catch {
    // Concurrent click beat us to the DB-level activeLockKey unique constraint — load & return that attempt!
    const existing = await prisma.paymentAttempt.findFirst({
      where: { orderId: order.id, activeLockKey: order.id },
    });
    if (existing) {
      return {
        resumed: true,
        attempt: existing,
        orderPaymentStatus: order.paymentStatus,
      };
    }
    throw new DomainError(
      "Percobaan pembayaran lain sedang diproses. Muat ulang halaman lalu coba lagi.",
      { status: 409 }
    );
  }

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BETTER_AUTH_URL ||
    "http://localhost:3000";
  const finishUrl =
    params.actor.role === "ADMIN" && !order.customerId
      ? `${appUrl}/admin/pesanan/${order.id}?payment=return`
      : `${appUrl}/akun/pesanan/${order.id}?payment=return`;

  try {
    const snapRes = await snapCreator({
      merchantReference,
      grossAmount: order.finalTotal,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      finishUrl,
      orderNumber: order.orderNumber,
    });

    const updatedAttempt = await prisma.$transaction(async (tx) => {
      const att = await tx.paymentAttempt.update({
        where: { id: createdAttempt.id },
        data: {
          snapToken: snapRes.token,
          redirectUrl: snapRes.redirect_url,
          status: "PENDING",
        },
      });
      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: "DIGITAL_PENDING" },
      });
      await tx.auditLog.create({
        data: {
          actorUserId: params.actor.id,
          actorEmail: params.actor.email,
          actorRole: params.actor.role,
          action: "PAYMENT_CHECKOUT_CREATED",
          entityType: "PaymentAttempt",
          entityId: att.id,
          summary: `Membuat tautan pembayaran Midtrans ${merchantReference} sebesar Rp${order.finalTotal}`,
        },
      });
      return att;
    });

    return {
      resumed: false,
      attempt: updatedAttempt,
      orderPaymentStatus: "DIGITAL_PENDING" as PaymentStatus,
    };
  } catch (err) {
    // Request may have reached provider before network dropped -> mark UNCERTAIN and keep lock for reconciliation
    await prisma.paymentAttempt.update({
      where: { id: createdAttempt.id },
      data: {
        status: "UNCERTAIN",
        rawLastResponseJson: JSON.stringify({
          error: err instanceof Error ? err.message : "Unknown Snap error",
        }),
      },
    });
    throw new DomainError(
      "Koneksi ke halaman pembayaran terputus. Tekan 'Periksa status' untuk memastikan status transaksi sebelum membuat tautan baru.",
      {
        status: 502,
        code: "CHECKOUT_UNCERTAIN",
        details: { merchantReference },
      }
    );
  }
}

/**
 * Verifies authoritative transaction status from Midtrans Get Transaction Status API
 * and applies state updates idempotently inside a transaction.
 */
export async function reconcileMidtransAttempt(params: {
  merchantReference: string;
  source: "WEBHOOK" | "MANUAL_SYNC";
  webhookPayload?: {
    order_id?: string;
    status_code?: string;
    gross_amount?: string;
    signature_key?: string;
    transaction_status?: string;
    transaction_id?: string;
  };
  statusFetcher?: StatusFetcherFn;
  expectedEnvironment?: PaymentEnvironment;
  skipSignatureCheck?: boolean;
}) {
  const cfg = getMidtransConfig();
  const statusFetcher = params.statusFetcher ?? fetchMidtransTransactionStatus;
  const currentEnv = params.expectedEnvironment ?? cfg.environment;

  const attempt = await prisma.paymentAttempt.findUnique({
    where: { merchantReference: params.merchantReference },
    include: { order: true },
  });

  if (!attempt) {
    throw new DomainError("Referensi pembayaran tidak ditemukan.", {
      status: 404,
      code: "ATTEMPT_NOT_FOUND",
    });
  }

  // Verify webhook signature if webhook came in with live server key
  if (
    params.source === "WEBHOOK" &&
    !params.skipSignatureCheck &&
    cfg.serverKey &&
    params.webhookPayload?.signature_key
  ) {
    const expectedSig = computeMidtransSignature({
      orderId: params.webhookPayload.order_id || params.merchantReference,
      statusCode: params.webhookPayload.status_code || "",
      grossAmount: params.webhookPayload.gross_amount || "",
      serverKey: cfg.serverKey,
    });
    if (
      expectedSig.toLowerCase() !==
      params.webhookPayload.signature_key.toLowerCase()
    ) {
      await prisma.paymentProviderEvent.create({
        data: {
          paymentAttemptId: attempt.id,
          merchantReference: attempt.merchantReference,
          dedupKey: computeProviderEventDedupKey({
            merchantReference: attempt.merchantReference,
            providerTransactionId: params.webhookPayload.transaction_id,
            providerStatus: `BAD_SIG_${Date.now()}`,
            statusCode: params.webhookPayload.status_code,
            grossAmountRaw: params.webhookPayload.gross_amount,
          }),
          source: params.source,
          providerStatus: params.webhookPayload.transaction_status || "unknown",
          grossAmountRaw: params.webhookPayload.gross_amount,
          verifiedWithProviderApi: false,
          processingOutcome: "REJECTED_ENV_OR_SIGNATURE",
          payloadJson: JSON.stringify(params.webhookPayload),
        },
      });
      throw new DomainError("Tanda tangan notifikasi Midtrans tidak valid.", {
        status: 401,
        code: "INVALID_SIGNATURE",
      });
    }
  }

  // Environment match check
  if (attempt.environment !== currentEnv) {
    throw new DomainError(
      `Ketidakcocokan lingkungan pembayaran (tercatat ${attempt.environment}, aktif ${currentEnv}).`,
      { status: 400, code: "ENV_MISMATCH" }
    );
  }

  // ALWAYS query authoritative Midtrans Get Transaction Status API from server!
  const authoritative = await statusFetcher(attempt.merchantReference);

  const dedupKey = computeProviderEventDedupKey({
    merchantReference: authoritative.order_id || attempt.merchantReference,
    providerTransactionId: authoritative.transaction_id,
    providerStatus: authoritative.transaction_status,
    statusCode: authoritative.status_code,
    grossAmountRaw: authoritative.gross_amount,
    settlementTime:
      authoritative.settlement_time || authoritative.transaction_time,
  });

  // Check duplicate event
  const existingEvent = await prisma.paymentProviderEvent.findUnique({
    where: { dedupKey },
  });
  if (existingEvent) {
    return {
      outcome: "IGNORED_DUPLICATE" as const,
      attempt,
      orderPaymentStatus: attempt.order.paymentStatus,
    };
  }

  // Validate reference, currency, and gross_amount strictly!
  const refMatches = authoritative.order_id === attempt.merchantReference;
  const currencyMatches =
    !authoritative.currency ||
    authoritative.currency.toUpperCase() === attempt.currency.toUpperCase();
  const numericAmount = Number(authoritative.gross_amount);
  const amountMatches =
    Number.isFinite(numericAmount) &&
    Math.round(numericAmount) === attempt.grossAmount;

  if (!refMatches || !currencyMatches || !amountMatches) {
    await prisma.paymentProviderEvent.create({
      data: {
        paymentAttemptId: attempt.id,
        merchantReference: attempt.merchantReference,
        dedupKey,
        source: params.source,
        providerStatus: authoritative.transaction_status,
        fraudStatus: authoritative.fraud_status,
        grossAmountRaw: authoritative.gross_amount,
        currency: authoritative.currency,
        verifiedWithProviderApi: true,
        processingOutcome: "REJECTED_AMOUNT_MISMATCH",
        payloadJson: JSON.stringify(authoritative),
      },
    });
    return {
      outcome: "REJECTED_AMOUNT_MISMATCH" as const,
      attempt,
      orderPaymentStatus: attempt.order.paymentStatus,
    };
  }

  const mapped = mapMidtransStatus(
    authoritative.transaction_status,
    authoritative.fraud_status
  );

  return prisma.$transaction(async (tx) => {
    const freshAttempt = await tx.paymentAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
      include: { order: true },
    });

    // Guard against regression or duplicate settlement!
    const alreadyPaid =
      freshAttempt.status === "PAID" ||
      freshAttempt.order.paymentStatus === "PAID_DIGITAL";

    if (alreadyPaid && !mapped.isRefundOrAdjustment) {
      await tx.paymentProviderEvent.create({
        data: {
          paymentAttemptId: freshAttempt.id,
          merchantReference: freshAttempt.merchantReference,
          dedupKey,
          source: params.source,
          providerStatus: authoritative.transaction_status,
          fraudStatus: authoritative.fraud_status,
          grossAmountRaw: authoritative.gross_amount,
          currency: authoritative.currency,
          verifiedWithProviderApi: true,
          processingOutcome: "IGNORED_REGRESSION",
          payloadJson: JSON.stringify(authoritative),
        },
      });
      return {
        outcome: "IGNORED_REGRESSION" as const,
        attempt: freshAttempt,
        orderPaymentStatus: freshAttempt.order.paymentStatus,
      };
    }

    const terminal = isAttemptTerminal(mapped.attemptStatus);
    const paidAtValue =
      mapped.attemptStatus === "PAID" && !freshAttempt.paidAt
        ? authoritative.settlement_time
          ? new Date(authoritative.settlement_time.replace(" ", "T") + "+07:00")
          : new Date()
        : freshAttempt.paidAt;

    const updatedAttempt = await tx.paymentAttempt.update({
      where: { id: freshAttempt.id },
      data: {
        status: mapped.attemptStatus,
        providerTransactionId:
          authoritative.transaction_id || freshAttempt.providerTransactionId,
        paymentType: authoritative.payment_type || freshAttempt.paymentType,
        fraudStatus: authoritative.fraud_status || freshAttempt.fraudStatus,
        rawLastResponseJson: JSON.stringify(authoritative),
        activeLockKey: terminal ? null : freshAttempt.orderId,
        paidAt:
          paidAtValue && !Number.isNaN(paidAtValue.getTime())
            ? paidAtValue
            : mapped.attemptStatus === "PAID"
              ? new Date()
              : null,
      },
    });

    let nextOrderPaymentStatus = freshAttempt.order.paymentStatus;
    if (mapped.orderPaymentStatus && !alreadyPaid) {
      nextOrderPaymentStatus = mapped.orderPaymentStatus;
      await tx.order.update({
        where: { id: freshAttempt.orderId },
        data: {
          paymentStatus: nextOrderPaymentStatus,
        },
      });

      if (nextOrderPaymentStatus === "PAID_DIGITAL") {
        await tx.orderStatusEvent.create({
          data: {
            orderId: freshAttempt.orderId,
            fromLaundryStatus: freshAttempt.order.laundryStatus,
            toLaundryStatus: freshAttempt.order.laundryStatus,
            fromPaymentStatus: freshAttempt.order.paymentStatus,
            toPaymentStatus: "PAID_DIGITAL",
            publicMessage: `Pembayaran digital Rp${freshAttempt.grossAmount.toLocaleString("id-ID")} terverifikasi (${authoritative.payment_type || "Midtrans"}). Pesanan siap masuk antrean cuci.`,
            actorName: "Sistem Midtrans",
          },
        });
      }
    } else if (mapped.isRefundOrAdjustment) {
      nextOrderPaymentStatus = "REFUNDED_OR_ADJUSTED";
      await tx.order.update({
        where: { id: freshAttempt.orderId },
        data: { paymentStatus: "REFUNDED_OR_ADJUSTED" },
      });
    }

    await tx.paymentProviderEvent.create({
      data: {
        paymentAttemptId: freshAttempt.id,
        merchantReference: freshAttempt.merchantReference,
        dedupKey,
        source: params.source,
        providerStatus: authoritative.transaction_status,
        fraudStatus: authoritative.fraud_status,
        grossAmountRaw: authoritative.gross_amount,
        currency: authoritative.currency,
        verifiedWithProviderApi: true,
        processingOutcome: "APPLIED",
        payloadJson: JSON.stringify(authoritative),
      },
    });

    return {
      outcome: "APPLIED" as const,
      attempt: updatedAttempt,
      orderPaymentStatus: nextOrderPaymentStatus,
    };
  });
}
