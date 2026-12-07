import { defineStore } from 'pinia'
import { orderBy } from 'lodash-es'
import { Collection, SubsonicError, UnsupportedOperationError } from '@/shared/api'
import { useMainStore } from '@/shared/store'

/**
 * Navidrome answers 501, gonic's fallback route answers code 70, and other servers use
 * the generic codes for an endpoint they've never heard of.
 */
function isUnsupported(err: unknown): boolean {
  if (err instanceof UnsupportedOperationError) {
    return true
  }
  return err instanceof SubsonicError && [0, 30, 70].includes(Number(err.code))
}

export const useCollectionStore = defineStore('collection', {
  state: () => ({
    collections: null as null | Collection[],
    // false once the server tells us it doesn't do collections, so the UI can hide itself
    supported: true,
  }),
  actions: {
    async load() {
      try {
        const result = await this.api.getCollections()
        this.collections = orderBy(result, 'name')
      } catch (err) {
        // an older gonic, or another subsonic server entirely. a network or server error
        // must not latch this off, or the feature stays hidden for the whole session
        if (isUnsupported(err)) {
          this.supported = false
          this.collections = []
          return
        }
        throw err
      }
    },
    async create(name: string, albumIds: string[] = []) {
      const created = await this.api.createCollection(name, albumIds)
      this.collections = orderBy([...(this.collections || []), created], 'name')
      useMainStore().invalidateViews()
      return created
    },
    async update(id: string, patch: { name?: string, comment?: string, isPublic?: boolean, albumIds?: string[] }) {
      await this.api.updateCollection(id, patch)
      const collection = this.collections?.find(x => x.id === id)
      if (collection) {
        if (patch.name !== undefined) collection.name = patch.name
        if (patch.comment !== undefined) collection.comment = patch.comment
        if (patch.isPublic !== undefined) collection.isPublic = patch.isPublic
        if (patch.albumIds !== undefined) collection.albumCount = patch.albumIds.length
        collection.updatedAt = new Date().toISOString()
        this.collections = orderBy(this.collections!, 'name')
      }
      useMainStore().invalidateViews()
      if (patch.albumIds !== undefined) {
        // the mosaic keeps its id when the albums change, only its token moves, so the
        // tiles need the server's new one
        await this.load()
      }
    },
    async addAlbums(id: string, albumIds: string[]) {
      // the api takes a full ordered replace, so append to what's already there
      const existing = await this.api.getCollection(id)
      const current = (existing.albums || []).map(a => a.id)
      const merged = [...current, ...albumIds.filter(albumId => !current.includes(albumId))]
      await this.update(id, { albumIds: merged })
      return merged.length - current.length
    },
    /** An album's cover changed, so the mosaic of every collection holding it did too. */
    async coverArtChanged() {
      if (this.supported && this.collections !== null) {
        await this.load()
      }
    },
    async delete(id: string) {
      await this.api.deleteCollection(id)
      this.collections = (this.collections || []).filter(c => c.id !== id)
      useMainStore().invalidateViews()
    },
  },
})
