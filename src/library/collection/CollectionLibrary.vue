<template>
  <div>
    <div class="d-flex justify-content-between align-items-center mb-3">
      <ul class="nav-underlined">
        <li>
          <router-link :to="{... $route, params: {... $route.params, sort: null }}">
            Recently added
          </router-link>
        </li>
        <li>
          <router-link :to="{... $route, params: {... $route.params, sort: 'a-z' }}">
            A-Z
          </router-link>
        </li>
      </ul>
      <b-button variant="link" :disabled="!store.supported" @click="showAddModal = true">
        <Icon icon="plus" />
      </b-button>
    </div>
    <div v-if="!store.supported" class="text-muted">
      This server doesn't support collections.
    </div>
    <Tiles v-else-if="items.length > 0" square>
      <Tile
        v-for="item in items" :key="item.id"
        :image="item.image"
        :to="{name: 'collection', params: { id: item.id } }"
        :title="item.name"
        @dragover.native="onDragover" @drop.native="onDrop(item.id, $event)">
        <template #text>
          <strong>{{ item.albumCount }}</strong> albums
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
        </template>
      </Tile>
    </Tiles>
    <EmptyIndicator v-else />
    <CreateCollectionModal :visible.sync="showAddModal" />
  </div>
</template>
<script lang="ts">
  import { computed, defineComponent, ref } from 'vue'
  import { orderBy } from 'lodash-es'
  import CreateCollectionModal from '@/library/collection/CreateCollectionModal.vue'
  import { useCollectionStore } from '@/library/collection/store'
  import { usePlayerStore } from '@/player/store'

  export default defineComponent({
    components: {
      CreateCollectionModal,
    },
    props: {
      sort: { type: String, default: null },
    },
    setup(props) {
      const store = useCollectionStore()
      return {
        store,
        showAddModal: ref(false),
        items: computed(() =>
          props.sort === 'a-z'
            ? orderBy(store.collections, 'name')
            : orderBy(store.collections, 'createdAt', 'desc')),
        playerStore: usePlayerStore(),
      }
    },
    methods: {
      async playNow(id: string) {
        const collection = await this.$api.getCollection(id)
        return this.playerStore.playTrackList(collection.tracks!)
      },
      async playNext(id: string) {
        const collection = await this.$api.getCollection(id)
        return this.playerStore.setNextInQueue(collection.tracks!)
      },
      async playLater(id: string) {
        const collection = await this.$api.getCollection(id)
        return this.playerStore.addToQueue(collection.tracks!)
      },
      onDragover(event: DragEvent) {
        if (event.dataTransfer?.types.includes('application/x-album-id')) {
          event.preventDefault()
        }
      },
      async onDrop(id: string, event: DragEvent) {
        const albumId = event.dataTransfer?.getData('application/x-album-id')
        if (albumId) {
          event.preventDefault()
          await this.store.addAlbums(id, [albumId])
        }
      },
    }
  })
</script>
