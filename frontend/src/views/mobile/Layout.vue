<template>
  <div class="mobile-layout">
    <!-- 顶部 Header -->
    <header class="mobile-header">
      <div class="header-left">
        <n-button v-if="!isTabPage" quaternary circle size="small" class="back-btn" @click="goBack">
          <template #icon><n-icon><ChevronBackOutline /></n-icon></template>
        </n-button>
        <img src="/logo-mark.svg" alt="BudgetPilot" class="logo" />
        <span class="logo-word">BudgetPilot</span>
      </div>
      <div class="header-right">
        <n-dropdown v-if="!auth.isReadOnly" :options="moreOptions" trigger="click" @select="handleMoreSelect">
          <n-button quaternary circle size="small" aria-label="更多功能">
            <template #icon><n-icon><MenuOutline /></n-icon></template>
          </n-button>
        </n-dropdown>
        <n-badge v-if="!auth.isReadOnly" :value="alertCount" :show="alertCount > 0">
          <n-button quaternary circle size="small" @click="router.push('/alerts')">
            <template #icon><n-icon><NotificationsOutline /></n-icon></template>
          </n-button>
        </n-badge>
        <n-button v-if="!auth.isReadOnly" type="primary" size="small" round @click="router.push('/transactions/add')">
          <template #icon><n-icon><AddOutline /></n-icon></template>
        </n-button>
        <n-dropdown v-if="!auth.isReadOnly" :options="userDropdownOptions" @select="handleUserSelect" trigger="click">
          <n-button quaternary circle size="small">
            <template #icon><n-icon><PersonOutline /></n-icon></template>
          </n-button>
        </n-dropdown>
      </div>
    </header>

    <div v-if="auth.isReadOnly" class="readonly-strip">
      <n-icon :size="14"><EyeOutline /></n-icon>
      <span>只读查看 · {{ auth.readonlyOwnerName }} 的账本</span>
      <button class="readonly-exit" @click="exitReadonly">退出</button>
    </div>

    <!-- 页面标题 -->
    <div class="page-title-bar">
      <h3>{{ pageTitle }}</h3>
    </div>

    <!-- 内容区域 -->
    <main class="mobile-content">
      <router-view />
    </main>

    <!-- 底部 Tab Bar -->
    <nav class="tab-bar">
      <div
        v-for="tab in tabs"
        :key="tab.key"
        class="tab-item"
        :class="{ active: currentRoute === tab.key }"
        @click="router.push({ name: tab.key })"
      >
        <n-icon :size="22">
          <component :is="tab.icon" />
        </n-icon>
        <span class="tab-label">{{ tab.label }}</span>
      </div>
    </nav>
  </div>
</template>

<script setup>
import { ref, computed, h, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { NIcon, useDialog } from 'naive-ui'
import {
  HomeOutline, ReceiptOutline, WalletOutline,
  BarChartOutline, FolderOutline, AddOutline,
  NotificationsOutline, PersonOutline, LogOutOutline,
  ChevronBackOutline, EyeOutline, MenuOutline
} from '@vicons/ionicons5'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const dialog = useDialog()

const allTabs = [
  { label: '首页', key: 'Dashboard', icon: HomeOutline },
  { label: '交易', key: 'Transactions', icon: ReceiptOutline },
  { label: '账户', key: 'Accounts', icon: WalletOutline },
  { label: '报表', key: 'Reports', icon: BarChartOutline },
  { label: '分类', key: 'Categories', icon: FolderOutline }
]

const tabs = computed(() => auth.isReadOnly
  ? allTabs.filter(tab => tab.key !== 'Categories')
  : allTabs)

const currentRoute = computed(() => route.name || 'Dashboard')
const isTabPage = computed(() => tabs.value.some(t => t.key === route.name))
const alertCount = ref(0)

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push('/dashboard')
}

async function exitReadonly() {
  const code = auth.readonlyShareCode
  try {
    await auth.logout()
  } catch {
    // 即使退出接口失败，本地令牌也已经清掉
  }
  router.push(code ? `/share/${code}` : '/login')
}

const pageTitle = computed(() => {
  const map = {
    Dashboard: '首页',
    Transactions: '交易记录',
    AddTransaction: '新增交易',
    EditTransaction: '编辑交易',
    Accounts: '账户管理',
    PrepaidCards: '卡券包',
    Reports: '统计报表',
    Settings: '系统设置',
    Alerts: '告警通知',
    Categories: '分类管理',
    Merchants: '商户管理',
    Budget: '预算管理',
    Recurring: '周期交易',
    AlertRules: '预警规则',
    Users: '用户管理'
  }
  return map[route.name] || 'BudgetPilot'
})

const moreOptions = computed(() => {
  const items = [
    { label: '预算管理', key: '/budget' },
    { label: '卡券包', key: '/cards' },
    { label: '往来款', key: '/receivables' },
    { label: '商户管理', key: '/merchants' },
    { label: '周期交易', key: '/recurring' },
    { label: '预警规则', key: '/alert-rules' },
    { label: '系统设置', key: '/settings' }
  ]
  if (auth.isAdmin) items.push({ label: '用户管理', key: '/users' })
  return items
})

function handleMoreSelect(key) {
  router.push(key)
}

const userDropdownOptions = computed(() => [
  { label: `${auth.nickname}`, key: 'profile', disabled: true },
  { label: '---', key: 'divider', type: 'divider' },
  { label: '退出登录', key: 'logout', icon: () => h(NIcon, null, { default: () => h(LogOutOutline) }) }
])

async function handleUserSelect(key) {
  if (key === 'logout') {
    dialog.warning({
      title: '确认退出',
      content: '确定要退出登录吗？',
      positiveText: '退出',
      negativeText: '取消',
      onPositiveClick: async () => {
        await auth.logout()
        router.push('/login')
      }
    })
  }
}
</script>

<style scoped>
.mobile-layout {
  min-height: 100vh;
  min-height: 100dvh;
  background: transparent;
  padding-bottom: calc(60px + env(safe-area-inset-bottom, 0px));
}

.mobile-header {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 16px 10px;
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--bp-line);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 9px;
}

.logo {
  height: 28px;
  border-radius: 8px;
}

.logo-word {
  font-size: 15px;
  font-weight: 700;
  color: var(--bp-ink);
  letter-spacing: -0.01em;
}

.back-btn {
  margin-left: -6px;
  margin-right: -2px;
}

@media (max-width: 767px) {
  .page-title-bar {
    padding: 12px 16px 0;
  }
  .page-title-bar h3 {
    font-size: 22px;
    line-height: 1.25;
  }
  .mobile-content {
    padding: 10px 16px 24px;
  }
}

.header-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.page-title-bar {
  padding: 14px 16px 2px;
  background: transparent;
  border: none;
}

.page-title-bar h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--bp-ink);
  letter-spacing: -0.01em;
}

.mobile-content {
  padding: 12px 16px 20px;
}

.readonly-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 12px;
  padding: 7px 10px;
  border-radius: 10px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #92400e;
  font-size: 12px;
}
.readonly-exit {
  margin-left: auto;
  border: none;
  background: transparent;
  color: #b45309;
  font-size: 12px;
  padding: 0;
}

.tab-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 100;
  display: flex;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(14px);
  border-top: 1px solid var(--bp-line);
  padding-bottom: env(safe-area-inset-bottom);
}

.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 8px 0;
  color: #94a3b8;
  transition: color 0.2s, transform 0.2s;
  -webkit-tap-highlight-color: transparent;
}

.tab-item.active {
  color: #2563eb;
}

.tab-item.active .n-icon {
  transform: translateY(-1px);
}

.tab-label {
  font-size: 10px;
  margin-top: 2px;
  line-height: 1;
}
</style>
