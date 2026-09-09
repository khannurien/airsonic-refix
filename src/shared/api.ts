import { AuthService } from '@/auth/service'
import { map, max, orderBy, startCase, sumBy, uniqBy } from 'lodash-es'
import { toQueryString } from '@/shared/utils'

export type AlbumSort =
  'a-z' |
  'recently-added'|
  'recently-played' |
  'most-played' |
  'random'

export interface Track {
  id: string
  title: string
  duration: number
  favourite: boolean
  image?: string
  /** the raw cover art id, which equals `id` when the track has embedded art */
  coverArt?: string
  url?: string
  track?: number
  album?: string
  albumId?: string
  artists: {name: string, id: string}[]
  isStream?: boolean
  isPodcast?: boolean
  isUnavailable?: boolean
  playCount?: number
  replayGain?: {
    trackGain: number
    trackPeak: number
    albumGain: number
    albumPeak: number
  }
}

export interface Genre {
  name: string
}

export interface Album {
  id: string
  name: string
  description?: string
  artists: {name: string, id: string}[]
  year: number
  favourite: boolean
  genres: Genre[]
  image?: string
  lastFmUrl?: string
  musicBrainzUrl?: string
  tracks?: Track[]
  releaseType?: string
  coverArt?: string
  coverArtToken?: string
}

export interface Artist {
  id: string
  name: string
  description?: string
  genres: Genre[]
  albumCount: number
  trackCount: number
  favourite: boolean
  lastFmUrl?: string
  musicBrainzUrl?: string
  topTracks?: Track[]
  similarArtist?: Artist[]
  albums?: Album[]
  image?: string
}

export interface SearchResult {
  artists: Artist[]
  albums: Album[]
  tracks: Track[]
}

export interface RadioStation {
  id: string
  title: string
  description: string
  url: string
}

export interface PodcastEpisode {
  id: string
  title: string
  description: string
}

export interface Directory {
  id: string
  name: string
  tracks: Track[]
  directories: {
    id: string
    name: string
  }[]
}

export interface Playlist {
  id: string
  name: string
  comment: string
  isPublic: boolean
  isReadOnly: boolean
  trackCount: number
  duration: number
  createdAt: string
  updatedAt: string
  image?: string
  tracks?: Track[]
}

/** An ordered list of whole albums. A gonic extension, gated on the `collections` OpenSubsonic extension. */
export interface Collection {
  id: string
  name: string
  comment: string
  owner: string
  isPublic: boolean
  albumCount: number
  trackCount: number
  duration: number
  createdAt: string
  updatedAt: string
  image?: string
  albums?: Album[]
  tracks?: Track[]
}

export interface CoverArtInfo {
  id: string
  coverArt?: string
  token: string
  overridden: boolean
  source?: string
  sourceUrl?: string
  width?: number
  height?: number
  updatedBy?: string
  updatedAt?: string
}

export interface CoverArtSearchResult {
  source: string
  url: string
  thumbnailUrl?: string
  title?: string
  artist?: string
  width?: number
  height?: number
}

export interface PlayQueue {
  tracks: Track[]
  currentTrack: number
  currentTrackPosition: number
}

export class UnsupportedOperationError extends Error { }

export class SubsonicError extends Error {
  readonly code: string | null
  constructor(message: string, code: string | null) {
    super(message)
    this.name = 'SubsonicError'
    this.code = code
  }
}

/** gonic gives collections a `co-` prefixed id, in the playlist list too. */
export function isCollectionId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('co-')
}

export class API {
  private readonly fetch: (path: string, params?: any) => Promise<any>
  private readonly clientName = window.origin || 'web'

  /**
   * POST a multipart body.
   *
   * This can't go through `fetch` above: that always sets a urlencoded content type and
   * would clobber the multipart boundary. Every scalar, auth included, travels in the
   * query string, because gonic snapshots the form params before parsing the multipart
   * body -- so multipart *fields* are invisible to it. That also means the `formPost`
   * extension can't be used for this one call.
   */
  private async fetchMultipart(path: string, params: any, body: FormData): Promise<any> {
    const query = { ...params, v: '1.15.0', f: 'json', c: this.clientName }
    const response = await window.fetch(
      `${this.auth.server}/${path}?${toQueryString(query)}&${this.auth.urlParams}`,
      { method: 'POST', headers: { Accept: 'application/json' }, body },
    )
    if (!response.ok) {
      const message = `Request failed with status ${response.status}`
      if (response.status === 501) {
        throw new UnsupportedOperationError(message)
      }
      throw new Error(message)
    }
    const subsonicResponse = (await response.json())['subsonic-response']
    if (subsonicResponse.status !== 'ok') {
      throw new SubsonicError(
        subsonicResponse.error?.message || subsonicResponse.status,
        subsonicResponse.error?.code,
      )
    }
    return subsonicResponse
  }

  constructor(private auth: AuthService) {
    this.fetch = (path: string, params: any) => {
      params = { ...params, v: '1.15.0', f: 'json', c: this.clientName }

      const request = auth.serverInfo?.extensions.includes('formPost')
        ? new Request(`${this.auth.server}/${path}`, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: `${toQueryString(params)}&${this.auth.urlParams}`
        })
        : new Request(`${this.auth.server}/${path}?${toQueryString(params)}&${this.auth.urlParams}`, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
          }
        })

      return window
        .fetch(request)
        .then(response => {
          if (response.ok) {
            return response.json()
          }
          const message = `Request failed with status ${response.status}`
          // Handle non-standard Navidrome response
          if (response.status === 501) {
            return Promise.reject(new UnsupportedOperationError(message))
          }
          return Promise.reject(new Error(message))
        })
        .then(response => {
          const subsonicResponse = response['subsonic-response']
          if (subsonicResponse.status === 'ok') {
            return subsonicResponse
          }
          const code = subsonicResponse.error?.code
          const message = subsonicResponse.error?.message || subsonicResponse.status
          throw new SubsonicError(message, code)
        })
    }
  }

  async getGenres() {
    const response = await this.fetch('rest/getGenres', {})
    return (response.genres.genre || [])
      .map((item: any) => ({
        id: item.value,
        name: item.value,
        albumCount: item.albumCount ?? 0,
        trackCount: item.songCount ?? 0,
      }))
      .sort((a: any, b:any) => b.albumCount - a.albumCount)
  }

  async getAlbumsByGenre(id: string, size: number, offset = 0) {
    const params = {
      type: 'byGenre',
      genre: id,
      size,
      offset,
    }
    const response = await this.fetch('rest/getAlbumList2', params)
    return (response.albumList2?.album || []).map(this.normalizeAlbum, this)
  }

  async getTracksByGenre(id: string, size: number, offset = 0) {
    const params = {
      genre: id,
      count: size,
      offset,
    }
    const response = await this.fetch('rest/getSongsByGenre', params)
    return (response.songsByGenre?.song || []).map(this.normalizeTrack, this)
  }

  async getArtists(): Promise<Artist[]> {
    const response = await this.fetch('rest/getArtists')
    return (response.artists?.index || [])
      .flatMap((index: any) => index.artist)
      .map(this.normalizeArtist, this)
  }

  async getAlbums(sort: AlbumSort, size: number, offset = 0): Promise<Album[]> {
    const type = {
      'a-z': 'alphabeticalByName',
      'recently-added': 'newest',
      'recently-played': 'recent',
      'most-played': 'frequent',
      random: 'random',
    }[sort]

    const params = { type, offset, size }
    const response = await this.fetch('rest/getAlbumList2', params)
    const albums = response.albumList2?.album || []
    return albums.map(this.normalizeAlbum, this)
  }

  async getArtistDetails(id: string): Promise<Artist> {
    const info2Promise = this.fetch('rest/getArtistInfo2', { id }).then(r => r.artistInfo2)
    const artist = await this.fetch('rest/getArtist', { id }).then(r => r.artist)
    const topSongs = await this.fetch('rest/getTopSongs', { artist: artist.name }).then(r => r.topSongs?.song)
    const info2 = await info2Promise
    return this.normalizeArtist({ ...artist, ...info2, topSongs })
  }

  async * getTracksByArtist(id: string): AsyncGenerator<Track[]> {
    const artist = await this
      .fetch('rest/getArtist', { id })
      .then(r => r.artist)

    const albumIds = orderBy(artist.album || [], x => x.year || 0, 'desc').map(x => x.id)
    for (const id of albumIds) {
      const { tracks } = await this.getAlbumDetails(id)
      if (tracks && tracks.length > 0) {
        yield tracks
      }
    }
  }

  async getAlbumDetails(id: string): Promise<Album> {
    const params = { id }
    const [info, info2] = await Promise.all([
      this.fetch('rest/getAlbum', params),
      this.fetch('rest/getAlbumInfo2', params),
    ])
    return this.normalizeAlbum({ ...info.album, ...info2.albumInfo })
  }

  async getPlaylists() {
    const response = await this.fetch('rest/getPlaylists')
    return (response.playlists?.playlist || [])
      // gonic mirrors collections here so vanilla clients can play them. we render them
      // in their own section instead, so drop them to avoid showing them twice
      .filter((item: any) => !isCollectionId(item.id))
      .map(this.normalizePlaylist, this)
  }

  async getPlaylist(id: string): Promise<Playlist> {
    if (id === 'random') {
      const tracks = await this.getRandomSongs()
      const duration = sumBy(tracks, 'duration')
      return {
        id,
        name: 'Random',
        comment: '',
        createdAt: '',
        updatedAt: '',
        tracks,
        trackCount: tracks.length,
        duration,
        isPublic: false,
        isReadOnly: true,
      }
    }
    const response = await this.fetch('rest/getPlaylist', { id })
    return {
      ...this.normalizePlaylist(response.playlist),
      tracks: (response.playlist.entry || []).map(this.normalizeTrack, this),
    }
  }

  async createPlaylist(name: string, tracks?: string[]) {
    await this.fetch('rest/createPlaylist', { name, songId: tracks })
    return this.getPlaylists()
  }

  async editPlaylist(playlistId: string, name: string, comment: string, isPublic: boolean) {
    const params = {
      playlistId,
      name,
      comment,
      public: isPublic,
    }
    await this.fetch('rest/updatePlaylist', params)
  }

  async deletePlaylist(id: string) {
    await this.fetch('rest/deletePlaylist', { id })
  }

  async addToPlaylist(playlistId: string, tracks: string[]) {
    const params = {
      playlistId,
      songIdToAdd: tracks,
    }
    await this.fetch('rest/updatePlaylist', params)
  }

  async removeFromPlaylist(playlistId: string, index: number) {
    const params = {
      playlistId,
      songIndexToRemove: index,
    }
    await this.fetch('rest/updatePlaylist', params)
  }

  async getPlayQueue(): Promise<PlayQueue> {
    const response = await this.fetch('rest/getPlayQueue')
    const tracks = (response.playQueue?.entry || []).map(this.normalizeTrack, this) as Track[]
    const currentTrackId = response.playQueue?.current?.toString()
    const currentTrack = tracks.findIndex(track => track.id === currentTrackId) ?? 0
    return {
      tracks,
      currentTrack,
      currentTrackPosition: (response.playQueue?.position || 0) / 1000,
    }
  }

  async savePlayQueue(tracks: Track[], currentTrack: Track | null, currentTime: number | null) {
    const tracksIds = tracks.filter(track => !track.isStream).map(track => track.id)
    const params = {
      id: tracksIds,
      current: !currentTrack?.isStream ? currentTrack?.id : undefined,
      position: currentTime != null ? Math.round(currentTime * 1000) : undefined,
    }
    try {
      await this.fetch('rest/savePlayQueue', params)
    } catch (err: any) {
      // ignore missing required parameter error
      if (err.code === 0 || err.code === 10) {
        return
      }
      throw err
    }
  }

  async getRandomSongs(): Promise<Track[]> {
    const params = {
      size: 200,
    }
    const response = await this.fetch('rest/getRandomSongs', params)
    return (response.randomSongs?.song || []).map(this.normalizeTrack, this)
  }

  async getFavourites() {
    const response = await this.fetch('rest/getStarred2')
    return {
      albums: (response.starred2?.album || []).map(this.normalizeAlbum, this),
      artists: (response.starred2?.artist || []).map(this.normalizeArtist, this),
      tracks: (response.starred2?.song || []).map(this.normalizeTrack, this)
    }
  }

  async addFavourite(id: string, type: 'track' | 'album' | 'artist') {
    const params = {
      id: type === 'track' ? id : undefined,
      albumId: type === 'album' ? id : undefined,
      artistId: type === 'artist' ? id : undefined,
    }
    await this.fetch('rest/star', params)
  }

  async removeFavourite(id: string, type: 'track' | 'album' | 'artist') {
    const params = {
      id: type === 'track' ? id : undefined,
      albumId: type === 'album' ? id : undefined,
      artistId: type === 'artist' ? id : undefined,
    }
    await this.fetch('rest/unstar', params)
  }

  async search(query: string, type: string | null, size: number, offset?: number): Promise<SearchResult> {
    const params = {
      query,
      albumCount: !type || type === 'album' ? size : 0,
      artistCount: !type || type === 'artist' ? size : 0,
      songCount: !type || type === 'track' ? size : 0,
      albumOffset: offset ?? 0,
      artistOffset: offset ?? 0,
      songOffset: offset ?? 0,
    }
    const data = await this.fetch('rest/search3', params)
    return {
      albums: (data.searchResult3.album || []).map(this.normalizeAlbum, this),
      artists: (data.searchResult3.artist || []).map(this.normalizeArtist, this),
      tracks: (data.searchResult3.song || []).map(this.normalizeTrack, this),
    }
  }

  async getRadioStations(): Promise<RadioStation[]> {
    const response = await this.fetch('rest/getInternetRadioStations')
    return (response?.internetRadioStations?.internetRadioStation || [])
      .map((item: any, idx: number) => ({ ...item, track: idx + 1 }))
      .map(this.normalizeRadioStation, this)
  }

  async addRadioStation(title: string, url: string, description?: string): Promise<RadioStation[]> {
    const params = {
      name: title ?? '',
      streamUrl: url,
      homepageUrl: description?.trim() === '' ? undefined : description,
    }
    await this.fetch('rest/createInternetRadioStation', params)
    return await this.getRadioStations()
  }

  async updateRadioStation(item: RadioStation): Promise<RadioStation[]> {
    const params = {
      id: item.id.replace('radio-', ''),
      name: item.title ?? '',
      streamUrl: item.url,
      homepageUrl: item.description?.trim() === '' ? undefined : item.description
    }
    await this.fetch('rest/updateInternetRadioStation', params)
    return await this.getRadioStations()
  }

  async deleteRadioStation(id: string): Promise<void> {
    return this.fetch('rest/deleteInternetRadioStation', { id: id.replace('radio-', '') })
  }

  async getPodcasts(): Promise<any[]> {
    const response = await this.fetch('rest/getPodcasts')
    return (response?.podcasts?.channel || []).map(this.normalizePodcast, this)
  }

  async getPodcast(id: string): Promise<any> {
    const response = await this.fetch('rest/getPodcasts', { id })
    return this.normalizePodcast(response?.podcasts?.channel[0])
  }

  async addPodcast(url: string): Promise<any> {
    return this.fetch('rest/createPodcastChannel', { url })
  }

  async refreshPodcasts(): Promise<void> {
    return this.fetch('rest/refreshPodcasts')
  }

  async deletePodcast(id: string): Promise<any> {
    return this.fetch('rest/deletePodcastChannel', { id })
  }

  async getDirectory(path: string): Promise<Directory> {
    const parts = path.split('/')
    const musicFolderId = parts[0]
    const id = parts.length > 1 ? parts[parts.length - 1] : ''

    if (musicFolderId === '') {
      const response = await this.fetch('rest/getMusicFolders')
      const items = response?.musicFolders?.musicFolder ?? []
      return {
        id: '',
        name: '',
        tracks: [],
        directories: items.map((item: any) => ({ id: `${item?.id}`, name: item?.name, })),
      }
    }

    if (id === '') {
      const response = await this.fetch('rest/getIndexes', { musicFolderId })
      const directories = (response?.indexes?.index ?? []).flatMap((item: any) => [
        ...(item?.artist || []).map((i: any) => ({ id: i.id, name: i.name }))
      ])
      const tracks = (response?.indexes?.child ?? []).map(this.normalizeTrack, this)
      return {
        id: musicFolderId,
        name: musicFolderId,
        tracks,
        directories
      }
    }

    const response = await this.fetch('rest/getMusicDirectory', { id })
    const items = response?.directory?.child ?? []

    const directories = items
      .filter((item: any) => item.isDir)
      .map((item: any) => ({ id: item.id, name: item.title }))

    const tracks = items
      .filter((item: any) => !item.isDir && item.type === 'music' && item?.duration > 0)
      .map(this.normalizeTrack, this)

    return {
      id: response.directory.id,
      name: response.directory.name,
      tracks,
      directories,
    }
  }

  async scan(): Promise<void> {
    return this.fetch('rest/startScan')
  }

  async getScanStatus(): Promise<boolean> {
    const response = await this.fetch('rest/getScanStatus')
    return response.scanStatus.scanning
  }

  async scrobble(id: string): Promise<void> {
    return this.fetch('rest/scrobble', { id, submission: true })
  }

  async updateNowPlaying(id: string): Promise<void> {
    return this.fetch('rest/scrobble', { id, submission: false })
  }

  private normalizeRadioStation(item: any): Track & RadioStation {
    return {
      id: `radio-${item.id}`,
      title: item.name,
      // Workaround: airsonic-advanced does not use correct name
      description: item.homepageUrl || item.homePageUrl,
      album: item.name,
      track: item.track,
      url: item.streamUrl,
      duration: 0,
      favourite: false,
      isStream: true,
      artists: [],
    }
  }

  private normalizeTrack(item: any): Track {
    const replayGain =
      Number.isFinite(item.replayGain?.trackGain) &&
      Number.isFinite(item.replayGain?.albumGain) &&
      item.replayGain?.trackPeak > 0 &&
      item.replayGain?.albumPeak > 0
        ? item.replayGain
        : null

    return {
      id: item.id,
      title: item.title,
      duration: item.duration,
      favourite: !!item.starred,
      track: item.track,
      album: item.album,
      albumId: item.albumId,
      artists: item.artists?.length
        ? item.artists
        : [{ id: item.artistId, name: item.artist }],
      url: this.getStreamUrl(item.id),
      coverArt: item.coverArt,
      image: this.getCoverArtUrl(item),
      replayGain,
    }
  }

  private normalizeGenres(item: any): Genre[] {
    if (item.genres?.length) {
      return item.genres
    }
    if (item.genre) {
      return [{ name: item.genre }]
    }
    return []
  }

  private normalizeAlbum(item: any): Album {
    return {
      id: item.id,
      name: item.name,
      description: (item.notes || '').replace(/<a[^>]*>.*?<\/a>/gm, ''),
      artists: item.artists?.length
        ? item.artists
        : [{ id: item.artistId, name: item.artist }],
      image: this.getCoverArtUrl(item),
      year: item.year || 0,
      favourite: !!item.starred,
      genres: this.normalizeGenres(item),
      lastFmUrl: item.lastFmUrl,
      musicBrainzUrl: item.musicBrainzId
        ? `https://musicbrainz.org/release/${item.musicBrainzId}`
        : undefined,
      tracks: (item.song || []).map(this.normalizeTrack, this),
      releaseType: this.normalizeReleaseType(item),
      coverArt: item.coverArt,
      coverArtToken: item.coverArtToken,
    }
  }

  private normalizeReleaseType(item: any): string {
    if (item.isCompilation) {
      return 'COMPILATION'
    }
    if (!item.releaseTypes?.length || item.releaseTypes[0] === '') {
      return 'ALBUM'
    }
    const value = item.releaseTypes[0].toUpperCase()
    if (['ALBUM', 'EP', 'SINGLE', 'COMPILATION'].includes(value)) {
      return value
    }
    return startCase(item.releaseTypes[0].toLowerCase())
  }

  private normalizeArtist(item: any): Artist {
    return {
      id: item.id,
      name: item.name,
      description: (item.biography || '').replace(/<a[^>]*>.*?<\/a>/gm, ''),
      genres: uniqBy([...(item.album || []).flatMap(this.normalizeGenres, this)], 'name'),
      albumCount: item.albumCount,
      trackCount: (item.album || []).reduce((acc: number, album: any) => acc + (album.songCount || 0), 0),
      favourite: !!item.starred,
      lastFmUrl: item.lastFmUrl,
      musicBrainzUrl: item.musicBrainzId
        ? `https://musicbrainz.org/artist/${item.musicBrainzId}`
        : undefined,
      albums: (item.album || []).map(this.normalizeAlbum, this),
      similarArtist: (item.similarArtist || []).map(this.normalizeArtist, this),
      topTracks: (item.topSongs || []).slice(0, 5).map(this.normalizeTrack, this),
      image: item.coverArt ? this.getCoverArtUrl(item) : item.artistImageUrl
    }
  }

  private normalizePlaylist(response: any): Playlist {
    return {
      id: response.id,
      name: response.name || '(Unnamed)',
      comment: response.comment || '',
      createdAt: response.created || '',
      updatedAt: response.changed || '',
      trackCount: response.songCount,
      duration: response.duration,
      image: response.songCount > 0 ? this.getCoverArtUrl(response) : undefined,
      isPublic: response.public,
      isReadOnly: false,
    }
  }

  private normalizeCollection(response: any): Collection {
    return {
      id: response.id,
      name: response.name || '(Unnamed)',
      comment: response.comment || '',
      owner: response.owner || '',
      isPublic: !!response.public,
      albumCount: response.albumCount || 0,
      trackCount: response.songCount || 0,
      duration: response.duration || 0,
      createdAt: response.created || '',
      updatedAt: response.changed || '',
      image: this.getCoverArtUrl(response),
    }
  }

  private normalizePodcast(podcast: any): any {
    const image = podcast.originalImageUrl
    const episodes = podcast.episode || []
    return {
      id: podcast.id,
      name: podcast.title || podcast.url,
      description: podcast.description,
      image,
      url: podcast.url,
      trackCount: episodes.length,
      updatedAt: max(map(episodes, 'publishDate')),
      tracks: episodes.map((item: any, index: number): Track & PodcastEpisode => ({
        id: item.streamId,
        title: item.title,
        duration: item.duration,
        favourite: false,
        track: episodes.length - index,
        album: podcast.title,
        albumId: undefined,
        image,
        isPodcast: true,
        isUnavailable: item.status !== 'completed' || !item.streamId,
        url: item.status === 'completed' && item.streamId
          ? this.getStreamUrl(item.streamId)
          : undefined,
        description: item.description,
        playCount: item.playCount || 0,
        artists: [],
      })),
    }
  }

  /** Whether the logged in user has the admin role, which cover art management requires. */
  async isAdmin(): Promise<boolean> {
    const response = await this.fetch('rest/getUser', { username: this.auth.username })
    return !!response.user?.adminRole
  }

  // -- collections (gonic extension) --------------------------------------------------

  async getCollections(): Promise<Collection[]> {
    const response = await this.fetch('rest/getCollections')
    return (response.collections?.collection || []).map(this.normalizeCollection, this)
  }

  async getCollection(id: string): Promise<Collection> {
    const response = await this.fetch('rest/getCollection', { id })
    return {
      ...this.normalizeCollection(response.collection),
      albums: (response.collection.album || []).map(this.normalizeAlbum, this),
      tracks: (response.collection.entry || []).map(this.normalizeTrack, this),
    }
  }

  async createCollection(name: string, albumIds: string[] = []): Promise<Collection> {
    const response = await this.fetch('rest/createCollection', { name, albumId: albumIds })
    return this.normalizeCollection(response.collection)
  }

  async updateCollection(id: string, patch: {
    name?: string, comment?: string, isPublic?: boolean, albumIds?: string[]
  }) {
    await this.fetch('rest/updateCollection', {
      id,
      name: patch.name,
      comment: patch.comment,
      public: patch.isPublic,
      // a full ordered replace: this is how add, remove and reorder are all expressed.
      // an empty list has to travel as a single empty value, because zero repeated params
      // would drop `albumId` entirely and read on the server as "leave the albums alone"
      albumId: patch.albumIds?.length === 0 ? [''] : patch.albumIds,
    })
  }

  async deleteCollection(id: string) {
    await this.fetch('rest/deleteCollection', { id })
  }

  // -- cover art management (gonic extension, admin only) -------------------------------

  async getCoverArtInfo(albumId: string): Promise<CoverArtInfo> {
    const response = await this.fetch('rest/getCoverArtInfo', { id: albumId })
    return response.coverArt
  }

  async searchCoverArt(params: {
    albumId?: string, query?: string, sources?: string[], limit?: number
  }): Promise<CoverArtSearchResult[]> {
    const response = await this.fetch('rest/searchCoverArt', {
      id: params.albumId,
      query: params.query,
      sources: params.sources?.join(','),
      limit: params.limit,
    })
    return response.coverArtSearch?.result || []
  }

  async setCoverArtFromUrl(albumId: string, url: string): Promise<CoverArtInfo> {
    const response = await this.fetch('rest/setCoverArt', { id: albumId, url })
    return response.coverArt
  }

  async setCoverArtFromTrack(albumId: string, trackId: string): Promise<CoverArtInfo> {
    const response = await this.fetch('rest/setCoverArt', { id: albumId, trackId })
    return response.coverArt
  }

  async uploadCoverArt(albumId: string, file: File): Promise<CoverArtInfo> {
    const body = new FormData()
    body.append('file', file)
    const response = await this.fetchMultipart('rest/uploadCoverArt', { id: albumId }, body)
    return response.coverArt
  }

  async deleteCoverArt(albumId: string): Promise<CoverArtInfo> {
    const response = await this.fetch('rest/deleteCoverArt', { id: albumId })
    return response.coverArt
  }

  getDownloadUrl(id: any) {
    const { server, urlParams } = this.auth
    return `${server}/rest/download` +
      `?id=${id}` +
      '&v=1.15.0' +
      `&${urlParams}` +
      `&c=${this.clientName}`
  }

  private getCoverArtUrl(item: any) {
    return this.coverArtUrl(item.coverArt, 300, item.coverArtToken)
  }

  /**
   * Build a cover art URL by id.
   *
   * `token` changes whenever the bytes behind the id change. gonic serves cover art with a
   * long max-age, so without it a cover an admin just replaced would keep rendering from
   * the browser cache. The server ignores the param.
   */
  coverArtUrl(coverArt?: string, size = 300, token?: string) {
    if (!coverArt) {
      return undefined
    }
    const { server, urlParams } = this.auth
    return `${server}/rest/getCoverArt` +
      `?id=${coverArt}` +
      '&v=1.15.0' +
      `&${urlParams}` +
      `&c=${this.clientName}` +
      `&size=${size}` +
      (token ? `&_v=${encodeURIComponent(token)}` : '')
  }

  private getStreamUrl(id: any) {
    const { server, urlParams } = this.auth
    return `${server}/rest/stream` +
      `?id=${id}` +
      '&v=1.15.0' +
      `&${urlParams}` +
      `&c=${this.clientName}`
  }
}
