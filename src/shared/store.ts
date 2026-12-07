import { defineStore } from 'pinia'
import { useLocalStorage } from '@vueuse/core'

export const useMainStore = defineStore('main', {
  state: () => ({
    isLoggedIn: false,
    username: null as null | string,
    server: null as null | string,
    error: null as null | Error,
    menuVisible: false,
    isAdmin: false,
    // bumped whenever server data changes under the views kept alive by App.vue, so they
    // are rebuilt rather than shown again as they were. see invalidateViews
    viewsEpoch: 0,
    artistAlbumSortOrder: useLocalStorage<'desc' | 'asc'>('settings.artistAlbumSortOrder', 'desc')
  }),
  actions: {
    setError(error: Error) {
      this.error = error
    },
    clearError() {
      this.error = null
    },
    /**
     * Call after changing something on the server. The views App.vue keeps alive for back
     * navigation fetched their data once, so otherwise going back to one shows it as it
     * was until the page is reloaded. The view on screen is left alone: it is the one
     * that made the change, and it updates itself.
     */
    invalidateViews() {
      this.viewsEpoch++
    },
    setLoginSuccess(username: string, server: string) {
      this.isLoggedIn = true
      this.username = username
      this.server = server
    },
    async loadUser() {
      // gates admin-only UI. failing closed is right: the server enforces this anyway,
      // and a hidden button beats one that always errors
      try {
        this.isAdmin = await this.api.isAdmin()
      } catch {
        this.isAdmin = false
      }
    },
    showMenu() {
      this.menuVisible = true
    },
    hideMenu() {
      this.menuVisible = false
    },
    toggleArtistAlbumSortOrder() {
      this.artistAlbumSortOrder = this.artistAlbumSortOrder === 'asc' ? 'desc' : 'asc'
    }
  },
})
