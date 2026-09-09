<template>
  <div>
    <Tiles square :allow-h-scroll="allowHScroll">
      <Tile
        v-for="item in items" :key="item.id"
        :to="{name: 'album', params: { id: item.id } }"
        :title="item.name"
        :image="item.image"
        :draggable="true" @dragstart="dragstart(item.id, $event)"
      >
        <template #text>
          <slot name="text" v-bind="item">
            <template v-for="(artist, index) in item.artists">
              <span v-if="index > 0" :key="artist.id" class="text-muted">, </span>
              <router-link :key="`${artist.id}-link`" :to="{name: 'artist', params: { id: artist.id }}" class="text-muted">
                {{ artist.name }}
              </router-link>
            </template>
          </slot>
        </template>
        <template #context-menu>
          <DropdownItem icon="play" @click="playNow(item.id)">
            Play
          </DropdownItem>
          <DropdownItem icon="plus" @click="playNext(item.id)">
            Play next
          </DropdownItem>
          <DropdownItem icon="plus" @click="playLater(item.id)">
            Add to queue
          </DropdownItem>
          <DropdownItem
            :icon="favourites[item.id] ? 'heart-fill' : 'heart'"
            @click="toggleFavourite(item.id)"
          >
            Favourite
          </DropdownItem>
          <DropdownItem v-if="collectionStore.supported" icon="stack" @click="addToCollection(item.id)">
            Add to collection
          </DropdownItem>
        </template>
      </Tile>
    </Tiles>
    <AddToCollectionModal :visible.sync="showAddToCollectionModal" :album-ids="selectedAlbumIds" />
  </div>
</template>
<script lang="ts">
  import { defineComponent } from 'vue'
  import AddToCollectionModal from '@/library/collection/AddToCollectionModal.vue'
  import { useCollectionStore } from '@/library/collection/store'
  import { useFavouriteStore } from '@/library/favourite/store'
  import { usePlayerStore } from '@/player/store'

  export default defineComponent({
    components: {
      AddToCollectionModal,
    },
    props: {
      items: { type: Array, required: true },
      allowHScroll: { type: Boolean, default: false },
    },
    setup() {
      return {
        collectionStore: useCollectionStore(),
        favouriteStore: useFavouriteStore(),
        playerStore: usePlayerStore(),
      }
    },
    data() {
      return {
        showAddToCollectionModal: false,
        selectedAlbumIds: [] as string[],
      }
    },
    computed: {
      favourites(): any {
        return this.favouriteStore.albums
      },
    },
    methods: {
      async playNow(id: string) {
        const album = await this.$api.getAlbumDetails(id)
        return this.playerStore.playTrackList(album.tracks!)
      },
      async playNext(id: string) {
        const album = await this.$api.getAlbumDetails(id)
        return this.playerStore.setNextInQueue(album.tracks!)
      },
      async playLater(id: string) {
        const album = await this.$api.getAlbumDetails(id)
        return this.playerStore.addToQueue(album.tracks!)
      },
      toggleFavourite(id: string) {
        return this.favouriteStore.toggle('album', id)
      },
      addToCollection(id: string) {
        this.selectedAlbumIds = [id]
        this.showAddToCollectionModal = true
      },
      dragstart(id: string, event: any) {
        event.dataTransfer.setData('application/x-album-id', id)
      },
    }
  })
</script>
