<template>
  <ContentLoader v-slot :loading="collection == null">
    <Hero :image="collection.image">
      <small>Collection</small>
      <h1 class="display-5 fw-bold">
        {{ collection.name }}
      </h1>

      <div class="d-flex flex-wrap align-items-center">
        <span class="text-nowrap">
          <strong>{{ collection.albumCount }}</strong> albums
        </span>
        <span class="mx-2">•</span>
        <span class="text-nowrap">
          <strong>{{ collection.trackCount }}</strong> tracks
        </span>
        <span class="mx-2">•</span>
        <strong>{{ formatDuration(collection.duration) }}</strong>
        <template v-if="collection.isPublic">
          <span class="mx-2">•</span>
          <span class="badge bg-secondary rounded-pill">Public</span>
        </template>
      </div>

      <OverflowFade v-if="collection.comment" class="mt-3">
        {{ collection.comment }}
      </OverflowFade>

      <div class="text-nowrap mt-3">
        <b-button variant="light" :disabled="tracks.length === 0" class="me-2" @click="playNow">
          <Icon icon="play" /> Play
        </b-button>
        <b-button variant="transparent" class="me-2" :disabled="tracks.length === 0" title="Shuffle" @click="shuffleNow">
          <Icon icon="shuffle" />
        </b-button>
        <OverflowMenu variant="transparent" class="ms-auto">
          <DropdownItem icon="edit" @click="showEditModal = true">
            Edit
          </DropdownItem>
          <hr class="dropdown-divider">
          <DropdownItem icon="x" variant="danger" @click="deleteCollection()">
            Delete
          </DropdownItem>
        </OverflowMenu>
      </div>
    </Hero>

    <!-- one block per album rather than a flat track list: the album order *is* the
         collection, so it has to be visible and editable -->
    <div v-if="albums.length > 0" class="mt-3">
      <div v-for="(album, index) in albums" :key="album.id" class="mb-4">
        <div class="d-flex align-items-center mb-2">
          <router-link :to="{name: 'album', params: { id: album.id }}" class="me-3">
            <img v-if="album.image" :src="album.image" width="64" height="64" class="rounded">
          </router-link>
          <div class="flex-grow-1 min-width-0">
            <router-link :to="{name: 'album', params: { id: album.id }}" class="d-block text-truncate fw-bold">
              {{ album.name }}
            </router-link>
            <span class="text-muted text-truncate d-block">
              <span v-for="(artist, i) in album.artists" :key="artist.id">
                <span v-if="i > 0">, </span>
                <router-link :to="{name: 'artist', params: { id: artist.id }}">{{ artist.name }}</router-link>
              </span>
            </span>
          </div>
          <b-button variant="transparent" title="Move up" :disabled="index === 0" @click="move(index, -1)">
            <Icon icon="arrow-up" />
          </b-button>
          <b-button variant="transparent" title="Move down" :disabled="index === albums.length - 1" @click="move(index, 1)">
            <Icon icon="arrow-down" />
          </b-button>
          <OverflowMenu variant="transparent">
            <DropdownItem icon="play" @click="playAlbum(album)">
              Play
            </DropdownItem>
            <hr class="dropdown-divider">
            <DropdownItem icon="x" variant="danger" @click="removeAlbum(index)">
              Remove
            </DropdownItem>
          </OverflowMenu>
        </div>
        <TrackList :tracks="tracksFor(album.id)" no-album />
      </div>
    </div>
    <EmptyIndicator v-else />

    <EditModal :visible.sync="showEditModal" :item="collection" @confirm="updateCollection">
      <template #title>
        Edit collection
      </template>
      <template #default="{ item }">
        <div class="mb-3">
          <label class="form-label">Name</label>
          <input v-model="item.name" class="form-control" type="text">
        </div>
        <div class="mb-3">
          <label class="form-label">Comment</label>
          <textarea v-model="item.comment" class="form-control" />
        </div>
        <div class="mb-3">
          <label class="form-label">Public</label>
          <SwitchInput v-model="item.isPublic" />
        </div>
      </template>
    </EditModal>
  </ContentLoader>
</template>
<script lang="ts">
  import { defineComponent } from 'vue'
  import TrackList from '@/library/track/TrackList.vue'
  import EditModal from '@/shared/components/EditModal.vue'
  import SwitchInput from '@/shared/components/SwitchInput.vue'
  import OverflowFade from '@/shared/components/OverflowFade.vue'
  import { useCollectionStore } from '@/library/collection/store'
  import { usePlayerStore } from '@/player/store'
  import { formatDuration } from '@/shared/utils'
  import { Album, Collection } from '@/shared/api'

  export default defineComponent({
    components: {
      OverflowFade,
      SwitchInput,
      TrackList,
      EditModal,
    },
    props: {
      id: { type: String, required: true }
    },
    setup() {
      return {
        collectionStore: useCollectionStore(),
        playerStore: usePlayerStore(),
        formatDuration,
      }
    },
    data() {
      return {
        collection: null as null | Collection,
        showEditModal: false,
      }
    },
    computed: {
      albums(): Album[] {
        return this.collection?.albums ?? []
      },
      tracks(): any[] {
        return this.collection?.tracks ?? []
      },
    },
    watch: {
      id: {
        immediate: true,
        handler(value: string) {
          this.collection = null
          this.$api.getCollection(value).then(collection => {
            this.collection = collection
          })
        }
      }
    },
    methods: {
      tracksFor(albumId: string) {
        return this.tracks.filter(track => track.albumId === albumId)
      },
      playNow() {
        return this.playerStore.playNow(this.tracks)
      },
      shuffleNow() {
        return this.playerStore.shuffleNow(this.tracks)
      },
      playAlbum(album: Album) {
        return this.playerStore.playNow(this.tracksFor(album.id))
      },
      // there's no sortable library in the app, so reordering is one step at a time
      move(index: number, delta: number) {
        const albums = [...this.albums]
        const [moved] = albums.splice(index, 1)
        albums.splice(index + delta, 0, moved)
        return this.saveAlbums(albums)
      },
      removeAlbum(index: number) {
        const albums = [...this.albums]
        albums.splice(index, 1)
        return this.saveAlbums(albums)
      },
      async saveAlbums(albums: Album[]) {
        this.collection!.albums = albums
        this.collection!.albumCount = albums.length
        await this.collectionStore.update(this.id, { albumIds: albums.map(a => a.id) })
        // re-read so the track expansion and the mosaic match the new order
        this.collection = await this.$api.getCollection(this.id)
      },
      async updateCollection(value: Collection) {
        this.collection = { ...this.collection!, ...value }
        return this.collectionStore.update(this.id, {
          name: value.name,
          comment: value.comment,
          isPublic: value.isPublic,
        })
      },
      deleteCollection() {
        return this.collectionStore.delete(this.id).then(() => {
          this.$router.replace({ name: 'collections' })
        })
      },
    }
  })
</script>
<style scoped>
  .min-width-0 {
    min-width: 0;
  }
</style>
