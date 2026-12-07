<template>
  <div>
    <component :is="layout">
      <keep-alive max="3">
        <router-view :key="viewKey" />
      </keep-alive>
    </component>
    <ErrorToast />
  </div>
</template>
<script lang="ts">
  import { defineComponent } from 'vue'
  import { Route } from 'vue-router'
  import ErrorToast from './ErrorToast.vue'
  import Default from '@/app/layout/Default.vue'
  import Fullscreen from '@/app/layout/Fullscreen.vue'
  import { useMainStore } from '@/shared/store'

  export default defineComponent({
    components: {
      ErrorToast,
      Default,
      Fullscreen,
    },
    setup() {
      return {
        mainStore: useMainStore(),
      }
    },
    data() {
      return {
        viewKey: '',
      }
    },
    computed: {
      layout(): string {
        return (this as any).$route.meta.layout || 'Default'
      },
    },
    watch: {
      $route: {
        immediate: true,
        handler(route: Route) {
          // the key carries the epoch current when the route was entered. a view cached
          // before the last invalidateViews no longer matches its key, so going back to
          // it builds a fresh one. the view on screen keeps its key, since a bump alone
          // doesn't run this handler, and isn't rebuilt under the user.
          // user watchers run before the render watcher, so the key and the route change
          // in the same render
          this.viewKey = `${route.fullPath}#${this.mainStore.viewsEpoch}`
        },
      },
    },
  })
</script>
