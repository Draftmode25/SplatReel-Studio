// This layer is independent of the renderer, so legal notices remain available without WebGL.
const get = (id) => document.getElementById(id)
const consentKey = 'splatreel.analytics.v1'
const lifetime = 180 * 86400000
const production = !__OFFLINE__ && location.origin === 'https://splatreel.com'
const phone =
  /iPhone|iPod|Windows Phone|Android.*Mobile/i.test(navigator.userAgent) ||
  (navigator.userAgentData?.mobile === true &&
    Math.min(screen.width, screen.height) < 600 &&
    !/iPad|Tablet/i.test(navigator.userAgent))
const dialog = () => get('siteDialog')
let installPrompt, expiryTimer
let choice = null

function storedChoice() {
  try {
    const c = JSON.parse(localStorage.getItem(consentKey))
    if (
      c &&
      typeof c.allow === 'boolean' &&
      c.expires > Date.now() &&
      c.expires <= Date.now() + lifetime
    )
      return c
  } catch {}
  return null
}
function forgetAnalytics() {
  get('statisticsFrame')?.remove()
  let cookies = ''
  try {
    cookies = document.cookie
  } catch {
    return
  }
  for (const item of cookies.split(';')) {
    const name = item.split('=')[0].trim()
    if (!/^_ga(?:_|$)/.test(name)) continue
    for (const suffix of ['', '; Domain=splatreel.com'])
      document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax' + suffix
  }
}
function syncConsent() {
  clearTimeout(expiryTimer)
  choice = storedChoice()
  const enabled = choice?.allow === true
  get('analyticsInvite').hidden = Boolean(choice) || phone
  get('choiceState').textContent = enabled ? 'Optional analytics are on.' : 'Optional analytics are off.'
  if (!enabled) forgetAnalytics()
  else if (!get('statisticsFrame') && navigator.onLine) {
    const f = document.createElement('iframe')
    f.hidden = true
    f.id = 'statisticsFrame'
    f.title = 'Optional traffic statistics'
    f.referrerPolicy = 'no-referrer'
    f.src = './statistics.html'
    document.body.append(f)
  }
  if (choice)
    expiryTimer = setTimeout(syncConsent, Math.min(2147483000, Math.max(0, choice.expires - Date.now())))
}
function decide(allow) {
  if (!production) return
  if (!allow) forgetAnalytics()
  try {
    localStorage.setItem(consentKey, JSON.stringify({ allow, expires: Date.now() + lifetime }))
  } catch {
    get('analyticsInvite').hidden = true
    get('choiceState').textContent = 'Storage unavailable. Analytics are off for this visit.'
    return
  }
  syncConsent()
  dialog().close()
}
function openNotice(tab) {
  const item = get(tab)
  for (const section of dialog().querySelectorAll('article')) section.hidden = section !== item
  dialog().setAttribute('aria-label', item.querySelector('h1').textContent)
  if (!dialog().open) dialog().showModal()
  get('noticeBody').scrollTop = 0
  get('noticeClose').focus({ preventScroll: true })
}
function install() {
  if (__OFFLINE__ || !window.isSecureContext) return
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
  if (phone || matchMedia('(display-mode: standalone)').matches) return
  const btn = get('installApp')
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    installPrompt = e
    btn.hidden = false
  })
  btn.onclick = async () => {
    if (!installPrompt) return
    const prompt = installPrompt
    installPrompt = null
    btn.hidden = true
    await prompt.prompt()
  }
  window.addEventListener('appinstalled', () => {
    btn.hidden = true
    installPrompt = null
  })
}
export function setupSite(start) {
  for (const link of dialog().querySelectorAll('a[href^="https:"]')) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
  for (const button of document.querySelectorAll('[data-notice]'))
    button.onclick = () => openNotice(button.dataset.notice)
  get('noticeClose').onclick = () => dialog().close()
  if (production) {
    for (const el of document.querySelectorAll('[data-analytics]')) el.hidden = false
    for (const el of document.querySelectorAll('[data-consent]'))
      el.onclick = () => decide(el.dataset.consent === 'yes')
    syncConsent()
    if (location.hash === '#cookies') openNotice('noticeChoice')
    window.addEventListener('storage', (e) => {
      if (e.key === consentKey || !e.key) syncConsent()
    })
    window.addEventListener('pageshow', syncConsent)
    window.addEventListener('online', syncConsent)
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncConsent()
    })
  }
  install()
  if (phone) {
    document.body.classList.add('phone')
    get('welcome').setAttribute('aria-labelledby', 'phoneTitle')
    get('phoneContinue').onclick = () => {
      document.body.classList.remove('phone')
      get('welcome').setAttribute('aria-labelledby', 'introTitle')
      start()
    }
  } else start()
}
