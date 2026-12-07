// One data API for the app: the shop database when Supabase is configured, browser storage otherwise.
import * as local from './dbLocal'
import * as remote from './dbCloud'
import { cloud } from './supabase'

const impl = cloud ? remote : local
export { uid } from './ids'
export { newBuild, DEFAULT_SETTINGS } from './common'
export { cloud }
export const listBuilds = (...a) => impl.listBuilds(...a)
export const getBuild = (...a) => impl.getBuild(...a)
export const saveBuild = (...a) => impl.saveBuild(...a)
export const deleteBuild = (...a) => impl.deleteBuild(...a)
export const listCatalog = (...a) => impl.listCatalog(...a)
export const savePart = (...a) => impl.savePart(...a)
export const getSettings = (...a) => impl.getSettings(...a)
export const saveSettings = (...a) => impl.saveSettings(...a)
export const listTemplates = (...a) => impl.listTemplates(...a)
export const saveTemplate = (...a) => impl.saveTemplate(...a)
export const deleteTemplate = (...a) => impl.deleteTemplate(...a)
export const listShares = (...a) => impl.listShares(...a)
export const createShare = (...a) => impl.createShare(...a)
export const revokeShare = (...a) => impl.revokeShare(...a)
export const listPickLists = (...a) => impl.listPickLists(...a)
