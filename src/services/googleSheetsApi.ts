import type { AuthUser, SessionEntry, BillItem, UserAccount, AppNotification, PaymentRequest } from '../types'
import { formatBillingPeriod } from '../utils/calculations'


export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  error?: string
  sheetName?: string
  sheets?: string[]
  user?: AuthUser
  users?: UserAccount[]
  entries?: SessionEntry[]
  bills?: BillItem[]
  notifications?: AppNotification[]
  count?: number
  totalCount?: number
  offset?: number
  limit?: number
  hasMore?: boolean
  billId?: string
  tab?: string
  removedIds?: string[]
  data?: T
}

/**
 * Sends a POST request to Google Apps Script Web App.
 * Uses text/plain to avoid CORS preflight issues with Google Apps Script.
 */
async function callGoogleScript<T>(url: string, payload: Record<string, unknown>): Promise<ApiResponse<T>> {
  if (!url || !url.startsWith('http')) {
    throw new Error('Please configure a valid Google Apps Script Web App URL.')
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 20000)

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Google Sheets responded with HTTP status ${response.status}`)
    }

    const data = await response.json()
    return data as ApiResponse<T>
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === 'AbortError'
    const errorMsg = isAbort
      ? 'Google Sheets request timed out after 20s.'
      : err instanceof Error
        ? err.message
        : String(err)
    return {
      success: false,
      error: errorMsg,
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

export const googleSheetsApi = {
  /**
   * Tests connection to Google Apps Script Web App
   */
  async testConnection(url: string) {
    return callGoogleScript(url, { action: 'ping' })
  },

  /**
   * Authenticates user against credentials in the sheet's Users tab
   */
  async login(url: string, username: string, password: string): Promise<ApiResponse<AuthUser>> {
    return callGoogleScript<AuthUser>(url, {
      action: 'login',
      username,
      password,
    })
  },

  /**
   * Fetches entries from Google Sheets (supports pagination with limit/offset and date-range filtering, strictly excluding bills)
   */
  async fetchEntries(
    url: string,
    monthOrOptions?: string | { month?: string; limit?: number; offset?: number; startDate?: string; endDate?: string }
  ): Promise<ApiResponse<SessionEntry[]>> {
    const opts = typeof monthOrOptions === 'string' ? { month: monthOrOptions } : (monthOrOptions || {})
    const res = await callGoogleScript<SessionEntry[]>(url, {
      action: 'getEntries',
      ...opts,
    })
    if (res.success && Array.isArray(res.entries)) {
      res.entries = res.entries.filter((e) => {
        const idStr = String(e.id || '').trim().toUpperCase()
        return !idStr.startsWith('BILL-') && !idStr.startsWith('INV-')
      })
    }
    return res
  },

  /**
   * Appends a new session entry to the single 'sessions' tab in Google Sheets
   */
  async addEntry(url: string, entry: SessionEntry): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'addEntry',
      ...entry,
    })
  },

  /**
   * Updates an existing session entry in the 'sessions' tab in Google Sheets
   */
  async updateEntry(url: string, entry: SessionEntry): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'updateEntry',
      ...entry,
    })
  },

  /**
   * Fetches registered bills from the 'Bills' tab in Google Sheets (supports limit/offset pagination)
   */
  async getBills(
    url: string,
    options?: { limit?: number; offset?: number }
  ): Promise<ApiResponse<BillItem[]>> {
    const res = await callGoogleScript<BillItem[]>(url, {
      action: 'getBills',
      ...(options || {}),
    })
    if (res.success && Array.isArray(res.bills)) {
      res.bills = res.bills.map((b) => ({
        ...b,
        selectedPeriod: formatBillingPeriod(b.selectedPeriod),
      }))
    }
    return res
  },

  /**
   * Appends a new bill entry to the 'Bills' tab in Google Sheets
   */
  async addBill(url: string, bill: BillItem): Promise<ApiResponse> {
    const sanitizedBill = {
      ...bill,
      selectedPeriod: formatBillingPeriod(bill.selectedPeriod),
    }
    return callGoogleScript(url, {
      action: 'addBill',
      ...sanitizedBill,
    })
  },

  /**
   * Fetches users from the 'Users' tab in Google Sheets
   */
  async getUsers(url: string): Promise<ApiResponse<UserAccount[]>> {
    return callGoogleScript<UserAccount[]>(url, {
      action: 'getUsers',
    })
  },

  /**
   * Updates status, payment amount, date, notes, assignedTo and paymentRequest for an existing bill
   */
  async updateBill(
    url: string,
    billUpdate: {
      billId: string
      status?: string
      paidAmount?: number | string
      paidOn?: string
      notes?: string
      assignedTo?: string
      paymentRequest?: PaymentRequest | null
    }
  ): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'updateBill',
      ...billUpdate,
    })
  },

  /**
   * Fetches active notifications from Google Sheets (supports limit/offset pagination & date filtering)
   */
  async getNotifications(
    url: string,
    username?: string,
    options?: { limit?: number; offset?: number; startDate?: string; endDate?: string }
  ): Promise<ApiResponse<AppNotification[]>> {
    return callGoogleScript<AppNotification[]>(url, {
      action: 'getNotifications',
      username,
      ...(options || {}),
    })
  },

  /**
   * Appends a new notification to the 'Notifications' tab
   */
  async addNotification(url: string, notification: AppNotification): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'addNotification',
      ...notification,
    })
  },

  /**
   * Updates a notification status, message, or state ('new' | 'viewed')
   */
  async updateNotification(
    url: string,
    update: { id: string; status?: string; message?: string; state?: 'new' | 'viewed' }
  ): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'updateNotification',
      ...update,
    })
  },

  /**
   * Marks multiple notifications as 'viewed' in Google Sheets
   */
  async markNotificationsViewed(url: string, ids: string[]): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'markNotificationsViewed',
      ids,
    })
  },

  /**
   * Deletes a notification from the 'Notifications' tab
   */
  async deleteNotification(url: string, id: string): Promise<ApiResponse> {
    return callGoogleScript(url, {
      action: 'deleteNotification',
      id,
    })
  },
}

