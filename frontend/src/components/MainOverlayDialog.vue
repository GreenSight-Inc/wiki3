<template>
  <w-dialog
    v-model="siteStore.overlayIsShown"
    class="main-overlay"
    persistent
    full-width
    full-height>
    <component :is="overlays[siteStore.overlay]" />
  </w-dialog>
</template>

<script setup>
import { defineAsyncComponent, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { notify } from '@/composables/notify'
import { compareFromRoute, withoutCompare } from '../helpers/compareUrl'
import { glossaryFromRoute } from '../helpers/glossaryUrl'
import { usePageStore } from '../stores/page'
import { useSiteStore } from '../stores/site'
import { useUserStore } from '../stores/user'

import LoadingGeneric from './LoadingGeneric.vue'

const overlays = {
  BlockContentEditor: defineAsyncComponent({
    loader: () => import('./BlockContentEditorOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  BlockPicker: defineAsyncComponent({
    loader: () => import('./BlockPickerOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  EditorMarkdownConfig: defineAsyncComponent({
    loader: () => import('./EditorMarkdownUserSettingsOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  FileManager: defineAsyncComponent({
    loader: () => import('./FileManager.vue'),
    loadingComponent: LoadingGeneric
  }),
  Glossary: defineAsyncComponent({
    loader: () => import('./GlossaryOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  LiveNoteRevisions: defineAsyncComponent({
    loader: () => import('./LiveNoteRevisionsOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  NavEdit: defineAsyncComponent({
    loader: () => import('./NavEditOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  PageHistory: defineAsyncComponent({
    loader: () => import('./PageHistoryOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  PageSource: defineAsyncComponent({
    loader: () => import('./PageSourceOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  TableEditor: defineAsyncComponent({
    loader: () => import('./TableEditorOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  Tools: defineAsyncComponent({
    loader: () => import('./ToolsOverlay.vue'),
    loadingComponent: LoadingGeneric
  }),
  Welcome: defineAsyncComponent({
    loader: () => import('./WelcomeOverlay.vue'),
    loadingComponent: LoadingGeneric
  })
}

// STORES

const pageStore = usePageStore()
const siteStore = useSiteStore()
const userStore = useUserStore()

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

/*
  `?glossary=<name>` opens the glossary over whatever this is mounted under (spec §7). Here because
  this is what every screen able to show the overlay mounts, and it is the one thing still standing
  when the overlay is not. Once open, the overlay keeps the URL in step itself -- and follows it, for a
  name that changes while it is open.

  The parameter going away with the overlay still up is the reader stepping back past where it was
  opened, and the overlay goes with it.
*/
watch(
  () => glossaryFromRoute(route),
  (wanted) => {
    if (!wanted) {
      if (siteStore.overlay === 'Glossary') {
        siteStore.$patch({ overlay: '' })
      }
      return
    }
    if (siteStore.overlay !== 'Glossary') {
      siteStore.openGlossary({ name: wanted.name || null, locale: wanted.locale })
    }
  },
  { immediate: true }
)

/*
  `?compare=<from>,<to>` opens the history overlay on two versions side by side: the link a change
  summary carries, `/i/<pageId>?compare=…`. It waits for the page at this route to have loaded, since
  the versions are that page's and so is the permission: `read:history` at the page in front of the
  reader, which is what the history routes check. Without it the overlay never opens and nothing about
  a version is asked for. Either way the parameter is taken out, so a reload or Back does not ask again.

  `loadedForPath` comes from the page store, not from watching `pageLoad` here: the page view sits
  before this component in the layout and starts its load before this one is set up, so a link opened
  in a fresh tab would never see the load finish.
*/
function openCompareFromRoute() {
  const wanted = compareFromRoute(route)
  if (!wanted || !pageStore.id || pageStore.loadedForPath !== route.path) {
    return
  }
  // -> A control over the page in front of the reader: the page permissions here, with
  //    `manage:system` as a wildcard
  if (
    userStore.permissions.includes('manage:system') ||
    userStore.pagePermissions.includes('read:history')
  ) {
    siteStore.$patch({ overlay: 'PageHistory', overlayOpts: { compare: wanted } })
  } else {
    notify({ type: 'warning', message: t('history.compareNoAccess') })
  }
  router.replace({ query: withoutCompare(route.query), hash: route.hash })
}

watch(
  () => [compareFromRoute(route), pageStore.loadedForPath, pageStore.id, userStore.pagePermissions],
  openCompareFromRoute,
  { immediate: true }
)
</script>

<style lang="scss">
/*
  The overlay's backdrop and panel. Here, with the component that draws them, rather than in
  `MainLayout` where they used to be: an unscoped rule in a layout only exists once that layout's chunk
  has loaded, and `LiveNoteLayout` mounts this overlay too -- a note opened straight from its link drew
  every overlay with no backdrop and no panel behind it.
*/
// -> Ported from the Quasar dialog internals onto WDialog's own structure:
//    .q-dialog__backdrop -> .w-dialog-backdrop, .q-dialog__inner -> .w-dialog-viewport,
//    .q-layout-container -> .w-dialog-panel
.main-overlay {
  > .w-dialog-backdrop {
    background-color: rgba(0, 0, 0, 0.6);
    backdrop-filter: blur(5px) saturate(180%);
  }
  > .w-dialog-viewport {
    /*
      Equal margins all round, until there is width to spare for more.

      64px down each side is pitched for a wide desktop; on a 1280 or 1440 window it is an eighth of
      the screen taken off a panel that is a file listing or a table, and the overlay ends up narrower
      than the page it was opened from. Below 1600 the sides come in to match the 24px above and below,
      which is the clearance that says "over the page" -- more than that is decoration.

      1600 is this rule's own number, not one of the app's `--breakpoint-*`: it is where an overlay is
      wide enough that 128px of it can go to margins without the content noticing.
    */
    padding: 24px;

    @media (min-width: 1600px) {
      padding: 24px 64px;
    }

    // -> Last of the three, so it still wins on a phone: all three have the same specificity
    @media (max-width: $breakpoint-sm-max) {
      padding: 0;
    }

    // -> The radius is WDialog's, and the panel clips to it there; this only adds the depth and the
    //    title-bar strip an overlay wants on top of it
    > .w-dialog-panel {
      box-shadow: 0 0 30px 0 rgba(0, 0, 0, 0.3);

      @at-root .body--light & {
        background-image: linear-gradient(to bottom, $dark-5 10px, $grey-3 11px, $grey-4);
      }
      @at-root .body--dark & {
        background-image: linear-gradient(to bottom, $dark-4 10px, $dark-4 11px, $dark-3);
      }
    }
  }
}
</style>
