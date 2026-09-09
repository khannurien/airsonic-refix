<template>
  <b-modal size="lg" :visible="visible" hide-footer @change="close">
    <template #modal-header>
      <h5 class="modal-title">
        Cover art
      </h5>
      <button class="btn-close" @click="close" />
    </template>

    <ul class="nav-underlined mb-3">
      <li v-for="t in tabs" :key="t.id">
        <a href="#" :class="{active: tab === t.id}" @click.prevent="tab = t.id">{{ t.label }}</a>
      </li>
    </ul>

    <div v-if="error" class="alert alert-danger">
      {{ error }}
    </div>

    <!-- search -->
    <div v-if="tab === 'search'">
      <form class="d-flex mb-3" @submit.prevent="search">
        <input v-model="query" class="form-control me-2" type="text" placeholder="Artist and album">
        <b-button variant="light" type="submit" :disabled="searching">
          {{ searching ? 'Searching…' : 'Search' }}
        </b-button>
      </form>
      <div v-if="results.length > 0" class="cover-grid">
        <button
          v-for="(result, index) in results" :key="index"
          type="button" class="cover-option" :disabled="busy"
          :title="`${result.title || ''} ${result.artist || ''} (${result.source})`"
          @click="applyUrl(result.url)">
          <img :src="result.thumbnailUrl || result.url" loading="lazy">
          <span class="cover-source">{{ result.source }}</span>
        </button>
      </div>
      <p v-else-if="searched && !searching" class="text-muted">
        Nothing found.
      </p>
    </div>

    <!-- upload -->
    <div v-else-if="tab === 'upload'">
      <div class="mb-3">
        <label class="form-label">Image file</label>
        <input class="form-control" type="file" accept="image/*" @change="onFileChange">
      </div>
      <img v-if="filePreview" :src="filePreview" class="preview mb-3">
      <b-button variant="light" :disabled="!file || busy" @click="applyUpload">
        Set cover
      </b-button>
    </div>

    <!-- url -->
    <div v-else-if="tab === 'url'">
      <div class="mb-3">
        <label class="form-label">Image URL</label>
        <input v-model="url" class="form-control" type="url" placeholder="https://…">
      </div>
      <b-button variant="light" :disabled="!url || busy" @click="applyUrl(url)">
        Set cover
      </b-button>
    </div>

    <!-- embedded -->
    <div v-else-if="tab === 'embedded'">
      <p v-if="embeddedTracks.length === 0" class="text-muted">
        No tracks on this album have embedded art.
      </p>
      <div v-else class="cover-grid">
        <button
          v-for="track in embeddedTracks" :key="track.id"
          type="button" class="cover-option" :disabled="busy"
          :title="track.title"
          @click="applyTrack(track.id)">
          <img :src="track.image" loading="lazy">
          <span class="cover-source">{{ track.title }}</span>
        </button>
      </div>
    </div>

    <hr>
    <div class="d-flex align-items-center">
      <span v-if="info && info.overridden" class="text-muted me-auto">
        Custom cover from <strong>{{ info.source }}</strong>
        <template v-if="info.width"> · {{ info.width }}×{{ info.height }}</template>
      </span>
      <span v-else class="text-muted me-auto">Using the cover found on disk.</span>
      <b-button
        v-if="info && info.overridden" variant="transparent" class="text-danger"
        :disabled="busy" @click="clear">
        Reset to disk
      </b-button>
    </div>
  </b-modal>
</template>
<script lang="ts">
  import { defineComponent, PropType } from 'vue'
  import { Album, CoverArtInfo, CoverArtSearchResult, Track } from '@/shared/api'

  export default defineComponent({
    props: {
      visible: { type: Boolean, required: true },
      album: { type: Object as PropType<Album>, required: true },
    },
    emits: ['update:visible', 'updated'],
    data() {
      return {
        tab: 'search',
        tabs: [
          { id: 'search', label: 'Search' },
          { id: 'upload', label: 'Upload' },
          { id: 'url', label: 'URL' },
          { id: 'embedded', label: 'Embedded' },
        ],
        query: '',
        results: [] as CoverArtSearchResult[],
        searching: false,
        searched: false,
        busy: false,
        error: null as null | string,
        url: '',
        file: null as null | File,
        filePreview: null as null | string,
        info: null as null | CoverArtInfo,
      }
    },
    computed: {
      embeddedTracks(): Track[] {
        // servers set a cover id on every track, usually the album's own art. a track
        // that points at itself is the one with genuinely embedded art
        return (this.album.tracks || []).filter(track => track.coverArt === track.id)
      },
    },
    watch: {
      visible: {
        immediate: true,
        handler(value: boolean) {
          if (!value) {
            return
          }
          this.error = null
          this.query = [this.album.artists?.[0]?.name, this.album.name].filter(Boolean).join(' ')
          this.info = null
          this.$api.getCoverArtInfo(this.album.id).then(info => {
            this.info = info
          }, (err: Error) => {
            // otherwise the footer would claim the album has no override when the
            // request simply failed, and hide the reset button
            this.error = err.message
          })
        },
      },
    },
    methods: {
      close() {
        this.revokePreview()
        this.$emit('update:visible', false)
      },
      revokePreview() {
        if (this.filePreview) {
          URL.revokeObjectURL(this.filePreview)
          this.filePreview = null
        }
        this.file = null
      },
      onFileChange(event: Event) {
        this.revokePreview()
        const file = (event.target as HTMLInputElement).files?.[0]
        if (file) {
          this.file = file
          this.filePreview = URL.createObjectURL(file)
        }
      },
      async search() {
        this.searching = true
        this.error = null
        try {
          this.results = await this.$api.searchCoverArt({ albumId: this.album.id, query: this.query })
          this.searched = true
        } catch (err: any) {
          this.error = err.message
        } finally {
          this.searching = false
        }
      },
      applyUrl(url: string) {
        return this.apply(() => this.$api.setCoverArtFromUrl(this.album.id, url))
      },
      applyTrack(trackId: string) {
        return this.apply(() => this.$api.setCoverArtFromTrack(this.album.id, trackId))
      },
      applyUpload() {
        return this.apply(() => this.$api.uploadCoverArt(this.album.id, this.file!))
      },
      clear() {
        return this.apply(() => this.$api.deleteCoverArt(this.album.id))
      },
      async apply(fn: () => Promise<CoverArtInfo>) {
        this.busy = true
        this.error = null
        try {
          this.info = await fn()
          // the token is what makes the new cover show up without a hard refresh
          this.$emit('updated', this.info)
          this.close()
        } catch (err: any) {
          this.error = err.message
        } finally {
          this.busy = false
        }
      },
    },
  })
</script>
<style scoped>
  .cover-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 0.75rem;
  }
  .cover-option {
    padding: 0;
    border: 2px solid transparent;
    border-radius: 0.25rem;
    background: none;
    overflow: hidden;
  }
  .cover-option:hover:not(:disabled) {
    border-color: var(--bs-primary);
  }
  .cover-option img {
    display: block;
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
  }
  .cover-source {
    display: block;
    padding: 0.25rem;
    font-size: 0.75rem;
    text-align: center;
    color: var(--bs-secondary-color);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .preview {
    /* block, or the button after it flows onto the same line */
    display: block;
    max-width: 100%;
    max-height: 240px;
    border-radius: 0.25rem;
  }
</style>
