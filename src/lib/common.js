import { DEFAULT_GEMINI_MODEL, DEFAULT_MODEL, DEFAULT_PROVIDER } from '../../shared/models'
import { uid } from './ids'

export function newBuild() {
  const now = Date.now()
  return {
    id: uid(), createdAt: now, updatedAt: now,
    customer: { name: '', phone: '', email: '' },
    vehicle: { year: '', make: '', model: '', trim: '', color: '', platform: 'jl4' },
    photos: {}, items: [], custom: [], renders: {}, notes: '',
  }
}

// The shop's own details, used on the printout until someone types others in Settings.
const SHOP = { shopAddress: '7917 Red Granite Loop, Colorado Springs, CO 80939', shopPhone: '(719) 633-2470' }

/** Saved settings on top of the defaults; blank shop details fall back to the shop's own. */
export function withDefaults(saved = {}) {
  const s = { ...DEFAULT_SETTINGS, ...saved }
  for (const k of Object.keys(SHOP)) if (!String(s[k] || '').trim()) s[k] = SHOP[k]
  return s
}

export const DEFAULT_SETTINGS = {
  provider: DEFAULT_PROVIDER, // 'auto' | 'gemini' | 'fal'
  geminiModel: DEFAULT_GEMINI_MODEL,
  geminiModelOverride: '',
  modelId: DEFAULT_MODEL, // fal.ai model
  endpointOverrides: {},
  variants: 2,
  passcode: '',
  laborRate: 150,
  taxRate: 0,
  taxParts: true,
  shopName: '3D Offroad',
  shopAddress: SHOP.shopAddress,
  shopPhone: SHOP.shopPhone,
  shopEmail: '',
  shopWebsite: '',
  logo: '', // data URL uploaded in Settings; blank = the built-in 3D Offroad logo
  logoDark: true, // logo is light-colored and needs a dark plate behind it on white paper
  terms: '',
  signature: true,
  disclaimer: 'Renderings are concept images made from your vehicle photos to show the planned build. Final appearance, fitment and stance may vary. Prices are estimates valid for 30 days and do not include taxes or fees unless shown.',
}
