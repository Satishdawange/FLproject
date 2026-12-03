import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import {
  CalendarDays,
  CalendarRange,
  Clock,
  Download,
  FileText,
  IndianRupee,
  Layers,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  TableProperties,
  Upload,
  ShieldCheck,
  Eye,
  SlidersHorizontal,
  X,
  FileSpreadsheet,
  Menu,
  BarChart3,
  Receipt,
  Percent,
  Bell,
  Pencil,
  Info,
  Code2,
} from 'lucide-react'

import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

import './App.css'
import type { AuthUser, SessionEntry, SheetConfig, SheetItem, BillItem, UserAccount, AppNotification, PaymentRequest, BillPaymentStatus } from './types'

import {
  formatMinutes,
  formatRupees,
  formatBillingPeriod,
  groupSessionsByDay,
  groupSessionsByWeek,
  groupSessionsByMonth,
} from './utils/calculations'
import {
  getAvailableSheets,
  getDefaultSheetUrl,
  loadSheetEntriesCache,
  saveSheetEntriesCache,
  loadSheetBillsCache,
  saveSheetBillsCache,
  loadSheetUsersCache,
  saveSheetUsersCache,
  loadSheetNotificationsCache,
  saveSheetNotificationsCache,
  DEFAULT_SHEET_USERS,
  addCustomSheetUrl,
  removeCustomSheetUrl,
  cacheSheetName,
} from './utils/sheetManager'
import { notificationService } from './utils/notificationService'
import { googleSheetsApi } from './services/googleSheetsApi'
import { LoginModal } from './components/LoginModal'
import { GoogleSheetsModal } from './components/GoogleSheetsModal'
import { AddEntryModal } from './components/AddEntryModal'
import { ChallanModal } from './components/ChallanModal'
import {
  AboutAppModal,
  DeveloperInfoModal,
  InstallAppModal,
  type BeforeInstallPromptEvent,
} from './components/InfoModals'
import { Capacitor } from '@capacitor/core'
import { DailyBreakdownView } from './components/DailyBreakdownView'
import { WeeklyBreakdownView } from './components/WeeklyBreakdownView'
import { MonthlyBreakdownView } from './components/MonthlyBreakdownView'
import { AnalyticsView } from './components/AnalyticsView'
import { BillsView } from './components/BillsView'
import { NotificationDrawer } from './components/NotificationDrawer'
import { BillDetailModal } from './components/BillDetailModal'



export default function App() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])

  // Persistent Authentication (persists across sessions until logout, cache clear, or password change)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem('fl_auth_user') || sessionStorage.getItem('fl_auth_user')
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })

  const isAdmin = currentUser?.role === 'admin'

  // Multi-Sheet State
  const [availableSheets, setAvailableSheets] = useState<SheetItem[]>(() => getAvailableSheets())

  const [activeSheetUrl, setActiveSheetUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('fl_active_sheet_url')
      const sheets = getAvailableSheets()
      if (saved && sheets.some((s) => s.url === saved)) {
        return saved
      }
    } catch {
      // ignore
    }
    return getDefaultSheetUrl()
  })

  // Google Sheets Config
  const [sheetConfig, setSheetConfig] = useState<SheetConfig>(() => {
    const initialUrl = getDefaultSheetUrl()
    try {
      const savedUrl = localStorage.getItem('fl_active_sheet_url')
      const sheets = getAvailableSheets()
      const targetUrl = savedUrl && sheets.some((s) => s.url === savedUrl) ? savedUrl : initialUrl
      const activeSheetObj = sheets.find((s) => s.url === targetUrl)
      return {
        webAppUrl: targetUrl,
        sheetName: activeSheetObj?.name || 'Google Sheet',
        isConnected: Boolean(targetUrl),
      }
    } catch {
      return { webAppUrl: initialUrl, isConnected: Boolean(initialUrl) }
    }
  })

  // Session entries loaded from active sheet cache
  const [entries, setEntries] = useState<SessionEntry[]>(() => {
    const initialUrl = getDefaultSheetUrl()
    try {
      const savedUrl = localStorage.getItem('fl_active_sheet_url') || initialUrl
      return loadSheetEntriesCache(savedUrl)
    } catch {
      return []
    }
  })

  // Bills loaded from active sheet cache (with sanitization for stale dummy requests)
  const [bills, setBills] = useState<BillItem[]>(() => {
    const initialUrl = getDefaultSheetUrl()
    try {
      const savedUrl = localStorage.getItem('fl_active_sheet_url') || initialUrl
      const raw = loadSheetBillsCache(savedUrl)
      return (raw || []).map((b) => {
        if (
          b.paymentRequest &&
          ((b.paymentRequest.id?.startsWith('req-') && !b.paymentRequest.description) ||
            (b.paymentRequest.status === 'pending' && !b.paymentRequest.description?.trim()))
        ) {
          const { paymentRequest: _rem, ...clean } = b
          return clean as BillItem
        }
        return b
      })
    } catch {
      return []
    }
  })

  // Users loaded from active sheet cache
  const [availableUsers, setAvailableUsers] = useState<UserAccount[]>(() => {
    const initialUrl = getDefaultSheetUrl()
    try {
      const savedUrl = localStorage.getItem('fl_active_sheet_url') || initialUrl
      return loadSheetUsersCache(savedUrl)
    } catch {
      return DEFAULT_SHEET_USERS
    }
  })

  // Customer bill matching helper
  const isAssignedToCurrentCustomer = useCallback((bill: BillItem, user: AuthUser | null) => {
    if (!user || !bill.assignedTo) return false
    const assigned = bill.assignedTo.trim().toLowerCase()
    const u = (user.username || '').trim().toLowerCase()
    const n = (user.name || '').trim().toLowerCase()
    const fn = (user.fullName || '').trim().toLowerCase()
    return Boolean(assigned === u || (n && assigned === n) || (fn && assigned === fn))
  }, [])

  // Dynamic counts for customer-assigned bills & invoices
  const myAssignedBillsCount = useMemo(() => {
    return bills.filter((b) => isAssignedToCurrentCustomer(b, currentUser)).length
  }, [bills, currentUser, isAssignedToCurrentCustomer])

  const myAssignedInvoicesCount = useMemo(() => {
    return bills.filter(
      (b) =>
        isAssignedToCurrentCustomer(b, currentUser) &&
        (b.status === 'Half Paid' || b.status === 'Fully Paid')
    ).length
  }, [bills, currentUser, isAssignedToCurrentCustomer])

  // View & UI Navigation (by default show analytics dashboard every time for customer)
  const [activeView, setActiveView] = useState<
    'ledger' | 'daily' | 'weekly' | 'monthly' | 'analytics' | 'bills' | 'my-bills' | 'my-invoices'
  >(() => {
    try {
      const saved = localStorage.getItem('fl_auth_user') || sessionStorage.getItem('fl_auth_user')
      if (saved) {
        const u = JSON.parse(saved)
        if (u && u.role !== 'admin') {
          return 'analytics'
        }
      }
    } catch {
      // ignore
    }
    return 'ledger'
  })
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [period, setPeriod] = useState<'All time' | 'Today' | 'This week' | 'This month' | 'Custom'>('This week')
  // Client filter states
  const [selectedClient, setSelectedClient] = useState('All clients')
  const [isClientSearchMode, setIsClientSearchMode] = useState(false)
  const [clientSearchText, setClientSearchText] = useState('')

  // Project filter states
  const [selectedProject, setSelectedProject] = useState('All projects')
  const [isProjectSearchMode, setIsProjectSearchMode] = useState(false)
  const [projectSearchText, setProjectSearchText] = useState('')

  const [searchQuery, setSearchQuery] = useState('')
  const [customStartDate, setCustomStartDate] = useState(today)
  const [customEndDate, setCustomEndDate] = useState(today)

  const handleClientSelectChange = (val: string) => {
    if (val === '__search__') {
      setIsClientSearchMode(true)
      setClientSearchText('')
    } else {
      setIsClientSearchMode(false)
      setSelectedClient(val)
      setClientSearchText('')
    }
  }

  const handleResetClientSearch = () => {
    setIsClientSearchMode(false)
    setSelectedClient('All clients')
    setClientSearchText('')
  }

  const handleProjectSelectChange = (val: string) => {
    if (val === '__search__') {
      setIsProjectSearchMode(true)
      setProjectSearchText('')
    } else {
      setIsProjectSearchMode(false)
      setSelectedProject(val)
      setProjectSearchText('')
    }
  }

  const handleResetProjectSearch = () => {
    setIsProjectSearchMode(false)
    setSelectedProject('All projects')
    setProjectSearchText('')
  }

  // Modals
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingEntry, setEditingEntry] = useState<SessionEntry | null>(null)
  const [showSheetModal, setShowSheetModal] = useState(false)
  const [showCreateBillModal, setShowCreateBillModal] = useState(false)
  const [showAboutModal, setShowAboutModal] = useState(false)
  const [showDeveloperModal, setShowDeveloperModal] = useState(false)
  const [showInstallModal, setShowInstallModal] = useState(false)
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)

  const isWebBrowserOnly = useMemo(() => {
    if (Capacitor.isNativePlatform()) return false
    const isStandaloneDisplay =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches ||
        Boolean((window.navigator as { standalone?: boolean }).standalone))
    return !isStandaloneDisplay
  }, [])

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent)
    }
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
  }, [])

  // Export Menu Popover State
  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false)
      }
    }
    if (showExportMenu) {
      document.addEventListener('mousedown', handleOutsideClick)
      return () => document.removeEventListener('mousedown', handleOutsideClick)
    }
  }, [showExportMenu])


  // Async Status & 10-Record Pagination
  const PAGE_SIZE = 10
  const [syncing, setSyncing] = useState(false)
  const [syncStatus, setSyncStatus] = useState<string | null>(null)
  const [entriesPage, setEntriesPage] = useState(1)
  const [entriesTotalCount, setEntriesTotalCount] = useState(0)
  const [entriesHasMore, setEntriesHasMore] = useState(false)
  const [loadingEntriesPage, setLoadingEntriesPage] = useState(false)
  const [billsPage, setBillsPage] = useState(1)
  const [billsTotalCount, setBillsTotalCount] = useState(0)
  const [billsHasMore, setBillsHasMore] = useState(false)
  const [loadingBillsPage, setLoadingBillsPage] = useState(false)
  const [savingEntry, setSavingEntry] = useState(false)

  // Notifications & Payment Request Drawer State
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    const initialUrl = getDefaultSheetUrl()
    try {
      const savedUrl = localStorage.getItem('fl_active_sheet_url') || initialUrl
      return loadSheetNotificationsCache(savedUrl)
    } catch {
      return []
    }
  })
  const [showNotificationDrawer, setShowNotificationDrawer] = useState(false)
  const [selectedBillIdToOpen, setSelectedBillIdToOpen] = useState<string | null>(null)
  const [activeModalBill, setActiveModalBill] = useState<BillItem | null>(null)

  // Save entries to localStorage cache for a specific sheet URL
  const saveEntriesCache = (newEntries: SessionEntry[], urlToUse = activeSheetUrl) => {
    const pureEntries = (newEntries || []).filter((e) => {
      const idUpper = String(e?.id || '').toUpperCase()
      return !idUpper.startsWith('BILL-') && !idUpper.startsWith('INV-')
    })
    setEntries(pureEntries)
    saveSheetEntriesCache(urlToUse, pureEntries)
  }

  // Save bills to localStorage cache for a specific sheet URL
  const saveBillsCache = (newBills: BillItem[], urlToUse = activeSheetUrl) => {
    const cleaned = (newBills || []).map((b) => {
      if (
        b.paymentRequest &&
        ((b.paymentRequest.id?.startsWith('req-') && !b.paymentRequest.description) ||
          (b.paymentRequest.status === 'pending' && !b.paymentRequest.description?.trim()))
      ) {
        const { paymentRequest: _rem, ...clean } = b
        return clean as BillItem
      }
      return b
    })
    setBills(cleaned)
    saveSheetBillsCache(urlToUse, cleaned)
  }

  // Save notifications to localStorage cache for a specific sheet URL
  const saveNotificationsCache = (newNotifs: AppNotification[], urlToUse = activeSheetUrl) => {
    setNotifications(newNotifs)
    saveSheetNotificationsCache(urlToUse, newNotifs)
  }

  // Handle Sheet Config Save
  const handleSaveSheetConfig = (newConfig: SheetConfig) => {
    setSheetConfig(newConfig)
    localStorage.setItem('fl_sheet_config', JSON.stringify(newConfig))
    if (newConfig.webAppUrl && newConfig.webAppUrl !== activeSheetUrl) {
      setActiveSheetUrl(newConfig.webAppUrl)
      localStorage.setItem('fl_active_sheet_url', newConfig.webAppUrl)
    }
  }

  // Sync / Fetch data from Google Sheets (defaults to activeSheetUrl)
  const syncInFlightRef = useRef(false)
  const handleSyncWithGoogleSheets = useCallback(
    async (targetUrl = activeSheetUrl) => {
      if (!targetUrl || syncInFlightRef.current) return
      syncInFlightRef.current = true
      setSyncing(true)
      setSyncStatus('Fetching records & bills from Google Sheet...')

      try {
        // Fetch connection ping, first 10 entries, first 10 bills, registered users, and first 10 notifications concurrently
        const [pingRes, res, billsRes, usersRes, notifsRes] = await Promise.all([
          googleSheetsApi.testConnection(targetUrl).catch(() => null),
          googleSheetsApi.fetchEntries(targetUrl, { limit: PAGE_SIZE, offset: 0 }),
          googleSheetsApi.getBills(targetUrl, { limit: PAGE_SIZE, offset: 0 }).catch(() => ({ success: false, bills: [] })),
          googleSheetsApi.getUsers(targetUrl).catch(() => ({ success: false, users: [] })),
          googleSheetsApi.getNotifications(targetUrl, undefined, { limit: PAGE_SIZE, offset: 0 }).catch(() => ({ success: false, notifications: [] })),
        ])

        const liveTitle = pingRes?.sheetName || res.sheetName
        if (liveTitle) {
          cacheSheetName(targetUrl, liveTitle)
          setAvailableSheets(getAvailableSheets())
        }

        if (usersRes && usersRes.success && Array.isArray(usersRes.users) && usersRes.users.length > 0) {
          setAvailableUsers(usersRes.users)
          saveSheetUsersCache(targetUrl, usersRes.users)
        }

        if (notifsRes && notifsRes.success && Array.isArray(notifsRes.notifications)) {
          saveNotificationsCache(notifsRes.notifications, targetUrl)
        }

        if (res.success && Array.isArray(res.entries)) {
          saveEntriesCache(res.entries, targetUrl)
          setEntriesPage(1)
          setEntriesTotalCount(res.totalCount ?? res.entries.length)
          setEntriesHasMore(Boolean(res.hasMore))

          if (billsRes && billsRes.success && Array.isArray(billsRes.bills)) {
            saveBillsCache(billsRes.bills, targetUrl)
            setBillsPage(1)
            setBillsTotalCount((billsRes as { totalCount?: number }).totalCount ?? billsRes.bills.length)
            setBillsHasMore(Boolean((billsRes as { hasMore?: boolean }).hasMore))
          }

          const updatedConfig: SheetConfig = {
            webAppUrl: targetUrl,
            sheetName: liveTitle || sheetConfig.sheetName,
            isConnected: true,
            lastSyncedAt: new Date().toISOString(),
          }
          setSheetConfig(updatedConfig)
          localStorage.setItem('fl_sheet_config', JSON.stringify(updatedConfig))
          const label = liveTitle || 'Google Sheet'
          const totalEntries = res.totalCount ?? res.entries.length
          const billsCount = billsRes && Array.isArray(billsRes.bills) ? billsRes.bills.length : bills.length
          const totalBills = (billsRes as { totalCount?: number })?.totalCount ?? billsCount
          if (res.entries.length === 0 && pingRes?.sheets && pingRes.sheets.some((s: string) => s.trim().toLowerCase() === 'sessions' || /^[0-9]{4}-[0-9]{1,2}$/.test(s.trim()))) {
            setSyncStatus(`Connected to "${label}", but 0 entries returned. Please redeploy Apps Script (Deploy > Manage deployments > Edit > New version).`)
          } else {
            setSyncStatus(`Synced ${res.entries.length} of ${totalEntries} entries & ${billsCount} of ${totalBills} bills from "${label}"`)
          }
        } else {
          setSyncStatus(res.error || res.message || 'Sync failed. Check Apps Script URL.')
        }
      } catch (err) {
        setSyncStatus(`Sync error: ${err instanceof Error ? err.message : String(err)}`)
      } finally {
        syncInFlightRef.current = false
        setSyncing(false)
        setTimeout(() => setSyncStatus(null), 4000)
      }
    },
    [activeSheetUrl, sheetConfig.sheetName, bills.length]
  )

  const handleLoadEntriesPage = useCallback(
    async (targetPage: number) => {
      if (!activeSheetUrl || !sheetConfig.isConnected || targetPage < 1) return
      setLoadingEntriesPage(true)
      try {
        const offset = (targetPage - 1) * PAGE_SIZE
        const res = await googleSheetsApi.fetchEntries(activeSheetUrl, { limit: PAGE_SIZE, offset })
        if (res.success && Array.isArray(res.entries)) {
          saveEntriesCache(res.entries, activeSheetUrl)
          setEntriesPage(targetPage)
          setEntriesTotalCount(res.totalCount ?? res.entries.length)
          setEntriesHasMore(Boolean(res.hasMore))
        }
      } catch (err) {
        console.error('Failed to load entries page:', err)
      } finally {
        setLoadingEntriesPage(false)
      }
    },
    [activeSheetUrl, sheetConfig.isConnected]
  )

  const handleLoadBillsPage = useCallback(
    async (targetPage: number) => {
      if (!activeSheetUrl || !sheetConfig.isConnected || targetPage < 1) return
      setLoadingBillsPage(true)
      try {
        const offset = (targetPage - 1) * PAGE_SIZE
        const res = await googleSheetsApi.getBills(activeSheetUrl, { limit: PAGE_SIZE, offset })
        if (res.success && Array.isArray(res.bills)) {
          saveBillsCache(res.bills, activeSheetUrl)
          setBillsPage(targetPage)
          setBillsTotalCount(res.totalCount ?? res.bills.length)
          setBillsHasMore(Boolean(res.hasMore))
        }
      } catch (err) {
        console.error('Failed to load bills page:', err)
      } finally {
        setLoadingBillsPage(false)
      }
    },
    [activeSheetUrl, sheetConfig.isConnected]
  )

  // Switch active Google Sheet
  const handleSwitchSheet = (newUrl: string) => {
    if (!newUrl || newUrl === activeSheetUrl) return
    setActiveSheetUrl(newUrl)
    localStorage.setItem('fl_active_sheet_url', newUrl)

    const sheetObj = availableSheets.find((s) => s.url === newUrl)
    const updatedConfig: SheetConfig = {
      webAppUrl: newUrl,
      sheetName: sheetObj?.name,
      isConnected: true,
      lastSyncedAt: new Date().toISOString(),
    }
    setSheetConfig(updatedConfig)
    localStorage.setItem('fl_sheet_config', JSON.stringify(updatedConfig))

    // 1. Immediately display cached entries, bills, users, and notifications for this sheet (zero delay)
    const cached = loadSheetEntriesCache(newUrl)
    setEntries(cached)
    const cachedBills = loadSheetBillsCache(newUrl)
    setBills(cachedBills)
    const cachedUsers = loadSheetUsersCache(newUrl)
    setAvailableUsers(cachedUsers)
    const cachedNotifs = loadSheetNotificationsCache(newUrl)
    setNotifications(cachedNotifs)

    // 2. Fetch fresh entries & bills from the selected sheet
    handleSyncWithGoogleSheets(newUrl)
  }

  // Handle sync/record new bill from Create Bill Modal
  const handleSyncBill = async (bill: BillItem): Promise<boolean> => {
    // 1. Prepend to local state and cache immediately
    const updated = [bill, ...bills.filter((b) => b.billId !== bill.billId)]
    saveBillsCache(updated, activeSheetUrl)

    const nowIso = new Date().toISOString()
    const newNotifs: AppNotification[] = [
      {
        id: `NOTIF-BILL-ADMIN-${bill.billId}-${Date.now()}`,
        type: 'bill_pending',
        recipientUsername: 'admin',
        billId: bill.billId,
        title: `Bill Generated: ${bill.billId}`,
        message: `Bill ${bill.billId} for ${bill.client} (${formatBillingPeriod(bill.selectedPeriod)}, ${formatRupees(bill.netAmount)}) was generated.`,
        createdAt: nowIso,
        status: 'active',
        state: 'new',
      },
    ]

    if (bill.assignedTo && bill.assignedTo.trim().toLowerCase() !== 'admin') {
      newNotifs.push({
        id: `NOTIF-BILL-USER-${bill.billId}-${Date.now()}`,
        type: 'bill_pending',
        recipientUsername: bill.assignedTo.trim(),
        billId: bill.billId,
        title: `New Bill Assigned: ${bill.billId}`,
        message: `A new bill ${bill.billId} (${formatBillingPeriod(bill.selectedPeriod)}, ${formatRupees(bill.netAmount)}) has been generated and assigned to you.`,
        createdAt: nowIso,
        status: 'active',
        state: 'new',
      })
    }

    saveNotificationsCache([...newNotifs, ...notifications], activeSheetUrl)

    // 2. Append bill and notifications to connected Google Sheets
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        const res = await googleSheetsApi.addBill(activeSheetUrl, bill)
        if (!res.success) {
          console.warn('Google Sheets addBill warning:', res.error || res.message)
        }
        await Promise.all(newNotifs.map((n) => googleSheetsApi.addNotification(activeSheetUrl, n)))
      } catch (err) {
        console.error('Failed to sync bill to Google Sheets:', err)
      }
    }
    return true
  }

  // Handle update bill status / payment from BillDetailModal
  const handleUpdateBill = async (updatedBill: BillItem): Promise<boolean> => {
    const prevBill = bills.find((b) => b.billId === updatedBill.billId)
    const statusChanged = Boolean(prevBill && prevBill.status !== updatedBill.status)

    // 1. Update local state and cache immediately
    const updated = bills.map((b) => (b.billId === updatedBill.billId ? updatedBill : b))
    saveBillsCache(updated, activeSheetUrl)

    const statusNotifs: AppNotification[] = []
    if (statusChanged && prevBill) {
      const nowIso = new Date().toISOString()
      statusNotifs.push({
        id: `NOTIF-STATUS-ADMIN-${updatedBill.billId}-${Date.now()}`,
        type: updatedBill.status === 'Fully Paid' ? 'request_accepted' : 'bill_pending',
        recipientUsername: 'admin',
        billId: updatedBill.billId,
        title: `Bill Status Changed: ${updatedBill.billId}`,
        message: `Bill ${updatedBill.billId} status changed from ${prevBill.status} to ${updatedBill.status}.`,
        createdAt: nowIso,
        status: 'active',
        state: 'new',
      })

      const targetMember = (updatedBill.assignedTo || '').trim()
      if (targetMember && targetMember.toLowerCase() !== 'admin') {
        statusNotifs.push({
          id: `NOTIF-STATUS-USER-${updatedBill.billId}-${Date.now()}`,
          type: updatedBill.status === 'Fully Paid' ? 'request_accepted' : 'bill_pending',
          recipientUsername: targetMember,
          billId: updatedBill.billId,
          title: `Bill Status Updated: ${updatedBill.billId}`,
          message: `Your bill ${updatedBill.billId} status changed from ${prevBill.status} to ${updatedBill.status}.`,
          createdAt: nowIso,
          status: 'active',
          state: 'new',
        })
      }

      saveNotificationsCache([...statusNotifs, ...notifications], activeSheetUrl)
    }

    // 2. Update connected Google Sheets tab 'Bills' & 'Notifications'
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        const res = await googleSheetsApi.updateBill(activeSheetUrl, updatedBill)
        if (statusNotifs.length > 0) {
          await Promise.all(
            statusNotifs.map((n) => googleSheetsApi.addNotification(activeSheetUrl, n))
          )
        }
        return Boolean(res.success)
      } catch (err) {
        console.error('Failed to update bill in Google Sheets:', err)
        return false
      }
    }
    return true
  }

  // Handle customer request to change payment status
  const handleCustomerPaymentRequest = async (request: PaymentRequest): Promise<boolean> => {
    const targetBill = bills.find((b) => b.billId === request.billId)
    if (!targetBill) return false

    const updatedBill: BillItem = {
      ...targetBill,
      paymentRequest: request,
    }

    // 1. Update local bills state and cache immediately
    const updatedBills = bills.map((b) => (b.billId === targetBill.billId ? updatedBill : b))
    saveBillsCache(updatedBills, activeSheetUrl)

    // 2. Sync bill update and notification to Google Sheets
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        await googleSheetsApi.updateBill(activeSheetUrl, {
          billId: targetBill.billId,
          paymentRequest: request,
        })

        await googleSheetsApi.addNotification(activeSheetUrl, {
          id: `NOTIF-${Date.now()}`,
          type: 'payment_request',
          title: `Payment Approval Request for ${targetBill.billId}`,
          message: `${request.customerName || request.customerUsername} requested to mark as ${request.requestedStatus} (${formatRupees(request.paidAmount)}).`,
          billId: targetBill.billId,
          recipientUsername: 'admin',
          createdAt: request.submittedAt,
          status: 'active',
          paymentRequest: request,
        }).catch(() => null)
      } catch (err) {
        console.error('Failed to sync payment request to Google Sheets:', err)
      }
    }

    // 3. Trigger alert & chime
    notificationService.sendNotification('Payment Status Update Requested', {
      body: `Request to mark ${request.billId} as ${request.requestedStatus} has been submitted to admin.`,
    })

    return true
  }

  // Handle Admin accepting payment request (from Side Drawer or Bill Modal)
  const handleAcceptPaymentRequest = async (
    targetOrNotif: BillItem | AppNotification
  ): Promise<void> => {
    const isNotif = 'recipientUsername' in targetOrNotif
    const billId = targetOrNotif.billId
    const cleanId = String(billId || '').trim().toLowerCase()

    // Find bill in state
    const bill =
      bills.find((b) => String(b.billId || '').trim().toLowerCase() === cleanId) ||
      (!isNotif ? (targetOrNotif as BillItem) : null)

    // Retrieve payment request details from either notification or bill
    const req = (isNotif ? targetOrNotif.paymentRequest : null) || bill?.paymentRequest
    if (!req) {
      alert(`Could not find payment request details for bill ${billId}.`)
      return
    }

    const newStatus: BillPaymentStatus = req.requestedStatus || 'Fully Paid'
    const totalAmt = bill?.netAmount || req.totalAmount || req.paidAmount || 0
    const newPaidAmount = newStatus === 'Fully Paid' ? totalAmt : req.paidAmount
    const newPaidOn = req.paymentDate || new Date().toISOString().slice(0, 10)
    const verificationNote = req.description
      ? `${bill?.notes || ''} [Verified Payment: ${req.description}]`.trim()
      : bill?.notes || ''

    const acceptedRequest: PaymentRequest = {
      ...req,
      status: 'accepted',
    }

    // 1. Update bill locally & in cache
    let updatedBill: BillItem
    if (bill) {
      updatedBill = {
        ...bill,
        status: newStatus,
        paidAmount: newPaidAmount,
        paidOn: newPaidOn,
        notes: verificationNote,
        paymentRequest: acceptedRequest,
      }
      const updatedBills = bills.map((b) =>
        String(b.billId || '').trim().toLowerCase() === cleanId ? updatedBill : b
      )
      saveBillsCache(updatedBills, activeSheetUrl)
    }

    // 2. Remove / resolve admin notification from notifications cache
    const custUsername = req.customerUsername || bill?.assignedTo || 'customer'
    const notifIdToResolve = isNotif ? targetOrNotif.id : null

    // Add an approved confirmation notification for the customer
    const customerApprovalNotif: AppNotification = {
      id: `NOTIF-APP-${Date.now()}`,
      type: 'request_accepted',
      title: `Payment Verified: ${billId}`,
      message: `Your payment of ${formatRupees(newPaidAmount)} for ${billId} has been verified and marked as ${newStatus}.`,
      billId: billId,
      recipientUsername: custUsername,
      createdAt: new Date().toISOString(),
      status: 'active',
      paymentRequest: acceptedRequest,
    }

    const adminApprovalNotif: AppNotification = {
      id: `NOTIF-STATUS-ADMIN-${billId}-${Date.now()}`,
      type: 'request_accepted',
      recipientUsername: 'admin',
      billId: billId,
      title: `Bill Status Changed: ${billId}`,
      message: `Bill ${billId} status updated to ${newStatus} (${formatRupees(newPaidAmount)}).`,
      createdAt: new Date().toISOString(),
      status: 'active',
      state: 'new',
    }

    const updatedNotifs = notifications
      .filter(
        (n) =>
          n.id !== notifIdToResolve &&
          !(
            String(n.billId || '').trim().toLowerCase() === cleanId &&
            n.type === 'payment_request'
          )
      )
      .concat(customerApprovalNotif, adminApprovalNotif)

    saveNotificationsCache(updatedNotifs, activeSheetUrl)

    // 3. Audio & browser alert
    notificationService.sendNotification('Payment Request Accepted', {
      body: `Bill ${billId} updated to ${newStatus} (${formatRupees(newPaidAmount)}).`,
    })

    // 4. Sync to Google Sheets
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        await googleSheetsApi.updateBill(activeSheetUrl, {
          billId: billId,
          status: newStatus,
          paidAmount: newPaidAmount,
          paidOn: newPaidOn,
          notes: verificationNote,
          assignedTo: bill?.assignedTo,
          paymentRequest: acceptedRequest,
        })

        if (notifIdToResolve) {
          await googleSheetsApi.deleteNotification(activeSheetUrl, notifIdToResolve)
        }

        await Promise.all([
          googleSheetsApi.addNotification(activeSheetUrl, customerApprovalNotif),
          googleSheetsApi.addNotification(activeSheetUrl, adminApprovalNotif),
        ])
      } catch (err) {
        console.error('Failed to sync accepted bill to sheet:', err)
      }
    }
  }

  // Handle Admin rejecting payment request (from Side Drawer or Bill Modal)
  const handleRejectPaymentRequest = async (
    targetOrNotif: BillItem | AppNotification
  ): Promise<void> => {
    const isNotif = 'recipientUsername' in targetOrNotif
    const billId = targetOrNotif.billId
    const cleanId = String(billId || '').trim().toLowerCase()

    // Find bill in state
    const bill =
      bills.find((b) => String(b.billId || '').trim().toLowerCase() === cleanId) ||
      (!isNotif ? (targetOrNotif as BillItem) : null)

    const req = (isNotif ? targetOrNotif.paymentRequest : null) || bill?.paymentRequest
    if (!req) {
      alert(`Could not find payment request details for bill ${billId}.`)
      return
    }

    const rejectedRequest: PaymentRequest = {
      ...req,
      status: 'rejected',
    }

    // 1. Update bill locally & in cache
    if (bill) {
      const updatedBill: BillItem = {
        ...bill,
        paymentRequest: rejectedRequest,
      }
      const updatedBills = bills.map((b) =>
        String(b.billId || '').trim().toLowerCase() === cleanId ? updatedBill : b
      )
      saveBillsCache(updatedBills, activeSheetUrl)
    }

    // 2. Remove admin notification and create customer rejection alert
    const custUsername = req.customerUsername || bill?.assignedTo || 'customer'
    const notifIdToResolve = isNotif ? targetOrNotif.id : null

    const customerRejectionNotif: AppNotification = {
      id: `NOTIF-REJ-${Date.now()}`,
      type: 'request_rejected',
      title: `Payment Request Rejected: ${billId}`,
      message: `Your payment update for ${billId} was rejected by administrator. Please inspect details, verify payment, and submit again.`,
      billId: billId,
      recipientUsername: custUsername,
      createdAt: new Date().toISOString(),
      status: 'active',
      paymentRequest: rejectedRequest,
    }

    const updatedNotifs = notifications
      .filter(
        (n) =>
          n.id !== notifIdToResolve &&
          !(
            String(n.billId || '').trim().toLowerCase() === cleanId &&
            n.type === 'payment_request'
          )
      )
      .concat(customerRejectionNotif)

    saveNotificationsCache(updatedNotifs, activeSheetUrl)

    // 3. Audio & browser alert
    notificationService.sendNotification('Payment Request Rejected', {
      body: `Payment request for ${billId} was rejected. Customer has been alerted.`,
    })

    // 4. Sync to Google Sheets
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        await googleSheetsApi.updateBill(activeSheetUrl, {
          billId: billId,
          paymentRequest: rejectedRequest,
        })

        if (notifIdToResolve) {
          await googleSheetsApi.deleteNotification(activeSheetUrl, notifIdToResolve)
        }

        await googleSheetsApi.addNotification(activeSheetUrl, customerRejectionNotif)
      } catch (err) {
        console.error('Failed to sync rejected bill to sheet:', err)
      }
    }
  }

  // Dynamic notifications computation for the active user
  const activeNotifications = useMemo(() => {
    if (!currentUser) return []

    const notifs: AppNotification[] = []

    if (isAdmin) {
      // 1. For Admin: All bills that have a pending payment request from customers
      bills.forEach((b) => {
        if (b.paymentRequest && b.paymentRequest.status === 'pending') {
          notifs.push({
            id: `notif-req-${b.billId}-${b.paymentRequest.submittedAt}`,
            type: 'payment_request',
            title: `Payment Approval Request for ${b.billId}`,
            message: `${b.paymentRequest.customerName || b.paymentRequest.customerUsername} requested to mark as ${b.paymentRequest.requestedStatus} (${formatRupees(b.paymentRequest.paidAmount)}).`,
            billId: b.billId,
            recipientUsername: 'admin',
            createdAt: b.paymentRequest.submittedAt || new Date().toISOString(),
            status: 'active',
            paymentRequest: b.paymentRequest,
          })
        }
      })

      // Standalone notifications targeted to admin
      notifications.forEach((n) => {
        const cleanNotifBillId = String(n.billId || '').trim().toLowerCase()
        const matchingBill = bills.find(
          (b) => String(b.billId || '').trim().toLowerCase() === cleanNotifBillId
        )

        // If the corresponding bill is already accepted or rejected, skip obsolete request notification
        if (
          matchingBill?.paymentRequest &&
          matchingBill.paymentRequest.status !== 'pending' &&
          n.type === 'payment_request'
        ) {
          return
        }

        if (
          n.recipientUsername === 'admin' &&
          n.status === 'active' &&
          !notifs.some(
            (existing) =>
              String(existing.billId || '').trim().toLowerCase() === cleanNotifBillId &&
              existing.type === n.type
          )
        ) {
          notifs.push(n)
        }
      })
    } else {
      // 2. For Customer: All bills assigned to this customer where status !== 'Fully Paid'
      const myBills = bills.filter((b) => isAssignedToCurrentCustomer(b, currentUser))

      myBills.forEach((b) => {
        if (b.status === 'Fully Paid') return

        const req = b.paymentRequest

        if (req && req.status === 'pending') {
          // Verification in progress
          notifs.push({
            id: `notif-cust-pending-${b.billId}`,
            type: 'bill_pending',
            title: `Verification In Progress: ${b.billId}`,
            message: `Your request to mark ${b.billId} as ${req.requestedStatus} (${formatRupees(req.paidAmount)}) is awaiting admin approval.`,
            billId: b.billId,
            recipientUsername: currentUser.username,
            createdAt: req.submittedAt || new Date().toISOString(),
            status: 'active',
            paymentRequest: req,
          })
        } else if (req && req.status === 'rejected') {
          // Previous request was rejected
          notifs.push({
            id: `notif-cust-rejected-${b.billId}`,
            type: 'request_rejected',
            title: `Payment Request Rejected: ${b.billId}`,
            message: `Your previous payment request for ${b.billId} was rejected by admin. Please review payment details and resubmit.`,
            billId: b.billId,
            recipientUsername: currentUser.username,
            createdAt: req.submittedAt || new Date().toISOString(),
            status: 'active',
            paymentRequest: {
              ...req,
              totalAmount: b.netAmount,
              remainingAmount: Math.max(0, b.netAmount - (b.paidAmount || 0)),
            },
          })
        } else if (b.status === 'Half Paid') {
          // Half paid, remaining balance due
          const rem = Math.max(0, b.netAmount - (b.paidAmount || 0))
          notifs.push({
            id: `notif-cust-half-${b.billId}`,
            type: 'bill_half_pending',
            title: `Partial Balance Due: ${b.billId}`,
            message: `Bill ${b.billId} is Half Paid. Remaining balance of ${formatRupees(rem)} is due.`,
            billId: b.billId,
            recipientUsername: currentUser.username,
            createdAt: b.createdOn || new Date().toISOString(),
            status: 'active',
          })
        } else {
          // Unpaid bill
          notifs.push({
            id: `notif-cust-unpaid-${b.billId}`,
            type: 'bill_pending',
            title: `Pending Bill Payment: ${b.billId}`,
            message: `Bill ${b.billId} for ${formatBillingPeriod(b.selectedPeriod)} (${formatRupees(b.netAmount)}) is unpaid. Please submit payment status update.`,
            billId: b.billId,
            recipientUsername: currentUser.username,
            createdAt: b.createdOn || new Date().toISOString(),
            status: 'active',
          })
        }
      })

      // Include standalone notifications targeted to this user
      notifications.forEach((n) => {
        const u = (currentUser.username || '').toLowerCase()
        if (
          (n.recipientUsername.toLowerCase() === u || n.recipientUsername === '*') &&
          n.status === 'active' &&
          !notifs.some((existing) => existing.id === n.id || (existing.billId === n.billId && existing.type === n.type))
        ) {
          notifs.push(n)
        }
      })
    }

    // Sort notifications in Z to A order (most recent first based on notification creation time)
    return notifs.sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime()
      const timeB = new Date(b.createdAt || 0).getTime()
      return timeB - timeA
    })
  }, [bills, currentUser, isAdmin, notifications, isAssignedToCurrentCustomer])

  // Mark notifications as 'viewed' in local cache and Google Sheets
  const markNotificationsAsViewed = useCallback(
    async (ids: string[]) => {
      if (!ids || ids.length === 0) return
      const idSet = new Set(ids)
      const updated = notifications.map((n) =>
        idSet.has(n.id) ? { ...n, state: 'viewed' as const } : n
      )
      saveNotificationsCache(updated, activeSheetUrl)

      if (activeSheetUrl && sheetConfig.isConnected) {
        try {
          await googleSheetsApi.markNotificationsViewed(activeSheetUrl, ids)
        } catch (err) {
          console.error('Failed to mark notifications viewed:', err)
        }
      }
    },
    [notifications, activeSheetUrl, sheetConfig.isConnected]
  )

  // Trigger push notification only for 'new' notifications (never for 'viewed')
  const pushedNotifIdsRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!currentUser) return
    const uname = (currentUser.username || '').toLowerCase()
    const newOnes = notifications.filter((n) => {
      if (n.status !== 'active') return false
      if (n.state === 'viewed') return false
      if (pushedNotifIdsRef.current.has(n.id)) return false
      const rec = (n.recipientUsername || '').toLowerCase()
      if (isAdmin) return rec === 'admin'
      return rec === uname || rec === '*'
    })

    if (newOnes.length === 0) return

    newOnes.forEach((n) => {
      pushedNotifIdsRef.current.add(n.id)
      notificationService.sendNotification(n.title, {
        body: n.message,
        tag: n.id,
        onClick: () => markNotificationsAsViewed([n.id]),
        onClose: () => markNotificationsAsViewed([n.id]),
      })
    })
  }, [notifications, currentUser, isAdmin, markNotificationsAsViewed])

  // When user opens the notification bell drawer, mark all visible 'new' notifications as 'viewed'
  useEffect(() => {
    if (!showNotificationDrawer || !currentUser) return
    const uname = (currentUser.username || '').toLowerCase()
    const newIds = notifications
      .filter((n) => {
        if (n.status !== 'active' || n.state === 'viewed') return false
        const rec = (n.recipientUsername || '').toLowerCase()
        if (isAdmin) return rec === 'admin'
        return rec === uname || rec === '*'
      })
      .map((n) => n.id)

    if (newIds.length > 0) {
      markNotificationsAsViewed(newIds)
    }
  }, [showNotificationDrawer, currentUser, isAdmin, notifications, markNotificationsAsViewed])

  // Auto-refresh fresh data from Google Sheets whenever portal opens / user logs in
  const hasAutoSyncedOnOpenRef = useRef(false)
  useEffect(() => {
    if (currentUser && activeSheetUrl && sheetConfig.isConnected && !hasAutoSyncedOnOpenRef.current) {
      hasAutoSyncedOnOpenRef.current = true
      handleSyncWithGoogleSheets(activeSheetUrl)
    }
  }, [currentUser, activeSheetUrl, sheetConfig.isConnected, handleSyncWithGoogleSheets])

  // Auto-refresh on window focus (if > 30 seconds since last sync)
  useEffect(() => {
    let lastFocusSync = Date.now()
    const handleFocus = () => {
      if (Date.now() - lastFocusSync > 30000 && currentUser && activeSheetUrl && sheetConfig.isConnected) {
        lastFocusSync = Date.now()
        handleSyncWithGoogleSheets(activeSheetUrl)
      }
    }
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [currentUser, activeSheetUrl, sheetConfig.isConnected, handleSyncWithGoogleSheets])


  // Login handler - persists credentials across sessions until explicit logout or password change
  const handleLoginSuccess = (user: AuthUser) => {
    setCurrentUser(user)
    if (user.role !== 'admin') {
      setActiveView('analytics')
    } else {
      setActiveView('ledger')
    }
    try {
      localStorage.setItem('fl_auth_user', JSON.stringify(user))
      sessionStorage.setItem('fl_auth_user', JSON.stringify(user))
    } catch {
      // ignore storage error
    }
    if (sheetConfig.webAppUrl && sheetConfig.isConnected) {
      handleSyncWithGoogleSheets()
    }
  }

  // Logout handler - explicitly removes stored credentials
  const handleLogout = useCallback(() => {
    setCurrentUser(null)
    try {
      localStorage.removeItem('fl_auth_user')
      sessionStorage.removeItem('fl_auth_user')
    } catch {
      // ignore
    }
    setMobileNavOpen(false)
  }, [])

  // Auto-verify stored credentials in background against Google Sheets
  // If the user's password was changed in Google Sheets, automatically prompt for re-authentication
  useEffect(() => {
    if (!currentUser?.credentialHash || !sheetConfig.webAppUrl || !sheetConfig.isConnected) return

    let isSubscribed = true
    try {
      const decoded = atob(currentUser.credentialHash)
      const colonIdx = decoded.indexOf(':')
      if (colonIdx > 0) {
        const uname = decoded.slice(0, colonIdx)
        const pwd = decoded.slice(colonIdx + 1)
        googleSheetsApi.login(sheetConfig.webAppUrl, uname, pwd).then((res) => {
          if (!isSubscribed) return
          if (!res.success) {
            console.warn('Session credentials rejected: password may have changed in Google Sheets.')
            handleLogout()
            alert('Your password or user credentials have changed in Google Sheets. Please sign in again.')
          }
        }).catch(() => {
          // Network offline / slow connection: keep session active
        })
      }
    } catch {
      // ignore
    }

    return () => {
      isSubscribed = false
    }
  }, [currentUser?.credentialHash, sheetConfig.webAppUrl, sheetConfig.isConnected, handleLogout])

  // Custom clients & projects persistence
  const [customClients, setCustomClients] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('fl_custom_clients')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore
    }
    return []
  })

  const [customProjects, setCustomProjects] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('fl_custom_projects')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) return parsed
      }
    } catch {
      // ignore
    }
    return []
  })


  // Add new session entry
  const handleSaveEntry = async (newEntryData: Omit<SessionEntry, 'id'>) => {
    if (currentUser?.role !== 'admin') {
      alert('Only users with Admin role can log new entries.')
      return
    }

    setSavingEntry(true)
    const newEntry: SessionEntry = {
      ...newEntryData,
      id: `entry-${Date.now()}`,
      createdAt: new Date().toISOString(),
    }

    // Persist new client and project in custom list
    if (newEntry.client && !customClients.includes(newEntry.client)) {
      const updatedClients = [...customClients, newEntry.client]
      setCustomClients(updatedClients)
      localStorage.setItem('fl_custom_clients', JSON.stringify(updatedClients))
    }
    if (newEntry.project && !customProjects.includes(newEntry.project)) {
      const updatedProjects = [...customProjects, newEntry.project]
      setCustomProjects(updatedProjects)
      localStorage.setItem('fl_custom_projects', JSON.stringify(updatedProjects))
    }

    let removedIds: string[] = []
    // Try posting to Google Sheets if connected
    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        const res = await googleSheetsApi.addEntry(activeSheetUrl, newEntry)
        if (!res.success) {
          console.warn('Google Sheets append response:', res.error || res.message)
        } else if (Array.isArray(res.removedIds) && res.removedIds.length > 0) {
          removedIds = res.removedIds
        }
      } catch (err) {
        console.error('Failed to append to Google Sheets:', err)
      }
    }

    // Always update local entries for the active sheet (and remove any trimmed oldest entries)
    let updatedEntries = [newEntry, ...entries]
    if (removedIds.length > 0) {
      const removedSet = new Set(removedIds.map((id) => String(id)))
      updatedEntries = updatedEntries.filter((e) => !removedSet.has(String(e.id)))
    }
    saveEntriesCache(updatedEntries, activeSheetUrl)
    setSavingEntry(false)
    setShowAddModal(false)
  }

  const handleUpdateEntry = async (entryData: Omit<SessionEntry, 'id'>) => {
    if (currentUser?.role !== 'admin') {
      alert('Only users with Admin role can edit session entries.')
      return
    }
    if (!editingEntry) return
    setSavingEntry(true)
    const updatedEntry: SessionEntry = {
      ...entryData,
      id: editingEntry.id,
      createdAt: editingEntry.createdAt,
    }

    if (updatedEntry.client && !customClients.includes(updatedEntry.client)) {
      const updatedClients = [...customClients, updatedEntry.client]
      setCustomClients(updatedClients)
      localStorage.setItem('fl_custom_clients', JSON.stringify(updatedClients))
    }
    if (updatedEntry.project && !customProjects.includes(updatedEntry.project)) {
      const updatedProjects = [...customProjects, updatedEntry.project]
      setCustomProjects(updatedProjects)
      localStorage.setItem('fl_custom_projects', JSON.stringify(updatedProjects))
    }

    if (activeSheetUrl && sheetConfig.isConnected) {
      try {
        const res = await googleSheetsApi.updateEntry(activeSheetUrl, updatedEntry)
        if (!res.success) {
          console.warn('Google Sheets update response:', res.error || res.message)
        }
      } catch (err) {
        console.error('Failed to update entry in Google Sheets:', err)
      }
    }

    const updatedEntries = entries.map((e) => (e.id === updatedEntry.id ? updatedEntry : e))
    saveEntriesCache(updatedEntries, activeSheetUrl)
    setSavingEntry(false)
    setEditingEntry(null)
  }

  // Distinct clients and projects for filters and suggestions (auto-populated from Google Sheets + defaults)
  const clientsList = useMemo(() => {
    const set = new Set<string>()
    set.add('Jahnavi M')
    customClients.forEach((c) => c && set.add(c))
    entries.forEach((e) => {
      const idUpper = String(e?.id || '').toUpperCase()
      if (!idUpper.startsWith('BILL-') && !idUpper.startsWith('INV-') && e?.client) {
        set.add(e.client)
      }
    })
    return Array.from(set).sort()
  }, [entries, customClients])

  const projectsList = useMemo(() => {
    const set = new Set<string>()
    set.add('Dolby')
    set.add('Equinix')
    customProjects.forEach((p) => p && set.add(p))
    entries.forEach((e) => {
      const idUpper = String(e?.id || '').toUpperCase()
      if (!idUpper.startsWith('BILL-') && !idUpper.startsWith('INV-') && e?.project) {
        set.add(e.project)
      }
    })
    return Array.from(set).sort()
  }, [entries, customProjects])



  // Filtered entries
  const filteredEntries = useMemo(() => {
    if (!Array.isArray(entries)) return []

    return entries.filter((entry) => {
      if (!entry) return false

      const entryId = String(entry.id || '').toUpperCase()
      if (entryId.startsWith('BILL-') || entryId.startsWith('INV-')) return false

      const entryClient = String(entry.client || '').trim()
      const entryProject = String(entry.project || '').trim()
      const entryDesc = String(entry.description || '').trim()
      const entryDate = String(entry.date || '').trim()

      // Client filter: search mode (contains search) or exact select
      if (isClientSearchMode) {
        if (clientSearchText.trim()) {
          const cTarget = clientSearchText.toLowerCase().trim()
          if (!entryClient.toLowerCase().includes(cTarget)) {
            return false
          }
        }
      } else if (selectedClient && selectedClient !== 'All clients') {
        if (entryClient.toLowerCase() !== selectedClient.toLowerCase().trim()) {
          return false
        }
      }

      // Project filter: search mode (contains search) or exact select
      if (isProjectSearchMode) {
        if (projectSearchText.trim()) {
          const pTarget = projectSearchText.toLowerCase().trim()
          if (!entryProject.toLowerCase().includes(pTarget)) {
            return false
          }
        }
      } else if (selectedProject && selectedProject !== 'All projects') {
        if (entryProject.toLowerCase() !== selectedProject.toLowerCase().trim()) {
          return false
        }
      }

      // Search query across client, project, description
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const text = `${entryClient} ${entryProject} ${entryDesc}`.toLowerCase()
        if (!text.includes(q)) return false
      }

      // Period filter
      if (period === 'Today') {
        return entryDate === today
      }

      if (period === 'This month') {
        return entryDate.startsWith(today.slice(0, 7))
      }

      if (period === 'This week') {
        if (!entryDate) return false
        const eDate = new Date(`${entryDate}T12:00:00`)
        const curr = new Date(`${today}T12:00:00`)
        const firstDay = new Date(curr)
        firstDay.setDate(curr.getDate() - ((curr.getDay() + 6) % 7))
        const lastDay = new Date(firstDay)
        lastDay.setDate(firstDay.getDate() + 7)
        return eDate >= firstDay && eDate < lastDay
      }

      if (period === 'Custom') {
        return entryDate >= customStartDate && entryDate <= customEndDate
      }

      return true // 'All time'
    })
  }, [
    entries,
    selectedClient,
    isClientSearchMode,
    clientSearchText,
    selectedProject,
    isProjectSearchMode,
    projectSearchText,
    searchQuery,
    period,
    today,
    customStartDate,
    customEndDate,
  ])

  // Summary Totals
  const totals = useMemo(() => {
    return filteredEntries.reduce(
      (acc, entry) => {
        acc.totalMinutes += Number(entry.totalMinutes) || 0
        acc.discountMinutes += Number(entry.discountMinutes) || 0
        acc.effectiveMinutes += Number(entry.effectiveMinutes) || 0
        acc.grossMoney += Number(entry.moneyWithoutDiscount) || 0
        acc.discountMoney += Number(entry.discountMoney) || 0
        acc.netMoney += Number(entry.moneyWithDiscount) || 0
        return acc
      },
      {
        totalMinutes: 0,
        discountMinutes: 0,
        effectiveMinutes: 0,
        grossMoney: 0,
        discountMoney: 0,
        netMoney: 0,
      }
    )
  }, [filteredEntries])

  // September 2026 Cutoff Payment Settlement Calculation
  // By policy: all earnings prior to 2026-10-01 (Sept 2026 and earlier) are 100% Settled / Paid by default
  // From October 2026 onwards, settlements and receivables track dynamically via the Bills tab
  const settlementMetrics = useMemo(() => {
    const preOctoberNet = filteredEntries
      .filter((e) => e.date < '2026-10-01')
      .reduce((acc, e) => acc + (Number(e.moneyWithDiscount) || 0), 0)

    const postSeptemberNet = filteredEntries
      .filter((e) => e.date >= '2026-10-01')
      .reduce((acc, e) => acc + (Number(e.moneyWithDiscount) || 0), 0)

    let billsPaid = 0
    let billsPending = 0
    bills.forEach((b) => {
      const net = Number(b.netAmount) || 0
      if (b.status === 'Fully Paid') {
        billsPaid += b.paidAmount || net
      } else if (b.status === 'Half Paid') {
        const paid = Number(b.paidAmount) || 0
        billsPaid += paid
        billsPending += Math.max(0, net - paid)
      } else {
        billsPending += net
      }
    })

    const totalSettledPaid = preOctoberNet + billsPaid
    const totalPendingDue = billsPending + Math.max(0, postSeptemberNet - (billsPaid + billsPending))

    return {
      preOctoberNet,
      postSeptemberNet,
      billsPaid,
      billsPending,
      totalSettledPaid,
      totalPendingDue,
    }
  }, [filteredEntries, bills])

  // Daily, Weekly and Monthly Aggregations
  const dailySummaries = useMemo(() => groupSessionsByDay(filteredEntries), [filteredEntries])
  const weeklySummaries = useMemo(() => groupSessionsByWeek(filteredEntries), [filteredEntries])
  const monthlySummaries = useMemo(() => groupSessionsByMonth(filteredEntries), [filteredEntries])

  // Full Name of logged in user
  const userFullName = useMemo(() => {
    if (!currentUser) return 'User'
    if (currentUser.fullName) return currentUser.fullName
    if (currentUser.name) return currentUser.name
    if (currentUser.role === 'admin' || currentUser.username.toLowerCase() === 'admin') {
      return 'Satish Gaikwad'
    }
    if (currentUser.username.toLowerCase() === 'viewer') {
      return 'Client Viewer'
    }
    return currentUser.username
  }, [currentUser])

  // Dynamic Greeting based on current time of day and user role
  const greetingInfo = useMemo(() => {
    const hour = new Date().getHours()
    let timeGreeting = 'Hello'
    let icon = '👋'

    if (hour >= 5 && hour < 12) {
      timeGreeting = 'Good morning'
      icon = '☀️'
    } else if (hour >= 12 && hour < 17) {
      timeGreeting = 'Good afternoon'
      icon = '🌤️'
    } else if (hour >= 17 && hour < 22) {
      timeGreeting = 'Good evening'
      icon = '🌆'
    } else {
      timeGreeting = 'Good evening'
      icon = '🌙'
    }

    const fullGreeting = `${timeGreeting}, ${userFullName}`

    let dynamicMessage = ''
    if (isAdmin) {
      if (hour < 12) {
        dynamicMessage = `Ready to manage today's ServiceNow support sessions and track client billables.`
      } else if (hour < 17) {
        dynamicMessage = `Overview of your daytime ServiceNow support workloads, entries, and sheet synchronizations.`
      } else {
        dynamicMessage = `Wrap up your daily ServiceNow support sessions and generate client statements.`
      }
    } else {
      if (hour < 12) {
        dynamicMessage = `Welcome to your ServiceNow support workspace. Here is your daily session breakdown.`
      } else if (hour < 17) {
        dynamicMessage = `Here is your afternoon overview of ServiceNow support hours and project progress.`
      } else {
        dynamicMessage = `Summary of your logged ServiceNow support hours and session history.`
      }
    }

    return {
      timeGreeting,
      icon,
      fullGreeting,
      dynamicMessage,
    }
  }, [currentUser, isAdmin])

  // Excel (.xlsx) Multi-Sheet Export (excludes earned money for Customer)
  const handleExportExcel = () => {
    const workbook = XLSX.utils.book_new()

    // 1. Sessions Ledger Sheet
    const ledgerRows = filteredEntries.map((e) => {
      const base: Record<string, unknown> = {
        Date: e.date,
        'Start Time': e.startTime,
        'End Time': e.endTime,
        'Total Time': formatMinutes(e.totalMinutes),
        'Total Minutes': e.totalMinutes,
        'Discount (Mins)': e.discountMinutes,
        'Effective Time': formatMinutes(e.effectiveMinutes),
        'Effective Minutes': e.effectiveMinutes,
        'Rate (INR/hr)': e.rate,
        Client: e.client,
        Project: e.project,
        Description: e.description,
      }
      if (isAdmin) {
        base['Gross Money without Discount (INR)'] = Math.round(e.moneyWithoutDiscount)
        base['Discount in Money (INR)'] = Math.round(e.discountMoney)
        base['Net Final Money with Discount (INR)'] = Math.round(e.moneyWithDiscount)
      }
      return base
    })
    const ledgerSheet = XLSX.utils.json_to_sheet(ledgerRows)
    XLSX.utils.book_append_sheet(workbook, ledgerSheet, 'Sessions Ledger')

    // 2. Daily Summary Sheet
    const dailyRows = dailySummaries.map((d) => {
      const base: Record<string, unknown> = {
        Date: d.date,
        'Sessions Count': d.sessionsCount,
        'Total Time': formatMinutes(d.totalMinutes),
        'Discount Time': formatMinutes(d.discountMinutes),
        'Effective Time': formatMinutes(d.effectiveMinutes),
      }
      if (isAdmin) {
        base['Gross Money (INR)'] = Math.round(d.moneyWithoutDiscount)
        base['Discount Money (INR)'] = Math.round(d.discountMoney)
        base['Net Final Money (INR)'] = Math.round(d.finalMoney)
      }
      return base
    })
    const dailySheet = XLSX.utils.json_to_sheet(dailyRows)
    XLSX.utils.book_append_sheet(workbook, dailySheet, 'Daily Summary')

    // 3. Weekly Summary Sheet
    const weeklyRows = weeklySummaries.map((w) => {
      const base: Record<string, unknown> = {
        Week: w.weekLabel,
        'Working Days': w.daysCount,
        'Total Sessions': w.totalSessions,
        'Total Time': formatMinutes(w.totalMinutes),
        'Discount Time': formatMinutes(w.discountMinutes),
        'Effective Time': formatMinutes(w.effectiveMinutes),
        Clients: w.uniqueClients.join(', '),
      }
      if (isAdmin) {
        base['Gross Money (INR)'] = Math.round(w.moneyWithoutDiscount)
        base['Discount Money (INR)'] = Math.round(w.discountMoney)
        base['Net Final Money (INR)'] = Math.round(w.finalMoney)
      }
      return base
    })
    const weeklySheet = XLSX.utils.json_to_sheet(weeklyRows)
    XLSX.utils.book_append_sheet(workbook, weeklySheet, 'Weekly Summary')

    // 4. Monthly Summary Sheet
    const monthlyRows = monthlySummaries.map((m) => {
      const base: Record<string, unknown> = {
        'Month (YYYY-MM)': m.monthKey,
        'Month Name': m.monthName,
        'Working Days': m.daysCount,
        'Total Sessions': m.totalSessions,
        'Total Time': formatMinutes(m.totalMinutes),
        'Effective Time': formatMinutes(m.effectiveMinutes),
        Clients: m.uniqueClients.join(', '),
      }
      if (isAdmin) {
        base['Gross Money (INR)'] = Math.round(m.moneyWithoutDiscount)
        base['Discount Money (INR)'] = Math.round(m.discountMoney)
        base['Net Final Money (INR)'] = Math.round(m.finalMoney)
      }
      return base
    })
    const monthlySheet = XLSX.utils.json_to_sheet(monthlyRows)
    XLSX.utils.book_append_sheet(workbook, monthlySheet, 'Monthly Summary')

    XLSX.writeFile(workbook, `satish-servicenow-support-ledger-${today}.xlsx`)
  }

  // PDF Report Export (excludes earned money for Customer, completely avoids text overflow)
  const handleExportPdf = () => {
    const doc = new jsPDF()

    doc.setFillColor(15, 107, 97)
    doc.rect(0, 0, 210, 24, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(13)
    doc.setFont('helvetica', 'bold')
    doc.text(
      isAdmin ? 'SATISH SERVICENOW SUPPORT - TIME & BILLING REPORT' : 'SATISH SERVICENOW SUPPORT - WORK SESSIONS REPORT',
      14,
      15,
      { maxWidth: 182 }
    )

    const clientLabel = isClientSearchMode
      ? `Client: "${clientSearchText || 'Any'}"`
      : `Client: ${selectedClient}`
    const projectLabel = isProjectSearchMode
      ? `Project: "${projectSearchText || 'Any'}"`
      : `Project: ${selectedProject}`
    const periodLabel = period === 'Custom' ? `Period: Custom (${customStartDate} to ${customEndDate})` : `Period: ${period}`
    const searchFilterStr = searchQuery ? `Search: "${searchQuery}"` : null
    const appliedFilters = [periodLabel, clientLabel, projectLabel, searchFilterStr].filter(Boolean).join(' | ')

    doc.setTextColor(50, 60, 55)
    doc.setFontSize(8)
    doc.setFont('helvetica', 'normal')

    const filterText = `Filters: ${appliedFilters} | Sessions: ${filteredEntries.length} | Generated: ${new Date().toLocaleDateString('en-IN')}`
    const filterLines = doc.splitTextToSize(filterText, 182)
    doc.text(filterLines, 14, 30)

    let currentMetaY = 30 + filterLines.length * 3.8

    const metricsText = isAdmin
      ? `Effective Hours: ${formatMinutes(totals.effectiveMinutes)} | Gross: ${formatRupees(totals.grossMoney)} | Net: ${formatRupees(totals.netMoney)} | Settled (Paid): ${formatRupees(settlementMetrics.totalSettledPaid)} | Pending Due: ${formatRupees(settlementMetrics.totalPendingDue)}`
      : `Effective Hours: ${formatMinutes(totals.effectiveMinutes)} | Total Duration: ${formatMinutes(totals.totalMinutes)} | Time Discount: -${formatMinutes(totals.discountMinutes)}`

    const metricLines = doc.splitTextToSize(metricsText, 182)
    doc.text(metricLines, 14, currentMetaY)
    currentMetaY += metricLines.length * 3.8

    const tableRows = filteredEntries.map((e) => {
      const row = [
        e.date,
        e.client,
        e.project,
        `${e.startTime}-${e.endTime}`,
        formatMinutes(e.totalMinutes),
        e.discountMinutes ? `-${formatMinutes(e.discountMinutes)}` : '0m',
        formatMinutes(e.effectiveMinutes),
        `Rs. ${e.rate}/hr`,
      ]
      if (isAdmin) {
        row.push(`Rs. ${Math.round(e.moneyWithDiscount).toLocaleString('en-IN')}`)
      }
      return row
    })

    const headers = [
      'Date',
      'Client',
      'Project',
      'Timing',
      'Total',
      'Disc.',
      'Effective',
      'Rate',
    ]
    if (isAdmin) {
      headers.push('Net (INR)')
    }

    const tableStartY = Math.max(currentMetaY + 3, 42)

    autoTable(doc, {
      startY: tableStartY,
      margin: { left: 14, right: 14 },
      head: [headers],
      body: tableRows,
      headStyles: { fillColor: [15, 107, 97], fontSize: 7.5, fontStyle: 'bold' },
      styles: { fontSize: 7, cellPadding: 2, overflow: 'linebreak' },
      columnStyles: isAdmin
        ? {
          0: { cellWidth: 18 },
          1: { cellWidth: 24 },
          2: { cellWidth: 24 },
          3: { cellWidth: 22 },
          4: { cellWidth: 16 },
          5: { cellWidth: 16 },
          6: { cellWidth: 16 },
          7: { cellWidth: 18 },
          8: { cellWidth: 28, halign: 'right' },
        }
        : {
          0: { cellWidth: 18 },
          1: { cellWidth: 32 },
          2: { cellWidth: 32 },
          3: { cellWidth: 26 },
          4: { cellWidth: 20 },
          5: { cellWidth: 18 },
          6: { cellWidth: 18 },
          7: { cellWidth: 18 },
        },
    })

    doc.save(`satish-servicenow-support-report-${today}.pdf`)
  }

  // If user is not logged in, show Login Modal (MANDATORY per session)
  if (!currentUser) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <LoginModal
          sheetConfig={sheetConfig}
          onLoginSuccess={handleLoginSuccess}
        />
      </div>
    )
  }

  return (
    <div className="app-shell">
      {/* Mobile Drawer Overlay */}
      <div
        className={`sidebar-overlay ${mobileNavOpen ? 'show' : ''}`}
        onClick={() => setMobileNavOpen(false)}
      />

      {/* SIDEBAR NAVIGATION */}
      <aside className={`sidebar ${mobileNavOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
          <div className="brand">
            <span className="brand-mark">₹</span>
            <span>Satish Servicenow Support</span>
          </div>
          <button
            className="icon-btn mobile-close-btn"
            onClick={() => setMobileNavOpen(false)}
            title="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* User Card */}
        <div className="user-status-card">
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong
              title={userFullName}
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'block' }}
            >
              {userFullName}
            </strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
              <span className={`role-badge ${currentUser.role}`}>
                {isAdmin ? 'Admin' : 'Customer'}
              </span>
              {currentUser.username && userFullName.toLowerCase() !== currentUser.username.toLowerCase() && (
                <span style={{ fontSize: '11px', color: '#68776d' }}>@{currentUser.username}</span>
              )}
            </div>
          </div>
          <button
            className="icon-btn"
            title="Sign out of session"
            onClick={handleLogout}
            style={{ width: '28px', height: '28px' }}
          >
            <LogOut size={15} />
          </button>
        </div>

        {/* Navigation list */}
        <nav className="nav-list">
          <p className="nav-label">Workspace Views</p>
          {!isAdmin && (
            <button
              className={`nav-item ${activeView === 'analytics' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('analytics')
                setMobileNavOpen(false)
              }}
            >
              <BarChart3 size={17} /> Analytics Dashboard
            </button>
          )}

          <button
            className={`nav-item ${activeView === 'ledger' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('ledger')
              setMobileNavOpen(false)
            }}
          >
            <TableProperties size={17} /> Sessions Ledger
            <span className="nav-badge">{entries.length}</span>
          </button>

          <button
            className={`nav-item ${activeView === 'daily' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('daily')
              setMobileNavOpen(false)
            }}
          >
            <CalendarDays size={17} /> Daily Breakdown
          </button>

          <button
            className={`nav-item ${activeView === 'weekly' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('weekly')
              setMobileNavOpen(false)
            }}
          >
            <CalendarRange size={17} /> Weekly Breakdown
          </button>

          <button
            className={`nav-item ${activeView === 'monthly' ? 'active' : ''}`}
            onClick={() => {
              setActiveView('monthly')
              setMobileNavOpen(false)
            }}
          >
            <Layers size={17} /> Monthly Summary
          </button>

          {isAdmin && (
            <button
              className={`nav-item ${activeView === 'analytics' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('analytics')
                setMobileNavOpen(false)
              }}
            >
              <BarChart3 size={17} /> Analytics Dashboard
            </button>
          )}

          {isAdmin ? (
            <button
              className={`nav-item ${activeView === 'bills' ? 'active' : ''}`}
              onClick={() => {
                setActiveView('bills')
                setMobileNavOpen(false)
              }}
            >
              <Receipt size={17} /> Bills &amp; Invoices
              <span className="nav-badge">{bills.length}</span>
            </button>
          ) : (
            <>
              <button
                className={`nav-item ${activeView === 'my-bills' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('my-bills')
                  setMobileNavOpen(false)
                }}
              >
                <Receipt size={17} /> My Bills
                <span className="nav-badge">{myAssignedBillsCount}</span>
              </button>

              <button
                className={`nav-item ${activeView === 'my-invoices' ? 'active' : ''}`}
                onClick={() => {
                  setActiveView('my-invoices')
                  setMobileNavOpen(false)
                }}
              >
                <FileText size={17} /> My Invoices
                <span className="nav-badge">{myAssignedInvoicesCount}</span>
              </button>
            </>
          )}

          {isAdmin && (
            <>
              <p className="nav-label spaced">System &amp; Tools</p>
              <button
                className="nav-item"
                onClick={() => {
                  setShowSheetModal(true)
                  setMobileNavOpen(false)
                }}
              >
                <Settings size={17} /> Sheets Integration
              </button>
            </>
          )}

          {isWebBrowserOnly && (
            <>
              <p className="nav-label spaced">Mobile App</p>
              <button
                className="nav-item"
                onClick={() => {
                  setShowInstallModal(true)
                  setMobileNavOpen(false)
                }}
              >
                <Download size={17} /> Download App (iOS / Android)
              </button>
            </>
          )}
        </nav>

        {/* Sidebar Bottom Sync Status */}
        <div className="sidebar-bottom">
          <div
            className="sync-card"
            onClick={() => {
              if (isAdmin) setShowSheetModal(true)
            }}
            style={{ cursor: isAdmin ? 'pointer' : 'default' }}
            title={isAdmin ? "Click to view Google Sheets Integration details" : "Connected Google Sheet"}
          >
            <div className={`sync-icon ${sheetConfig.isConnected ? 'online' : 'offline'}`}>
              <RefreshCw size={14} className={syncing ? 'spin-icon' : ''} />
            </div>
            <div>
              <strong>{availableSheets.find((s) => s.url === activeSheetUrl)?.name || 'Google Sheet'}</strong>
              <small>
                {sheetConfig.isConnected
                  ? sheetConfig.lastSyncedAt
                    ? `Synced ${new Date(sheetConfig.lastSyncedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Connected'
                  : 'Not Connected'}
              </small>
            </div>
          </div>

          {isAdmin && (
            <button
              className="help-link"
              onClick={() => setShowSheetModal(true)}
            >
              <Sparkles size={15} color="#0f6b61" /> Setup Instructions
            </button>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="main-content">
        {/* Top Header Bar */}
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              className="icon-btn mobile-menu-toggle"
              onClick={() => setMobileNavOpen(true)}
              title="Open Navigation"
            >
              <Menu size={18} />
            </button>

            <div className="breadcrumb">
              Workspace <span>/</span>{' '}
              <strong>
                {activeView === 'ledger' && 'Sessions Ledger'}
                {activeView === 'daily' && 'Daily Multi-Session Breakdown'}
                {activeView === 'weekly' && 'Weekly Workload Breakdown'}
                {activeView === 'monthly' && 'Monthly Aggregations'}
                {activeView === 'analytics' && 'Analytics & Visual Insights'}
                {activeView === 'bills' && 'Bills & Invoices Register'}
              </strong>
            </div>
          </div>

          {/* Active Sheet Selector Dropdown in Header (Visible to both Admin and Customer) */}
          <div className="header-sheet-selector">
            <div
              className="sheet-selector-badge"
              title="Active Google Sheet. All operations apply to this sheet."
            >
              <FileSpreadsheet size={16} className="sheet-badge-icon" />
              <div className="sheet-selector-info">
                <span className="sheet-selector-caption">Sheet</span>
                <select
                  className="header-sheet-dropdown"
                  value={activeSheetUrl}
                  onChange={(e) => {
                    if (e.target.value === '__manage__') {
                      setShowSheetModal(true)
                    } else {
                      handleSwitchSheet(e.target.value)
                    }
                  }}
                  disabled={syncing}
                >
                  {availableSheets.map((s, idx) => (
                    <option key={s.url} value={s.url}>
                      {s.name || `Sheet ${idx + 1}`} {s.isDefault ? '(Default)' : ''}
                    </option>
                  ))}
                  {isAdmin && (
                    <option value="__manage__">⚙️ Manage Sheets / Add URL...</option>
                  )}
                </select>
              </div>
              <span
                className={`sheet-live-indicator ${sheetConfig.isConnected ? 'online' : 'offline'}`}
                title={sheetConfig.isConnected ? 'Connected & Synced' : 'Offline'}
              />
            </div>
          </div>

          <div className="top-actions">
            {sheetConfig.isConnected && (
              <button
                className="secondary-btn"
                onClick={() => handleSyncWithGoogleSheets(activeSheetUrl)}
                disabled={syncing}
                title="Fetch updated data from Google Sheets"
              >
                <RefreshCw size={14} className={syncing ? 'spin-icon' : ''} />
                <span className="btn-text-responsive">{syncing ? 'Syncing...' : 'Sync Sheet'}</span>
              </button>
            )}

            {isAdmin ? (
              <button
                className="primary-btn"
                onClick={() => setShowAddModal(true)}
              >
                <Plus size={16} /> <span className="btn-text-responsive">Log Work Session</span>
              </button>
            ) : (
              <div className="customer-tag-pill" title="Read-only access. Entry creation and total money are restricted.">
                <Eye size={13} />
                <span>Customer View</span>
              </div>
            )}

            {/* Web-only Download App button (hidden in APK & installed PWA) */}
            {isWebBrowserOnly && (
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setShowInstallModal(true)}
                title="Download / Install on Android or iOS"
              >
                <Download size={14} />
                <span>Download App</span>
              </button>
            )}

            {/* About & Developer Info Header Menu Items */}
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowAboutModal(true)}
              title="About this application & features"
            >
              <Info size={14} />
              <span className="btn-text-responsive">About</span>
            </button>

            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowDeveloperModal(true)}
              title="Developer information & contact"
            >
              <Code2 size={14} />
              <span className="btn-text-responsive">Developer Info</span>
            </button>

            {/* Notification Bell Button with Red Dot / Counter */}
            <button
              type="button"
              className={`icon-btn notif-bell-btn ${activeNotifications.length > 0 ? 'has-alerts' : ''}`}
              onClick={() => setShowNotificationDrawer((prev) => !prev)}
              title={
                activeNotifications.length > 0
                  ? `${activeNotifications.length} active notification(s) — click to review`
                  : 'Notifications Center (No new alerts)'
              }
              aria-label="Open notifications"
            >
              <Bell size={16} />
              {activeNotifications.length > 0 && (
                <span className="bell-red-dot" />
              )}
            </button>

            {/* Logged in User Profile Pill in Topbar */}
            <div
              className="topbar-user-badge"
              title={`Logged in as ${userFullName} (${isAdmin ? 'Administrator' : 'Customer View'})`}
            >
              <div className="user-avatar-circle">
                {userFullName.charAt(0).toUpperCase()}
              </div>
              <div className="topbar-user-info">
                <span className="user-fullname-text">{userFullName}</span>
                <span className="user-role-subtext">{isAdmin ? 'Admin' : 'Customer'}</span>
              </div>
            </div>

            <button
              className="icon-btn logout-topbar-btn"
              onClick={handleLogout}
              title="Sign Out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <div className="content-wrap">
          {/* Read Access Notification if role !== admin */}
          {!isAdmin && (
            <div className="read-access-banner">
              <ShieldCheck size={16} />
              <span>
                <b>Customer Portal Mode:</b> Welcome, <b>{userFullName}</b>! You are logged in with view-only permissions. You can inspect all work sessions, daily, weekly, and monthly summaries, see hourly rates, and export work logs. Financial totals and entry creation are restricted to Administrator view.
              </span>
            </div>
          )}

          {/* Sync notification message banner if any */}
          {syncStatus && (
            <div className="alert-box success" style={{ marginBottom: '18px' }}>
              <RefreshCw size={14} />
              <span>{syncStatus}</span>
            </div>
          )}

          {/* Heading Section */}
          <section className="page-heading">
            <div>
              <div className="eyebrow-container">
                <span className="greeting-pill">
                  <span className="greeting-icon">{greetingInfo.icon}</span>
                  <strong>{greetingInfo.fullGreeting}!</strong>
                </span>
                <span className="eyebrow-dot">•</span>
                <p className="eyebrow">
                  {new Date().toLocaleDateString('en-IN', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
              <h1>Satish Servicenow Support</h1>
              <p className="subheading">
                {greetingInfo.dynamicMessage}
              </p>
            </div>
          </section>

          {/* SUMMARY CARDS (KPIs) - Role-Aware (Excludes earned money for Customer) */}
          {activeView !== 'analytics' && activeView !== 'bills' && activeView !== 'my-bills' && activeView !== 'my-invoices' && (
            <section className="summary-grid">
              <div className="summary-card highlight">
                <div className="card-top">
                  <span className="card-label">Effective Time</span>
                  <Clock size={16} color="#d4f0e4" />
                </div>
                <strong>{formatMinutes(totals.effectiveMinutes)}</strong>
                <small style={{ color: '#c7e8dc' }}>
                  {(totals.effectiveMinutes / 60).toFixed(1)} billable hrs after discounts
                </small>
              </div>

              <div className="summary-card">
                <div className="card-top">
                  <span className="card-label">Total Work Duration</span>
                  <span className="card-icon orange">
                    <Clock size={16} />
                  </span>
                </div>
                <strong>{formatMinutes(totals.totalMinutes)}</strong>
                <small style={{ color: '#88948c' }}>
                  Discount deducted: -{formatMinutes(totals.discountMinutes)}
                </small>
              </div>

              {isAdmin ? (
                <div className="summary-card">
                  <div className="card-top">
                    <span className="card-label">Net Final Earnings</span>
                    <span className="card-icon green">
                      <IndianRupee size={16} />
                    </span>
                  </div>
                  <strong style={{ color: '#0f6b61' }}>{formatRupees(totals.netMoney)}</strong>
                  <div style={{ display: 'flex', gap: '5px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        background: '#dcfce7',
                        color: '#166534',
                        padding: '2px 7px',
                        borderRadius: '4px',
                      }}
                      title="Pre-October 2026 earnings are 100% settled. October 2026+ verified via Bills sheet."
                    >
                      Paid: {formatRupees(settlementMetrics.totalSettledPaid)}
                    </span>
                    {settlementMetrics.totalPendingDue > 0 && (
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          background: '#fef3c7',
                          color: '#b45309',
                          padding: '2px 7px',
                          borderRadius: '4px',
                        }}
                        title="October 2026+ challan bills awaiting settlement"
                      >
                        Due: {formatRupees(settlementMetrics.totalPendingDue)}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="summary-card">
                  <div className="card-top">
                    <span className="card-label">Time Discount Deducted</span>
                    <span className="card-icon orange">
                      <Percent size={16} />
                    </span>
                  </div>
                  <strong style={{ color: '#b45309' }}>{formatMinutes(totals.discountMinutes)}</strong>
                  <small style={{ color: '#88948c' }}>
                    {totals.totalMinutes > 0
                      ? `${((totals.discountMinutes / totals.totalMinutes) * 100).toFixed(1)}% total duration discount`
                      : '0m discount applied'}
                  </small>
                </div>
              )}

              <div className="summary-card">
                <div className="card-top">
                  <span className="card-label">Logged Sessions</span>
                  <span className="card-icon blue">
                    <LayoutDashboard size={16} />
                  </span>
                </div>
                <strong>{filteredEntries.length}</strong>
                <small style={{ color: '#88948c' }}>
                  Across {new Set(filteredEntries.map((e) => e.client)).size} clients
                </small>
              </div>
            </section>
          )}

          {/* TOOLBAR & FILTERS */}
          <section className="toolbar">
            {/* View Switcher Tabs */}
            <div className="view-tabs">
              {!isAdmin && (
                <button
                  className={`view-tab-btn ${activeView === 'analytics' ? 'selected' : ''}`}
                  onClick={() => setActiveView('analytics')}
                >
                  <BarChart3 size={15} /> Analytics Dashboard
                </button>
              )}
              <button
                className={`view-tab-btn ${activeView === 'ledger' ? 'selected' : ''}`}
                onClick={() => setActiveView('ledger')}
              >
                <TableProperties size={15} /> All Sessions
              </button>
              <button
                className={`view-tab-btn ${activeView === 'daily' ? 'selected' : ''}`}
                onClick={() => setActiveView('daily')}
              >
                <CalendarDays size={15} /> Daily Breakdown ({dailySummaries.length})
              </button>
              <button
                className={`view-tab-btn ${activeView === 'weekly' ? 'selected' : ''}`}
                onClick={() => setActiveView('weekly')}
              >
                <CalendarRange size={15} /> Weekly Breakdown ({weeklySummaries.length})
              </button>
              <button
                className={`view-tab-btn ${activeView === 'monthly' ? 'selected' : ''}`}
                onClick={() => setActiveView('monthly')}
              >
                <Layers size={15} /> Monthly Summary ({monthlySummaries.length})
              </button>
              {isAdmin && (
                <button
                  className={`view-tab-btn ${activeView === 'analytics' ? 'selected' : ''}`}
                  onClick={() => setActiveView('analytics')}
                >
                  <BarChart3 size={15} /> Analytics Dashboard
                </button>
              )}
              {isAdmin ? (
                <button
                  className={`view-tab-btn ${activeView === 'bills' ? 'selected' : ''}`}
                  onClick={() => setActiveView('bills')}
                >
                  <Receipt size={15} /> Bills &amp; Invoices ({bills.length})
                </button>
              ) : (
                <>
                  <button
                    className={`view-tab-btn ${activeView === 'my-bills' ? 'selected' : ''}`}
                    onClick={() => setActiveView('my-bills')}
                  >
                    <Receipt size={15} /> My Bills ({myAssignedBillsCount})
                  </button>
                  <button
                    className={`view-tab-btn ${activeView === 'my-invoices' ? 'selected' : ''}`}
                    onClick={() => setActiveView('my-invoices')}
                  >
                    <FileText size={15} /> My Invoices ({myAssignedInvoicesCount})
                  </button>
                </>
              )}
            </div>

            {/* Filter controls */}
            {activeView !== 'analytics' && activeView !== 'bills' && activeView !== 'my-bills' && activeView !== 'my-invoices' && (
              <div className="toolbar-actions">
                {/* Period dropdown */}
                <select
                  className="period-select"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as typeof period)}
                >
                  <option value="All time">All Time</option>
                  <option value="Today">Today</option>
                  <option value="This week">This Week</option>
                  <option value="This month">This Month</option>
                  <option value="Custom">Custom Range</option>
                </select>

                {/* Custom Date Range inputs */}
                {period === 'Custom' && (
                  <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                    <input
                      type="date"
                      className="period-select"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                    />
                    <span style={{ fontSize: '11px', color: '#88948c' }}>to</span>
                    <input
                      type="date"
                      className="period-select"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                    />
                  </div>
                )}

                {/* Client filter: dropdown with search option OR string search input */}
                {!isClientSearchMode ? (
                  <select
                    className="client-select"
                    value={selectedClient}
                    onChange={(e) => handleClientSelectChange(e.target.value)}
                  >
                    <option value="All clients">All Clients ({clientsList.length})</option>
                    {clientsList.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__search__">🔍 Search client by name...</option>
                  </select>
                ) : (
                  <div className="filter-inline-search">
                    <Search size={14} />
                    <input
                      type="text"
                      placeholder="Type client name..."
                      value={clientSearchText}
                      onChange={(e) => setClientSearchText(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={handleResetClientSearch}
                      title="Back to dropdown"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

                {/* Project filter: dropdown with search option OR string search input */}
                {!isProjectSearchMode ? (
                  <select
                    className="client-select"
                    value={selectedProject}
                    onChange={(e) => handleProjectSelectChange(e.target.value)}
                  >
                    <option value="All projects">All Projects ({projectsList.length})</option>
                    {projectsList.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                    <option value="__search__">🔍 Search project by name...</option>
                  </select>
                ) : (
                  <div className="filter-inline-search">
                    <Search size={14} />
                    <input
                      type="text"
                      placeholder="Type project name..."
                      value={projectSearchText}
                      onChange={(e) => setProjectSearchText(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="clear-search-btn"
                      onClick={handleResetProjectSearch}
                      title="Back to dropdown"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* VIEW RENDERER */}
          {activeView === 'analytics' && (
            <AnalyticsView
              entries={entries}
              userRole={currentUser.role}
              availableClients={clientsList}
              availableProjects={projectsList}
              bills={bills}
              activeSheetUrl={activeSheetUrl}
              isConnected={sheetConfig.isConnected}
            />
          )}

          {activeView === 'bills' && isAdmin && (
            <BillsView
              bills={bills}
              userRole={currentUser.role}
              currentUser={currentUser}
              viewMode="all"
              sheetName={sheetConfig.sheetName}
              onUpdateBill={handleUpdateBill}
              onRequestPaymentStatusChange={handleCustomerPaymentRequest}
              onAcceptRequest={handleAcceptPaymentRequest}
              onRejectRequest={handleRejectPaymentRequest}
              onOpenCreateBill={() => setShowCreateBillModal(true)}
              onRefreshBills={() => handleSyncWithGoogleSheets(activeSheetUrl)}
              isSyncing={syncing}
              selectedBillIdToOpen={selectedBillIdToOpen}
              onClearSelectedBillIdToOpen={() => setSelectedBillIdToOpen(null)}
              currentPage={billsPage}
              totalCount={billsTotalCount}
              pageSize={PAGE_SIZE}
              hasMore={billsHasMore}
              loadingPage={loadingBillsPage}
              onPageChange={handleLoadBillsPage}
            />
          )}

          {activeView === 'my-bills' && (
            <BillsView
              bills={bills}
              userRole={currentUser.role}
              currentUser={currentUser}
              viewMode="my-bills"
              sheetName={sheetConfig.sheetName}
              onRequestPaymentStatusChange={handleCustomerPaymentRequest}
              onRefreshBills={() => handleSyncWithGoogleSheets(activeSheetUrl)}
              isSyncing={syncing}
              selectedBillIdToOpen={selectedBillIdToOpen}
              onClearSelectedBillIdToOpen={() => setSelectedBillIdToOpen(null)}
              currentPage={billsPage}
              totalCount={billsTotalCount}
              pageSize={PAGE_SIZE}
              hasMore={billsHasMore}
              loadingPage={loadingBillsPage}
              onPageChange={handleLoadBillsPage}
            />
          )}

          {activeView === 'my-invoices' && (
            <BillsView
              bills={bills}
              userRole={currentUser.role}
              currentUser={currentUser}
              viewMode="my-invoices"
              sheetName={sheetConfig.sheetName}
              onRefreshBills={() => handleSyncWithGoogleSheets(activeSheetUrl)}
              isSyncing={syncing}
              selectedBillIdToOpen={selectedBillIdToOpen}
              onClearSelectedBillIdToOpen={() => setSelectedBillIdToOpen(null)}
              currentPage={billsPage}
              totalCount={billsTotalCount}
              pageSize={PAGE_SIZE}
              hasMore={billsHasMore}
              loadingPage={loadingBillsPage}
              onPageChange={handleLoadBillsPage}
            />
          )}

          {activeView === 'daily' && (
            <DailyBreakdownView
              dailySummaries={dailySummaries}
              userRole={currentUser.role}
            />
          )}

          {activeView === 'weekly' && (
            <WeeklyBreakdownView
              weeklySummaries={weeklySummaries}
              userRole={currentUser.role}
            />
          )}

          {activeView === 'monthly' && (
            <MonthlyBreakdownView
              monthlySummaries={monthlySummaries}
              userRole={currentUser.role}
            />
          )}

          {activeView === 'ledger' && (
            <section className="ledger-section">
              <div className="section-header">
                <div>
                  <h2>Work Sessions Ledger</h2>
                  <p>All individual work logs with duration, discounts, and hourly rate.</p>
                </div>

                <div className="ledger-actions">
                  <div className="search-box">
                    <Search size={15} />
                    <input
                      placeholder="Search sessions..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div
                    className="export-menu"
                    ref={exportMenuRef}
                    onMouseEnter={() => setShowExportMenu(true)}
                    onMouseLeave={() => setShowExportMenu(false)}
                  >
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => setShowExportMenu((prev) => !prev)}
                      title="Click or hover to export sessions"
                    >
                      <Download size={15} /> Export
                    </button>
                    <div className={`export-options ${showExportMenu ? 'show' : ''}`}>
                      <button
                        type="button"
                        onClick={() => {
                          handleExportExcel()
                          setShowExportMenu(false)
                        }}
                      >
                        <Upload size={14} /> Excel Spreadsheet (.xlsx)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleExportPdf()
                          setShowExportMenu(false)
                        }}
                      >
                        <FileText size={14} /> PDF Report (.pdf)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="table-wrap ledger-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Client / Project</th>
                      <th>Description</th>
                      <th>Timing</th>
                      <th>Total Time</th>
                      <th>Discount</th>
                      <th>Effective</th>
                      <th>Rate</th>
                      {isAdmin && <th style={{ textAlign: 'right' }}>Gross (No Disc.)</th>}
                      {isAdmin && <th style={{ textAlign: 'right' }}>Net Payable</th>}
                      {isAdmin && <th style={{ textAlign: 'center' }}>Edit</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td>
                          <strong>{entry.date}</strong>
                          <small>
                            {new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-IN', {
                              weekday: 'short',
                            })}
                          </small>
                        </td>
                        <td>
                          <strong>{entry.client}</strong>
                          <small>{entry.project}</small>
                        </td>
                        <td style={{ maxWidth: '240px', color: '#57655c' }}>
                          {entry.description}
                        </td>
                        <td>
                          <span className="timing-pill">
                            {entry.startTime} - {entry.endTime}
                          </span>
                        </td>
                        <td>{formatMinutes(entry.totalMinutes)}</td>
                        <td>
                          {entry.discountMinutes > 0 ? (
                            <span className="discount-pill">
                              -{entry.discountMinutes}m {isAdmin && `(${formatRupees(entry.discountMoney)})`}
                            </span>
                          ) : (
                            <span style={{ color: '#97a399' }}>—</span>
                          )}
                        </td>
                        <td>
                          <strong style={{ color: '#0f6b61' }}>
                            {formatMinutes(entry.effectiveMinutes)}
                          </strong>
                        </td>
                        <td>₹{entry.rate}/hr</td>
                        {isAdmin && (
                          <td className="gross-cell">
                            {formatRupees(entry.moneyWithoutDiscount)}
                          </td>
                        )}
                        {isAdmin && (
                          <td className="amount-cell">
                            {formatRupees(entry.moneyWithDiscount)}
                          </td>
                        )}
                        {isAdmin && (
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => setEditingEntry(entry)}
                              title="Edit this session entry"
                              aria-label="Edit session"
                              style={{ padding: '5px', color: '#0f6b61' }}
                            >
                              <Pencil size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {filteredEntries.length === 0 && (
                  <div className="empty-state">
                    <SlidersHorizontal size={34} color="#859288" />
                    <strong>No sessions found</strong>
                    <span>
                      {entries.length === 0
                        ? isAdmin
                          ? 'Your ledger is clean. Click "Log Work Session" to add your first entry or connect your Google Sheet.'
                          : 'No sessions recorded in this sheet yet.'
                        : 'No entries match your active filters. Try changing client, date, or search keywords.'}
                    </span>
                    {isAdmin && entries.length === 0 && (
                      <button
                        className="primary-btn"
                        style={{ marginTop: '12px' }}
                        onClick={() => setShowAddModal(true)}
                      >
                        <Plus size={16} /> Log First Session
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="table-footer" style={{ flexWrap: 'wrap', gap: '10px' }}>
                <span>
                  Showing {filteredEntries.length} of {entries.length} loaded entries
                  {entriesTotalCount > entries.length ? ` (${entriesTotalCount} total in sheet)` : ''}
                </span>
                {sheetConfig.isConnected && (entriesPage > 1 || entriesHasMore || entriesTotalCount > PAGE_SIZE) && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      disabled={entriesPage <= 1 || loadingEntriesPage}
                      onClick={() => handleLoadEntriesPage(entriesPage - 1)}
                    >
                      Previous 10
                    </button>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#2b3d32' }}>
                      Page {entriesPage}
                      {entriesTotalCount > 0 ? ` of ${Math.max(1, Math.ceil(entriesTotalCount / PAGE_SIZE))}` : ''}
                    </span>
                    <button
                      type="button"
                      className="secondary-btn"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      disabled={!entriesHasMore || loadingEntriesPage}
                      onClick={() => handleLoadEntriesPage(entriesPage + 1)}
                    >
                      {loadingEntriesPage ? 'Loading...' : 'Next 10'}
                    </button>
                  </div>
                )}
                <span>
                  {sheetConfig.isConnected ? (
                    <>
                      <span
                        style={{
                          display: 'inline-block',
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          background: '#2e8b57',
                          marginRight: '6px',
                        }}
                      />
                      Synced with Google Sheets
                    </>
                  ) : (
                    <>
                      <span
                        style={{
                          display: 'inline-block',
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          background: '#c57242',
                          marginRight: '6px',
                        }}
                      />
                      Local cache only
                    </>
                  )}
                </span>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* MODALS */}

      {/* Add / Edit Entry Modal (Admin Only) */}
      {(showAddModal || editingEntry) && isAdmin && (
        <AddEntryModal
          key={editingEntry ? `edit-${editingEntry.id}` : 'add-new'}
          initialEntry={editingEntry}
          onClose={() => {
            setShowAddModal(false)
            setEditingEntry(null)
          }}
          onSave={editingEntry ? handleUpdateEntry : handleSaveEntry}
          existingClients={clientsList}
          existingProjects={projectsList}
          saving={savingEntry}
        />
      )}

      {/* Google Sheets Integration Guide & Setup Modal (Admin Only) */}
      {showSheetModal && isAdmin && (
        <GoogleSheetsModal
          config={sheetConfig}
          availableSheets={availableSheets}
          activeSheetUrl={activeSheetUrl}
          onSwitchSheet={handleSwitchSheet}
          onAddCustomSheet={(url, name) => {
            addCustomSheetUrl(url, name)
            setAvailableSheets(getAvailableSheets())
          }}
          onRemoveCustomSheet={(url) => {
            removeCustomSheetUrl(url)
            setAvailableSheets(getAvailableSheets())
          }}
          onSaveConfig={handleSaveSheetConfig}
          onClose={() => setShowSheetModal(false)}
          onSyncNow={() => handleSyncWithGoogleSheets(activeSheetUrl)}
        />
      )}

      {/* About Application, Developer Info & Download App Modals */}
      {showInstallModal && isWebBrowserOnly && (
        <InstallAppModal
          onClose={() => setShowInstallModal(false)}
          deferredPrompt={deferredInstallPrompt}
          onClearPrompt={() => setDeferredInstallPrompt(null)}
        />
      )}

      {showAboutModal && (
        <AboutAppModal onClose={() => setShowAboutModal(false)} />
      )}

      {showDeveloperModal && (
        <DeveloperInfoModal onClose={() => setShowDeveloperModal(false)} />
      )}

      {/* Create Bill Modal (Admin Only) */}
      {showCreateBillModal && isAdmin && (
        <ChallanModal
          entries={entries}
          initialClient={selectedClient}
          availableUsers={availableUsers}
          onClose={() => setShowCreateBillModal(false)}
          onSyncBill={handleSyncBill}
        />
      )}

      {/* Notification Center Slide-over Drawer */}
      <NotificationDrawer
        isOpen={showNotificationDrawer}
        onClose={() => setShowNotificationDrawer(false)}
        notifications={activeNotifications}
        currentUser={currentUser}
        isAdmin={isAdmin}
        onAcceptRequest={handleAcceptPaymentRequest}
        onRejectRequest={handleRejectPaymentRequest}
        onFilterChange={async (startDate?: string, endDate?: string) => {
          if (!activeSheetUrl || !sheetConfig.isConnected) return
          try {
            const res = await googleSheetsApi.getNotifications(activeSheetUrl, undefined, {
              limit: 10,
              offset: 0,
              startDate,
              endDate,
            })
            if (res.success && Array.isArray(res.notifications)) {
              saveNotificationsCache(res.notifications, activeSheetUrl)
            }
          } catch (err) {
            console.error('Failed to fetch filtered notifications:', err)
          }
        }}
        onOpenBill={(billId) => {
          const cleanId = String(billId || '').trim().toLowerCase()
          const target = bills.find(
            (b) => String(b.billId || '').trim().toLowerCase() === cleanId
          )

          if (isAdmin) {
            setActiveView('bills')
          } else {
            setActiveView('my-bills')
          }

          if (target) {
            const matchingNotif = activeNotifications.find(
              (n) => String(n.billId || '').trim().toLowerCase() === cleanId
            )
            const hasRealReq =
              matchingNotif?.paymentRequest &&
              matchingNotif.paymentRequest.status === 'pending' &&
              Boolean(matchingNotif.paymentRequest.description?.trim())

            const billToOpen: BillItem =
              hasRealReq && !target.paymentRequest
                ? { ...target, paymentRequest: matchingNotif.paymentRequest }
                : target

            setActiveModalBill(billToOpen)
            setShowNotificationDrawer(false)
          } else {
            setSelectedBillIdToOpen(billId)
            setShowNotificationDrawer(false)
          }
        }}
        onDismissNotification={async (id) => {
          const updated = notifications.filter((n) => n.id !== id)
          saveNotificationsCache(updated, activeSheetUrl)
          if (activeSheetUrl && sheetConfig.isConnected) {
            try {
              await googleSheetsApi.deleteNotification(activeSheetUrl, id)
            } catch (err) {
              console.error('Failed to delete notification:', err)
            }
          }
        }}
      />

      {/* Universal Bill Detail Form Modal (opened from notification drawer, table, etc.) */}
      {activeModalBill && (
        <BillDetailModal
          bill={activeModalBill}
          isCustomerView={!isAdmin}
          currentUser={currentUser}
          onClose={() => setActiveModalBill(null)}
          onRequestPaymentStatusChange={async (req) => {
            const ok = await handleCustomerPaymentRequest(req)
            if (ok) {
              const updated = bills.find(
                (b) => String(b.billId || '').trim().toLowerCase() === String(req.billId || '').trim().toLowerCase()
              )
              if (updated) {
                setActiveModalBill(updated)
              } else {
                setActiveModalBill(null)
              }
            }
            return ok
          }}
          onAcceptRequest={
            isAdmin
              ? async (b) => {
                await handleAcceptPaymentRequest(b)
                setActiveModalBill(null)
              }
              : undefined
          }
          onRejectRequest={
            isAdmin
              ? async (b) => {
                await handleRejectPaymentRequest(b)
                setActiveModalBill(null)
              }
              : undefined
          }
          onSaveBill={
            isAdmin
              ? async (updated) => {
                const ok = await handleUpdateBill(updated)
                if (ok) {
                  setActiveModalBill(updated)
                }
                return ok
              }
              : undefined
          }
        />
      )}

    </div>
  )
}
