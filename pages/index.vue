<template>
  <div>
    <!-- Auth state comes from a cookie the prerendered HTML can't know about,
         so everything token-dependent renders client-side only. -->
    <ClientOnly>
      <div v-if="$token">
      <AlbumUrlForm
          v-model="url"
          :is-valid="isValid"
          @check="check"
          @clear="clear"
      />
      <StatusDisplay
          :message="message"
          :loading="loading"
          :album-name="albumName"
          :progress="progress"
      />
      
      <!-- Metadata Settings Component -->
      <MetadataSettings
          v-if="results.items && results.items.length > 0"
          v-model:enabled="metadataEnabled"
          v-model:options="metadataOptions"
      />
      
      <v-row align="start">
        <v-col md="8">
          <AlbumSelector
              v-if="download_as === 'albums'"
              :albums="results.items || []"
              :selected-items="selectedItems"
              @toggle-selection="toggleSelection"
          />
        </v-col>
        <v-col md="4">
          <DownloadActions
              v-model:range-from="rangeFrom"
              v-model:range-to="rangeTo"
              :download-as="download_as"
              :loading="loading"
              :selected-items="selectedItems"
              :results="results"
              :selected-count="selectedCount"
              :photo-count="photoCount"
              @download="createAndDownloadZips"
              @select-all="selectAllAlbums"
          />
        </v-col>
        </v-row>
      </div>
      <vk-auth />
    </ClientOnly>
    <HomeGuide />
  </div>
</template>

<script lang="ts" setup>
import { VkPhotoService } from '~/services/vkPhotoService';
import { isVkUrl, parseVkAlbumUrl } from '~/utils/vkAlbumUrl';
import DownloadActions from "~/components/album/DownloadActions.vue";
import StatusDisplay from "~/components/common/StatusDisplay.vue";
import MetadataSettings from "~/components/album/MetadataSettings.vue";
import HomeGuide from "~/components/common/HomeGuide.vue";
import type { Album } from '~/types/global';

const { $token } = useNuxtApp()
const vkPhotoService = new VkPhotoService();
const { loading, progress, message, albumName, downloadAlbums } = useAlbumZipDownloader(vkPhotoService)

// State
const url = ref('')
const results = ref<{ items?: Album[] }>({})
const { t } = useI18n()
const download_as = ref('')
const { setError } = useGlobalError()
const selectedItems = ref<Album[]>([])
const owner_id = ref('')
// Single-album mode: photo count and the 1-based inclusive range to download
const photoCount = ref(0)
const rangeFrom = ref(1)
const rangeTo = ref(0)
const reachGoal = useMetrikaGoal()

// Metadata settings
const metadataEnabled = ref(false)
const metadataOptions = ref({
  likes: true,
  comments: true,
  tags: true,
  dateInfo: true
})

// SEO optimization
useSeoMeta({
  title: () => t('seo_title'),
  ogTitle: () => t('seo_title'),
  twitterTitle: () => t('seo_title'),
  description: () => t('seo_description'),
  ogDescription: () => t('seo_description'),
  twitterDescription: () => t('seo_description'),
  ogImage: 'https://vk4y.ru/og-image.png',
})

// WebApplication rich-snippet markup, rebuilt per locale
useHead(() => ({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'vk4y',
        alternateName: ['Vk4you', 'vk4y.ru'],
        url: 'https://vk4y.ru/',
        description: t('seo_description'),
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        inLanguage: ['ru', 'en'],
        sameAs: 'https://github.com/morovinger/vk4y',
        featureList: [
          'Download VK.com photo albums as ZIP archives',
          'Fully client-side: photos never leave the browser',
          'Downloads private albums, wall and profile photos',
          'Large albums split into ZIPs of up to 1500 photos or 1 GB',
          'Download a range of photos from an album (e.g. 801-1367)',
          'Optional export of likes, comments, tags and dates',
        ],
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'RUB',
        },
      }),
    },
  ],
}))

// URL validation
const urlRules = [
  (v: string) => !!v || t('url_not_url'),
  (v: string) => /^((?:https?:\/\/)?[^./]+(?:\.[^./]+)+(?:\/.*)?)$/.test(v) || t('url_not_valid'),
  (v: string) => isVkUrl(v) || t('url_not_vk'),
  (v: string) => v.includes('album') || t('url_not_album'),
  (v: string) => v.includes('https://') || t('url_not_https'),
];

const isValid = computed(() => {
  return urlRules.every(rule => rule(url.value) === true);
});

const selectedCount = computed(() => {
  return selectedItems.value.length ? `${t('download')} ${selectedItems.value.length} ${t('albums')}` : t('download_by_album')
});

function clear() {
  url.value = ''
  message.value = ''
  download_as.value = ''
  results.value = {}
  selectedItems.value = []
  progress.value = 0
  albumName.value = ''
  photoCount.value = 0
}

function check() {
  const target = parseVkAlbumUrl(url.value);

  if (!target) {
    message.value = t('url_not_valid');
    return;
  }

  owner_id.value = target.ownerId;
  download_as.value = target.mode;
  photoCount.value = 0;
  const album_id = target.mode === 'photos' ? target.albumId : undefined;

  //if its SAVED album we cant download it, we don't have the permissions
  if (album_id === 'saved'){
    message.value = t('error_saved') + ' https://vk.com/movephotos'
    return
  }

  reachGoal('album_check')
  vkPhotoService.getUserAlbums(owner_id.value, album_id)
      .then((result) => {
        if (result.items.length > 0) {
          results.value = result
          if (download_as.value === 'albums'){
            message.value = `${t('found')} ${result.items.length} ${t('albums')}`
          } else {
            // For specific album, fetch photos to get the count
            vkPhotoService.getUserPhotos(owner_id.value, String(result.items[0].id))
              .then(photos => {
                // Update the album size with the actual photo count
                result.items[0].size = photos.length;
                photoCount.value = photos.length;
                rangeFrom.value = 1;
                rangeTo.value = photos.length;
                message.value = `${t('found')} ${photos.length} ${t('photos')} ${t('album')} ${result.items[0].title}`;
              })
              .catch(error => {
                console.error('Error fetching photos:', error);
                message.value = `${t('found')} ${result.items[0].size || 0} ${t('photos')} ${t('album')} ${result.items[0].title}`;
              });
          }
        } else {
          message.value = t('error_find');
          results.value = {};
          download_as.value = '';
        }
      })
      .catch((error) => {
        console.error(error);
        setError(t('error_fetching'));
        message.value = t('error_find');
        results.value = {};
        download_as.value = '';
      });
}

async function createAndDownloadZips() {
  //re-assign results to albums if find by album
  const albums = download_as.value === 'albums'
      ? selectedItems.value
      : results.value.items || [];

  reachGoal('download_start')
  const range = download_as.value === 'photos' && photoCount.value
      ? { from: rangeFrom.value, to: rangeTo.value }
      : undefined;
  const succeeded = await downloadAlbums(owner_id.value, albums, metadataEnabled.value, range);

  if (succeeded) {
    reachGoal('download_done')
    url.value = '';
    download_as.value = '';
    results.value = {};
    selectedItems.value = [];
    photoCount.value = 0;
  }
}

const toggleSelection = (item: Album) => {
  const index = selectedItems.value.findIndex(selected => selected.id === item.id);
  if (index !== -1) {
    selectedItems.value.splice(index, 1);
  } else {
    selectedItems.value.push(item);
  }
};

const selectAllAlbums = () => {
  if (selectedItems.value.length === results.value.items?.length) {
    selectedItems.value = [];
  } else {
    selectedItems.value = results.value.items?.map(item => ({ ...item })) || [];
  }
};
</script>

<style lang="less">
.results {
  justify-content: start;
}
</style>