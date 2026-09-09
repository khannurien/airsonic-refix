<template>
  <div>
    <b-modal :visible="visible" ok-only ok-variant="transparent" ok-title="Cancel" size="md" @change="close">
      <template #modal-header>
        <h5 class="modal-title">
          Add to collection
        </h5>
        <button class="btn-close" @click="close" />
      </template>
      <div class="list-group list-group-flush">
        <button
          v-for="item in editable" :key="item.id"
          type="button" class="list-group-item list-group-item-action d-flex"
          @click="add(item.id)"
        >
          <span class="text-truncate">{{ item.name }}</span>
          <span class="text-muted text-nowrap ms-auto ps-2">{{ item.albumCount }} albums</span>
        </button>
        <button type="button" class="list-group-item list-group-item-action" @click="create()">
          <Icon icon="plus" /> New collection
        </button>
      </div>
    </b-modal>
    <CreateCollectionModal :visible.sync="showCreateModal" :album-ids="albumIds" />
  </div>
</template>
<script lang="ts">
  import { computed, defineComponent, PropType } from 'vue'
  import CreateCollectionModal from '@/library/collection/CreateCollectionModal.vue'
  import { useCollectionStore } from '@/library/collection/store'
  import { useMainStore } from '@/shared/store'

  export default defineComponent({
    components: {
      CreateCollectionModal,
    },
    props: {
      visible: { type: Boolean, required: true },
      albumIds: { type: Array as PropType<string[]>, required: true },
    },
    emits: ['update:visible'],
    setup() {
      const store = useCollectionStore()
      const mainStore = useMainStore()
      return {
        store,
        // write access is owner only, so listing other people's public collections
        // would just offer a click that the server refuses
        editable: computed(() =>
          (store.collections || []).filter(item => item.owner === mainStore.username)),
      }
    },
    data() {
      return {
        showCreateModal: false,
      }
    },
    methods: {
      close() {
        this.$emit('update:visible', false)
      },
      add(id: string) {
        this.close()
        return this.store.addAlbums(id, this.albumIds)
      },
      create() {
        // the two modals are siblings, so the picker has to go before the form opens
        this.close()
        this.showCreateModal = true
      },
    },
  })
</script>
