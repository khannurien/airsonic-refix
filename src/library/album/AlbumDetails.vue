<template>
  <div v-if="album">
    <Hero :image="album.image">
      <small>Album</small>
      <h1 class="display-5 fw-bold">
        {{ album.name }}
      </h1>
      <div class="d-flex flex-wrap align-items-center">
        <div>
          by
          <span v-for="(artist, index) in album.artists" :key="artist.id">
            <span v-if="index > 0">, </span>
            <router-link :to="{name: 'artist', params: { id: artist.id }}">
              {{ artist.name }}
            </router-link>
          </span>
        </div>

        <template v-if="album.year">
          <span class="mx-2">•</span> {{ album.year }}
        </template>

        <template v-if="album.genres.length">
          <span class="mx-2">•</span>
          <span v-for="({ name: genre }, index) in album.genres" :key="genre">
            <span v-if="index > 0">, </span>
            <router-link :to="{name: 'genre', params: { id: genre }}">
              {{ genre }}
            </router-link>
          </span>
        </template>

        <template v-if="album.lastFmUrl || album.musicBrainzUrl">
          <span class="mx-2">•</span>
          <div class="d-flex flex-nowrap">
            <ExternalLink v-if="album.lastFmUrl" :href="album.lastFmUrl" class="btn btn-link p-0 me-2" title="Last.fm">
              <IconLastFm />
            </ExternalLink>
            <ExternalLink v-if="album.musicBrainzUrl" :href="album.musicBrainzUrl" class="btn btn-link me-2 p-0" title="MusicBrainz">
              <IconMusicBrainz />
            </ExternalLink>
          </div>
        </template>
      </div>

      <OverflowFade v-if="album.description" class="mt-3">
        {{ album.description }}
      </OverflowFade>

      <div class="text-nowrap mt-3">
        <b-button variant="light" class="me-2" @click="playNow">
          <Icon icon="play" /> Play
        </b-button>
        <b-button variant="transparent" class="me-2" title="Shuffle" @click="shuffleNow">
          <Icon icon="shuffle" />
        </b-button>
        <b-button variant="transparent" class="me-2" title="Favourite" @click="toggleFavourite">
          <Icon :icon="isFavourite ? 'heart-fill' : 'heart'" />
        </b-button>
        <OverflowMenu variant="transparent">
          <DropdownItem icon="plus" @click="setNextInQueue">
            Play next
          </DropdownItem>
          <DropdownItem icon="plus" @click="addToQueue">
            Add to queue
          </DropdownItem>
          <DropdownItem v-if="collectionStore.supported" icon="stack" @click="showAddToCollectionModal = true">
            Add to collection
          </DropdownItem>
          <template v-if="mainStore.isAdmin">
            <hr class="dropdown-divider">
            <DropdownItem icon="image" @click="showCoverArtModal = true">
              Change cover art
            </DropdownItem>
          </template>
        </OverflowMenu>
      </div>
    </Hero>
    <div class="row">
      <div class="col">
        <TrackList :tracks="album.tracks" no-album />
      </div>
    </div>
    <CoverArtModal
      v-if="mainStore.isAdmin"
      :visible.sync="showCoverArtModal" :album="album" @updated="onCoverArtUpdated" />
    <AddToCollectionModal :visible.sync="showAddToCollectionModal" :album-ids="[id]" />
  </div>
</template>
<script lang="ts">
  import { defineComponent } from 'vue'
  import TrackList from '@/library/track/TrackList.vue'
  import { Album, CoverArtInfo } from '@/shared/api'
  import { useFavouriteStore } from '@/library/favourite/store'
  import IconLastFm from '@/shared/components/IconLastFm.vue'
  import IconMusicBrainz from '@/shared/components/IconMusicBrainz.vue'
  import OverflowFade from '@/shared/components/OverflowFade.vue'
  import { usePlayerStore } from '@/player/store'
  import { useMainStore } from '@/shared/store'
  import CoverArtModal from '@/library/album/CoverArtModal.vue'
  import AddToCollectionModal from '@/library/collection/AddToCollectionModal.vue'
  import { useCollectionStore } from '@/library/collection/store'

  export default defineComponent({
    components: {
      OverflowFade,
      IconMusicBrainz,
      IconLastFm,
      TrackList,
      CoverArtModal,
      AddToCollectionModal,
    },
    props: {
      id: { type: String, required: true }
    },
    setup() {
      return {
        favouriteStore: useFavouriteStore(),
        playerStore: usePlayerStore(),
        mainStore: useMainStore(),
        collectionStore: useCollectionStore(),
      }
    },
    data() {
      return {
        album: null as null | Album,
        showCoverArtModal: false,
        showAddToCollectionModal: false,
      }
    },
    computed: {
      isFavourite(): boolean {
        return !!this.favouriteStore.albums[this.id]
      },
    },
    async created() {
      this.album = await this.$api.getAlbumDetails(this.id)
    },
    methods: {
      onCoverArtUpdated(info: CoverArtInfo) {
        // rebuild the image urls with the new token, otherwise the browser keeps serving
        // the old cover for as long as its cache allows
        // after a reset to disk there may be no override id left, and the album keeps
        // the cover it already had rather than falling back to the placeholder
        const album = this.album!
        const coverArt = info.coverArt ?? album.coverArt
        const image = this.$api.coverArtUrl(coverArt, 300, info.token)
        album.coverArt = coverArt
        album.coverArtToken = info.token
        album.image = image
        if (coverArt) {
          for (const track of album.tracks || []) {
            // a track with its own embedded art keeps it, as the server does
            if (track.coverArt !== track.id) {
              track.coverArt = coverArt
              track.image = image
            }
          }
          this.playerStore.albumCoverChanged(album.id, coverArt, image)
        }
        // everything else showing this cover was fetched with the old url: the views
        // kept alive for back navigation, and the collection mosaics it's part of
        this.mainStore.invalidateViews()
        this.collectionStore.coverArtChanged()
      },
      playNow() {
        return this.playerStore.playNow(this.album!.tracks!)
      },
      shuffleNow() {
        return this.playerStore.shuffleNow(this.album!.tracks!)
      },
      setNextInQueue() {
        if (this.album) {
          return this.playerStore.setNextInQueue(this.album.tracks!)
        }
      },
      addToQueue() {
        if (this.album) {
          return this.playerStore.addToQueue(this.album.tracks!)
        }
      },
      toggleFavourite() {
        return this.favouriteStore.toggle('album', this.id)
      },
    }
  })
</script>
