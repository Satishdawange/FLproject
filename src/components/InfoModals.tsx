import React, { useState } from 'react'
import {
  X,
  Info,
  Code2,
  Mail,
  Heart,
  Sparkles,
  Clock,
  BarChart3,
  Receipt,
  FileSpreadsheet,
  ShieldCheck,
  CalendarRange,
  Smartphone,
  Download,
  Share,
  CheckCircle2,
  Copy,
} from 'lucide-react'

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

interface ModalProps {
  onClose: () => void
}

interface InstallAppModalProps extends ModalProps {
  deferredPrompt: BeforeInstallPromptEvent | null
  onClearPrompt: () => void
}

export const AboutAppModal: React.FC<ModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal"
        style={{ maxWidth: '660px', width: '95%' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: '#e7f4ef',
                color: '#0f6b61',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Info size={18} />
            </div>
            <div>
              <p className="eyebrow" style={{ color: '#0f6b61', margin: 0 }}>
                Application Overview
              </p>
              <h2 style={{ margin: 0 }}>About This Application</h2>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close About dialog">
            <X size={18} />
          </button>
        </div>

        <div
          className="challan-modal-body"
          style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #eef8f5 0%, #f7fbf9 100%)',
              border: '1px solid #cce6dc',
              borderRadius: '10px',
              padding: '14px 16px',
            }}
          >
            <strong style={{ color: '#0f6b61', fontSize: '14px', display: 'block', marginBottom: '6px' }}>
              Satish Servicenow Support — Time &amp; Billing Portal
            </strong>
            <p style={{ margin: 0, fontSize: '13px', color: '#2b3d32', lineHeight: 1.55 }}>
              A dedicated workspace for tracking ServiceNow support &amp; consulting sessions, managing
              time discounts, generating client bills and invoices, and visualizing productivity —
              powered by Google Sheets as a live, zero-cost cloud database.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <Clock size={15} /> Work Sessions Ledger
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Log, edit (Admin), search, and filter sessions by timeframe, client, and project with
                10-record pagination and Excel/PDF export.
              </p>
            </div>

            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <CalendarRange size={15} /> Daily, Weekly &amp; Monthly Views
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Automatic multi-session grouping by day, Monday–Sunday week, and month with gross,
                discount, and effective minutes calculated automatically.
              </p>
            </div>

            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <BarChart3 size={15} /> Analytics &amp; Visual Insights
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Interactive workload trends, client &amp; project breakdowns, and settlement KPIs —
                defaulting to Last 7 Days with on-demand timeframe loading.
              </p>
            </div>

            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <Receipt size={15} /> Bills, Invoices &amp; Approvals
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Generate bills, download itemized PDF statements, track Half/Fully Paid statuses, and
                handle customer payment status change requests with admin approval.
              </p>
            </div>

            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <FileSpreadsheet size={15} /> Google Sheets Integration
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Uses a single rolling <code>sessions</code> tab (auto-trims oldest row at 990 rows),
                plus <code>Bills</code>, <code>Users</code>, and <code>Notifications</code> tabs.
              </p>
            </div>

            <div style={{ border: '1px solid #e3ebe5', borderRadius: '10px', padding: '12px', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#0f6b61', fontWeight: 700, fontSize: '13px', marginBottom: '5px' }}>
                <ShieldCheck size={15} /> Role-Based Access
              </div>
              <p style={{ margin: 0, fontSize: '12px', color: '#536459', lineHeight: 1.45 }}>
                Admins manage sessions, rates, and bills; Members/Customers have read-only access
                and can submit payment status requests for their assigned bills.
              </p>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <span className="muted">Satish Servicenow Support Portal • v2.0.0</span>
          <button type="button" className="primary-btn" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  )
}

export const DeveloperInfoModal: React.FC<ModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal"
        style={{ maxWidth: '520px', width: '95%' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: '#e7f4ef',
                color: '#0f6b61',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Code2 size={18} />
            </div>
            <div>
              <p className="eyebrow" style={{ color: '#0f6b61', margin: 0 }}>
                Creator &amp; Support
              </p>
              <h2 style={{ margin: 0 }}>Developer Info</h2>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close Developer Info dialog">
            <X size={18} />
          </button>
        </div>

        <div
          className="challan-modal-body"
          style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #0f6b61 0%, #198772 100%)',
              color: '#ffffff',
              borderRadius: '12px',
              padding: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              SD
            </div>
            <div>
              <div style={{ fontSize: '16px', fontWeight: 700 }}>Satish Trambak Dawange</div>
              <div style={{ fontSize: '12.5px', opacity: 0.9, marginTop: '2px' }}>
                Application Developer &amp; ServiceNow Consultant
              </div>
              <div
                style={{
                  display: 'inline-block',
                  marginTop: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  background: 'rgba(255,255,255,0.2)',
                  padding: '2px 8px',
                  borderRadius: '999px',
                }}
              >
                App Version: v2.0.0
              </div>
            </div>
          </div>

          <div
            style={{
              border: '1px solid #e3ebe5',
              borderRadius: '10px',
              padding: '14px',
              background: '#fbfdfb',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f6b61', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={14} /> Reach Out to Us
            </div>
            <p style={{ margin: 0, fontSize: '12.5px', color: '#46574c', lineHeight: 1.5 }}>
              Have a question, feature idea, or need ServiceNow consulting &amp; custom portal support?
              Feel free to drop an email anytime:
            </p>
            <a
              href="mailto:satishdawange5@gmail.com"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 12px',
                borderRadius: '8px',
                background: '#eef8f5',
                border: '1px solid #cbe5dc',
                color: '#0f6b61',
                fontWeight: 700,
                fontSize: '13px',
                textDecoration: 'none',
                width: 'fit-content',
              }}
            >
              <Mail size={14} /> satishdawange5@gmail.com
            </a>
          </div>

          <div
            style={{
              borderRadius: '10px',
              padding: '12px 14px',
              background: '#fff8f6',
              border: '1px solid #f5d8d0',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
            }}
          >
            <Heart size={16} color="#d94848" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ fontSize: '12.5px', color: '#4c2c27', lineHeight: 1.5 }}>
              <strong>Made with love</strong> — Crafted with care, clarity, and attention to detail
              to make everyday session tracking and billing effortless. Thank you for being part of
              this journey!
              <span style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '6px', color: '#0f6b61' }}>
                <Sparkles size={13} />
              </span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <span className="muted">Version 2.0.0 • Made with ❤️ by Satish</span>
          <button type="button" className="primary-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  onClose,
  deferredPrompt,
  onClearPrompt,
}) => {
  const [selectedPlatform, setSelectedPlatform] = useState<'none' | 'android' | 'ios'>('none')
  const [androidStatus, setAndroidStatus] = useState<string | null>(null)
  const [copiedUrl, setCopiedUrl] = useState(false)

  const handleInstallAndroid = async () => {
    setSelectedPlatform('android')
    setAndroidStatus(null)

    const envApkUrl = (import.meta.env.VITE_ANDROID_APK_URL as string | undefined)?.trim()

    // 1. If a hosted APK URL is configured, trigger direct APK download
    if (envApkUrl) {
      const a = document.createElement('a')
      a.href = envApkUrl
      a.download = 'satish-support.apk'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setAndroidStatus('Downloading Android APK...')
      return
    }

    // 2. Check if /satish-support.apk is bundled in public/
    try {
      const headRes = await fetch('/satish-support.apk', { method: 'HEAD' })
      const contentType = headRes.headers.get('content-type') || ''
      if (headRes.ok && !contentType.includes('text/html')) {
        const a = document.createElement('a')
        a.href = '/satish-support.apk'
        a.download = 'satish-support.apk'
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setAndroidStatus('Downloading Android APK (satish-support.apk)...')
        return
      }
    } catch {
      // Fall back to PWA install prompt
    }

    // 3. Trigger native browser PWA install prompt if available
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        onClearPrompt()
        if (choice.outcome === 'accepted') {
          setAndroidStatus('App installation started on your Android device!')
        } else {
          setAndroidStatus('Installation cancelled. You can tap Install on Android anytime.')
        }
        return
      } catch {
        // Fallback below
      }
    }

    // 4. Manual browser fallback if prompt was not triggered yet
    setAndroidStatus(
      'Tap your browser menu (⋮) in Chrome/Edge and select "Install app" or "Add to Home screen".'
    )
  }

  const handleInstallIos = () => {
    setSelectedPlatform('ios')
  }

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopiedUrl(true)
      setTimeout(() => setCopiedUrl(false), 2500)
    } catch {
      // Ignore clipboard errors
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal"
        style={{ maxWidth: '520px', width: '95%' }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: '#e7f4ef',
                color: '#0f6b61',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Download size={18} />
            </div>
            <div>
              <p className="eyebrow" style={{ color: '#0f6b61', margin: 0 }}>
                Mobile App Installation
              </p>
              <h2 style={{ margin: 0 }}>Download &amp; Install App</h2>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close Download dialog">
            <X size={18} />
          </button>
        </div>

        <div
          className="challan-modal-body"
          style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '14px' }}
        >
          <p style={{ margin: 0, fontSize: '13px', color: '#46574c', lineHeight: 1.5 }}>
            Choose your device platform below to install <strong>Satish Support</strong> directly
            on your phone:
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <button
              type="button"
              onClick={handleInstallAndroid}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '6px',
                padding: '14px',
                borderRadius: '12px',
                border: selectedPlatform === 'android' ? '2px solid #0f6b61' : '1px solid #d5e2da',
                background: selectedPlatform === 'android' ? '#eef8f5' : '#ffffff',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0f6b61', fontWeight: 700, fontSize: '14px' }}>
                <Smartphone size={18} /> Install in Android
              </div>
              <span style={{ fontSize: '12px', color: '#56695e', lineHeight: 1.4 }}>
                Downloads APK or triggers instant Android app installation.
              </span>
            </button>

            <button
              type="button"
              onClick={handleInstallIos}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: '6px',
                padding: '14px',
                borderRadius: '12px',
                border: selectedPlatform === 'ios' ? '2px solid #0f6b61' : '1px solid #d5e2da',
                background: selectedPlatform === 'ios' ? '#eef8f5' : '#ffffff',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0f6b61', fontWeight: 700, fontSize: '14px' }}>
                <Share size={18} /> Install in iOS
              </div>
              <span style={{ fontSize: '12px', color: '#56695e', lineHeight: 1.4 }}>
                Install as a full-screen iOS Web App via Safari.
              </span>
            </button>
          </div>

          {selectedPlatform === 'android' && androidStatus && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: '#eef8f5',
                border: '1px solid #b9dfd1',
                color: '#184b3e',
                fontSize: '12.5px',
                lineHeight: 1.5,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
              }}
            >
              <CheckCircle2 size={16} color="#0f6b61" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{androidStatus}</span>
            </div>
          )}

          {selectedPlatform === 'ios' && (
            <div
              style={{
                padding: '14px',
                borderRadius: '10px',
                background: '#f7fbf9',
                border: '1px solid #cce6dc',
                fontSize: '12.5px',
                color: '#22382e',
                lineHeight: 1.55,
              }}
            >
              <strong style={{ display: 'block', color: '#0f6b61', marginBottom: '8px' }}>
                Install on iPhone / iPad (Safari):
              </strong>
              <ol style={{ margin: '0 0 10px', paddingLeft: '18px' }}>
                <li>
                  Open this web app in <strong>Safari</strong>.
                </li>
                <li>
                  Tap the <strong>Share</strong> icon (square with upward arrow) at the bottom bar.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </li>
              </ol>
              <button
                type="button"
                className="secondary-btn"
                onClick={handleCopyUrl}
                style={{ fontSize: '12px', padding: '6px 10px' }}
              >
                <Copy size={13} /> {copiedUrl ? 'URL Copied!' : 'Copy App URL for Safari'}
              </button>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <span className="muted">Web App • Android • iOS</span>
          <button type="button" className="primary-btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
