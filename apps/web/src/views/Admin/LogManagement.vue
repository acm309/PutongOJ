<script setup lang="ts">
import type { AdminLogListQuery, AdminLogListQueryResult } from '@putong-oj/shared'
import { AdminLogListQuerySchema, LogLevel, LogLevelValues } from '@putong-oj/shared'
import Button from 'primevue/button'
import Column from 'primevue/column'
import DataTable from 'primevue/datatable'
import Dialog from 'primevue/dialog'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import InputText from 'primevue/inputtext'
import Paginator from 'primevue/paginator'
import Select from 'primevue/select'
import Tag from 'primevue/tag'
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { findLogs } from '@/api/admin'
import PageHeader from '@/components/PageHeader.vue'
import UserFilter from '@/components/UserFilter.vue'
import { useDebouncedSearch } from '@/composables/useDebouncedSearch'
import { timePretty } from '@/utils/format'
import { onRouteQueryUpdate } from '@/utils/helper'

type LogItem = AdminLogListQueryResult['docs'][number]

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const query = ref({} as AdminLogListQuery)
const docs = ref([] as LogItem[])
const total = ref(0)
const loading = ref(false)

const detail = ref<LogItem | null>(null)

const levelOptions = LogLevelValues.map(level => ({
  label: level.toUpperCase(),
  value: level,
}))

const levelSeverity: Record<string, 'info' | 'warn' | 'danger'> = {
  [LogLevel.Info]: 'info',
  [LogLevel.Warn]: 'warn',
  [LogLevel.Error]: 'danger',
}

async function fetch () {
  const parsed = AdminLogListQuerySchema.safeParse(route.query)
  if (parsed.success) {
    query.value = parsed.data
  } else {
    router.replace({ query: {} })
    return
  }

  loading.value = true
  const resp = await findLogs(query.value)
  loading.value = false
  if (!resp.success) {
    docs.value = []
    total.value = 0
    return
  }

  docs.value = resp.data.docs
  total.value = resp.data.total
}

function onPage (event: any) {
  router.replace({ query: {
    ...route.query,
    page: (event.first / event.rows + 1),
  } })
}

function applySearch () {
  router.replace({ query: {
    ...route.query,
    level: query.value.level,
    actor: query.value.actor || undefined,
    message: query.value.message || undefined,
    clientIp: query.value.clientIp || undefined,
    sessionId: query.value.sessionId || undefined,
    requestId: query.value.requestId || undefined,
    page: undefined,
  } })
}

const {
  searchNow: onSearch,
  searchLater: onSearchInput,
  cancelSearch,
} = useDebouncedSearch(applySearch)

function onReset () {
  cancelSearch()
  router.replace({ query: {
    ...route.query,
    level: undefined,
    actor: undefined,
    message: undefined,
    clientIp: undefined,
    sessionId: undefined,
    requestId: undefined,
    page: undefined,
  } })
}

function onView (data: any) {
  detail.value = data as LogItem
}

function filterByActor (uid: string) {
  router.replace({ query: {
    ...route.query,
    actor: uid,
    page: undefined,
  } })
}

function gotoUserDetail (uid: string) {
  router.push({ name: 'UserManagementDetail', params: { uid } })
}

onMounted(fetch)
onRouteQueryUpdate(fetch)
</script>

<template>
  <div class="max-w-[1440px] p-0">
    <PageHeader bottom-border icon="pi pi-history" :title="t('ptoj.system_log_management')">
      <template #toolbar>
        <div class="gap-4 grid grid-cols-1 items-end lg:grid-cols-3 md:grid-cols-2 xl:grid-cols-4">
          <Select
            v-model="query.level" fluid :options="levelOptions" option-label="label"
            option-value="value" show-clear :placeholder="t('ptoj.filter_by_level')" :disabled="loading" @change="onSearch"
          >
            <template #option="slotProps">
              <Tag :value="slotProps.option.label" :severity="levelSeverity[slotProps.option.value]" />
            </template>
          </Select>

          <UserFilter
            v-model="query.actor" :disabled="loading" :placeholder="t('ptoj.filter_by_actor')"
            @select="onSearch"
          />

          <IconField>
            <InputText
              v-model="query.message" fluid :placeholder="t('ptoj.filter_by_message')"
              maxlength="200" :disabled="loading" @input="onSearchInput" @keypress.enter="onSearch"
            />
            <InputIcon class="pi pi-search text-(--p-text-secondary-color)" />
          </IconField>

          <IconField>
            <InputText
              v-model="query.clientIp" fluid :placeholder="t('ptoj.filter_by_client_ip')"
              maxlength="64" :disabled="loading" @input="onSearchInput" @keypress.enter="onSearch"
            />
            <InputIcon class="pi pi-globe text-(--p-text-secondary-color)" />
          </IconField>

          <IconField>
            <InputText
              v-model="query.sessionId" fluid :placeholder="t('ptoj.filter_by_session_id')"
              maxlength="128" :disabled="loading" @input="onSearchInput" @keypress.enter="onSearch"
            />
            <InputIcon class="pi pi-key text-(--p-text-secondary-color)" />
          </IconField>

          <IconField>
            <InputText
              v-model="query.requestId" fluid :placeholder="t('ptoj.filter_by_request_id')"
              maxlength="128" :disabled="loading" @input="onSearchInput" @keypress.enter="onSearch"
            />
            <InputIcon class="pi pi-hashtag text-(--p-text-secondary-color)" />
          </IconField>

          <div class="flex gap-2 items-center justify-end lg:col-span-3 md:col-span-2 xl:col-span-2">
            <Button icon="pi pi-refresh" severity="secondary" outlined :disabled="loading" @click="fetch" />
            <Button icon="pi pi-filter-slash" severity="secondary" outlined :disabled="loading" @click="onReset" />
          </div>
        </div>
      </template>
    </PageHeader>

    <DataTable class="-mb-px whitespace-nowrap" :value="docs" :lazy="true" :loading="loading" scrollable>
      <Column :header="t('ptoj.time')" field="at" class="pl-6">
        <template #body="{ data }">
          {{ timePretty(data.at) }}
        </template>
      </Column>

      <Column :header="t('ptoj.level')" field="level">
        <template #body="{ data }">
          <Tag :value="data.level" :severity="levelSeverity[data.level]" class="uppercase" />
        </template>
      </Column>

      <Column :header="t('ptoj.actor')" field="actor" class="max-w-48 min-w-36 truncate">
        <template #body="{ data }">
          <span v-if="data.actor" class="cursor-pointer hover:underline text-primary" @click="filterByActor(data.actor.uid)">
            {{ data.actor.uid }}
          </span>
          <span v-else>—</span>
        </template>
      </Column>

      <Column :header="t('ptoj.message')" field="message" class="max-w-0 min-w-80 truncate w-full">
        <template #body="{ data }">
          {{ data.message }}
        </template>
      </Column>

      <Column class="px-6 py-2">
        <template #body="{ data }">
          <Button icon="pi pi-eye" text @click="onView(data)" />
        </template>
      </Column>

      <template #empty>
        <span class="px-2">
          {{ t('ptoj.empty_content_desc') }}
        </span>
      </template>
    </DataTable>

    <Paginator
      class="border-surface border-t bottom-0 md:rounded-b-xl overflow-hidden sticky z-10"
      :first="(query.page - 1) * query.pageSize" :rows="query.pageSize" :total-records="total"
      template="FirstPageLink PrevPageLink CurrentPageReport NextPageLink LastPageLink"
      :current-page-report-template="t('ptoj.paginator_report')" @page="onPage"
    />

    <Dialog :visible="detail !== null" modal class="max-w-xl mx-6 w-full" @update:visible="detail = null">
      <template #header>
        <div class="flex gap-2 items-center">
          <span class="font-semibold text-xl">{{ t('ptoj.log_detail') }}</span>
          <Tag v-if="detail" :value="detail.level" :severity="levelSeverity[detail.level]" class="uppercase" />
        </div>
      </template>

      <div v-if="detail" class="flex flex-col gap-3">
        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.time') }}</span>
          <span>{{ timePretty(detail.at) }}</span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.actor') }}</span>
          <span v-if="detail.actor" class="cursor-pointer hover:underline text-primary" @click="gotoUserDetail(detail.actor.uid)">
            {{ detail.actor.uid }}
          </span>
          <span v-else>—</span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.message') }}</span>
          <span class="text-pretty wrap-break-word">{{ detail.message }}</span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.client_ip') }}</span>
          <span class="break-all font-mono">{{ detail.clientIp ?? '—' }}</span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.session_id') }}</span>
          <span class="break-all font-mono">{{ detail.sessionId ?? '—' }}</span>
        </div>

        <div class="flex flex-col gap-1">
          <span class="text-muted-color text-sm">{{ t('ptoj.request_id') }}</span>
          <span class="break-all font-mono">{{ detail.requestId ?? '—' }}</span>
        </div>
      </div>
    </Dialog>
  </div>
</template>
