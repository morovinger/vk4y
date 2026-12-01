<template>
  <div>
    <div v-if="downloadAs === 'photos'">
      <div v-if="photoCount > 0" class="d-flex ga-2">
        <v-text-field
            :model-value="rangeFrom"
            :label="t('range_from')"
            :disabled="loading"
            type="number"
            min="1"
            :max="photoCount"
            density="compact"
            @update:model-value="$emit('update:rangeFrom', Number($event))"
        />
        <v-text-field
            :model-value="rangeTo"
            :label="t('range_to')"
            :disabled="loading"
            type="number"
            min="1"
            :max="photoCount"
            density="compact"
            @update:model-value="$emit('update:rangeTo', Number($event))"
        />
      </div>
      <v-btn
          :loading="loading"
          :disabled="!rangeValid"
          @click="$emit('download')"
      >
        {{ isFullRange ? t('download_by_photos') : `${t('download_range')} ${rangeFrom}–${rangeTo}` }}
      </v-btn>
    </div>
    <div
        v-if="downloadAs === 'albums'"
        class="d-flex align-content-start flex-wrap"
    >
      <v-btn
          :disabled="!selectedItems.length"
          :loading="loading"
          style="margin-bottom: 20px"
          @click="$emit('download')"
      >
        {{ selectedCount }}
      </v-btn>
      <v-btn @click="$emit('select-all')">
        {{ selectedItems.length === results.items?.length ? t('download_all_albums_deselect') : t('download_all_albums_select') }}
      </v-btn>
    </div>
  </div>
</template>

<script lang="ts" setup>
const props = defineProps({
  downloadAs: {
    type: String,
    default: ''
  },
  loading: {
    type: Boolean,
    default: false
  },
  selectedItems: {
    type: Array,
    default: () => []
  },
  results: {
    type: Object,
    default: () => ({})
  },
  selectedCount: {
    type: String,
    required: true
  },
  // Photos in the album; 0 while still counting
  photoCount: {
    type: Number,
    default: 0
  },
  rangeFrom: {
    type: Number,
    default: 1
  },
  rangeTo: {
    type: Number,
    default: 0
  }
});

defineEmits(['download', 'select-all', 'update:rangeFrom', 'update:rangeTo']);

const { t } = useI18n();

const rangeValid = computed(() => {
  if (!props.photoCount) return true
  const { rangeFrom: from, rangeTo: to, photoCount } = props
  return Number.isInteger(from) && Number.isInteger(to) && from >= 1 && from <= to && to <= photoCount
});

const isFullRange = computed(() =>
  !props.photoCount || (props.rangeFrom === 1 && props.rangeTo === props.photoCount)
);
</script>