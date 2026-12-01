<template>
  <div class="mobile-form-body">
    <n-form ref="formRef" :model="form" :rules="rules" label-placement="top" label-width="auto" class="m-form">
      <section class="m-card form-card">
        <!-- 类型选择 -->
        <n-radio-group v-model:value="form.type" class="type-group" size="large">
          <n-radio-button :value="1" class="type-btn">支出</n-radio-button>
          <n-radio-button :value="2" class="type-btn">收入</n-radio-button>
          <n-radio-button :value="3" class="type-btn">转账</n-radio-button>
          <n-radio-button :value="4" class="type-btn">退款</n-radio-button>
        </n-radio-group>

        <!-- 金额 -->
        <n-form-item label="金额" class="amount-item" path="amount">
          <n-input-number
            v-model:value="form.amount"
            :min="0.01"
            :precision="2"
            placeholder="0.00"
            size="large"
            :show-button="false"
            class="amount-input"
            style="width: 100%"
          >
            <template #prefix>¥</template>
          </n-input-number>
        </n-form-item>

        <!-- 币种 -->
        <n-form-item label="币种">
          <n-select v-model:value="form.currency" :options="currencyOptions" size="large" />
        </n-form-item>

        <!-- 账户 -->
        <n-form-item label="账户" path="accountId">
          <n-select v-model:value="form.accountId" :options="accountOptions" placeholder="选择账户" filterable size="large" />
        </n-form-item>

        <!-- 目标账户（转账时显示） -->
        <n-form-item v-if="form.type === 3" label="目标账户">
          <n-select v-model:value="form.targetAccountId" :options="accountOptions" placeholder="选择目标账户" filterable size="large" />
        </n-form-item>

        <!-- 分类 -->
        <n-form-item :label="form.type === 3 || isEdit ? '分类（可选）' : '分类'" path="categoryId">
          <n-cascader
            v-model:value="form.categoryId"
            :options="categoryTree"
            :placeholder="isEdit ? '选择分类（可清空）' : '选择分类'"
            check-strategy="child"
            cascade="false"
            show-path
            filterable
            clearable
            size="large"
            style="width: 100%"
          />
        </n-form-item>

        <!-- 商户（非转账时显示） -->
        <n-form-item v-if="form.type !== 3" label="商户">
          <n-select
            v-model:value="form.merchantId"
            :options="merchantOptions"
            placeholder="输入或选择"
            filterable
            clearable
            remote
            to="body"
            size="large"
            :loading="merchantLoading"
            @search="handleMerchantSearch"
            @update:value="onMerchantSelect"
            @clear="onMerchantClear"
          />
        </n-form-item>

        <!-- 日期时间 -->
        <n-form-item label="日期时间">
          <n-date-picker
            v-model:formatted-value="form.transactionDate"
            type="datetime"
            format="yyyy-MM-dd HH:mm:ss"
            size="large"
            style="width: 100%"
          />
        </n-form-item>
      </section>

      <section class="m-card form-card">
        <n-form-item label="备注">
          <n-input v-model:value="form.note" placeholder="可选" type="textarea" :autosize="{ minRows: 2 }" />
        </n-form-item>
        <n-form-item label="标签">
          <n-dynamic-tags v-model:value="form.tags" />
        </n-form-item>
        <n-form-item label="扩展字段">
          <n-dynamic-input v-model:value="extFieldsList" :on-create="() => ({ key: '', value: '' })">
            <template #default="{ index }">
              <n-input v-model:value="extFieldsList[index].key" placeholder="键" style="width: 40%" />
              <n-input v-model:value="extFieldsList[index].value" placeholder="值" style="width: 55%; margin-left: 2%" />
            </template>
          </n-dynamic-input>
        </n-form-item>
      </section>
    </n-form>

    <!-- 操作 -->
    <div class="form-actions">
      <n-button type="primary" size="large" block :loading="submitting" @click="handleSubmit">
        {{ isEdit ? '保存修改' : '提交交易' }}
      </n-button>
      <n-button size="large" block quaternary @click="emit('cancel')">取消</n-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { transactionApi, accountApi, categoryApi, merchantApi } from '@/api'
import { apiErrorMessage } from '@/api/request'
import { filterTreeByType, toCascaderOption } from '@/utils/categoryTree'
import dayjs from 'dayjs'

const props = defineProps({
  // 传入交易 ID 表示编辑，空值表示新增
  transactionId: { type: [String, Number], default: null }
})
const emit = defineEmits(['saved', 'cancel'])

const message = useMessage()
const formRef = ref(null)
const submitting = ref(false)

const isEdit = computed(() => props.transactionId != null && props.transactionId !== '')

const form = ref({
  type: 1,
  amount: null,
  currency: 'CNY',
  accountId: null,
  targetAccountId: null,
  categoryId: null,
  merchantId: null,
  merchantName: '',
  transactionDate: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  note: '',
  tags: [],
  extFields: {}
})

const extFieldsList = ref([])

// 与桌面端保持一致：金额/账户必填，普通新增交易必须选分类。
// 此前手机表单没有 rules，空表单点“提交交易”会直接发出请求。
const rules = {
  amount: { required: true, type: 'number', message: '请输入金额', trigger: 'blur' },
  accountId: { required: true, type: 'number', message: '请选择账户', trigger: 'change' },
  categoryId: {
    validator: (rule, value) => {
      if (form.value.type === 3 || isEdit.value) return true
      if (!value || (Array.isArray(value) && value.length === 0)) {
        return new Error('请选择分类')
      }
      return true
    },
    trigger: 'change'
  }
}

const currencyOptions = [
  { label: 'CNY', value: 'CNY' },
  { label: 'USD', value: 'USD' },
  { label: 'EUR', value: 'EUR' },
  { label: 'GBP', value: 'GBP' },
  { label: 'JPY', value: 'JPY' },
  { label: 'HKD', value: 'HKD' },
  { label: 'SGD', value: 'SGD' },
  { label: 'THB', value: 'THB' },
  { label: 'KRW', value: 'KRW' }
]

const accountOptions = ref([])
const allCategoryTree = ref([])
const merchantOptions = ref([])
const merchantLoading = ref(false)
const merchantSearchTimer = ref(null)
// 用户是否在商户框里输入了文字但还没点选结果
const merchantTyped = ref(false)

const categoryTree = computed(() => {
  // 转账（3）没有收支分类：显示全部分类，作为可选备注；
  // 退款（4）归到支出分类；支出/收入按各自类型筛选。
  const categoryType = form.value.type === 3
    ? null
    : (form.value.type === 4 ? 1 : form.value.type)
  return filterTreeByType(allCategoryTree.value, categoryType).map(toCascaderOption)
})

watch(() => form.value.type, () => {
  if (form.value.categoryId) {
    const found = findInTree(categoryTree.value, form.value.categoryId)
    if (!found) form.value.categoryId = null
  }
})

function findInTree(tree, id) {
  for (const node of tree) {
    if (node.value === id) return true
    if (node.children?.length && findInTree(node.children, id)) return true
  }
  return false
}

async function handleMerchantSearch(keyword) {
  if (merchantSearchTimer.value) clearTimeout(merchantSearchTimer.value)
  if (!keyword || keyword.trim().length < 1) {
    merchantOptions.value = []
    merchantTyped.value = false
    form.value.merchantName = ''
    return
  }
  const typedKeyword = keyword.trim()
  merchantTyped.value = true
  // 立即记录输入值：用户可能不等防抖搜索返回就点保存
  form.value.merchantName = typedKeyword
  merchantSearchTimer.value = setTimeout(async () => {
    merchantLoading.value = true
    try {
      const kw = typedKeyword
      const res = await merchantApi.search(kw, 10)
      const options = (res.data || []).map(m => ({
        label: m.name + (m.categoryName ? ` (${m.categoryName})` : ''),
        value: m.id,
        name: m.name
      }))
      // 只要没有同名商户就允许新建，避免输入包含已有品牌时无法创建
      if (!options.some(o => o.name === kw)) {
        options.push({ label: `创建新商户 "${kw}"`, value: 'new', name: kw })
      }
      merchantOptions.value = options
    } catch (e) {
      message.error('搜索失败')
    } finally {
      merchantLoading.value = false
    }
  }, 300)
}

function onMerchantSelect(value) {
  if (value === 'new') return
  const option = merchantOptions.value.find(o => o.value === value)
  if (option?.name) {
    form.value.merchantName = option.name
    merchantTyped.value = false
  }
}

function onMerchantClear() {
  form.value.merchantName = ''
  merchantTyped.value = false
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  submitting.value = true
  try {
    const data = { ...form.value }
    if (Array.isArray(data.categoryId)) {
      data.categoryId = data.categoryId.length
        ? data.categoryId[data.categoryId.length - 1]
        : null
    }
    // 后端把 categoryId: null 视为“未传”；编辑时清空分类必须显式告诉后端
    if (isEdit.value && !data.categoryId) {
      data.categoryId = null
      data.clearCategory = true
    }
    if (data.transactionDate) {
      const parts = data.transactionDate.split(' ')
      data.transactionDate = parts[0]
      data.transactionTime = parts[1] || null
    }
    const typedMerchant = (form.value.merchantName || '').trim()
    if (data.merchantId === 'new' || (merchantTyped.value && typedMerchant)) {
      data.merchantId = null
      data.merchantName = typedMerchant
      data.autoCreateMerchant = true
      data.merchantExact = true
    } else if (data.merchantId) {
      data.merchantName = undefined
      data.autoCreateMerchant = undefined
      data.merchantExact = undefined
      data.clearMerchant = undefined
    } else if (typedMerchant) {
      data.merchantId = null
      data.merchantName = typedMerchant
      data.autoCreateMerchant = true
      data.merchantExact = true
    } else {
      data.merchantName = undefined
      data.clearMerchant = isEdit.value
    }
    data.extFields = {}
    extFieldsList.value
      .filter(item => item.key && item.key.trim())
      .forEach(item => { data.extFields[item.key.trim()] = item.value })

    if (isEdit.value) {
      await transactionApi.update(props.transactionId, data)
      message.success('更新成功')
    } else {
      await transactionApi.create(data)
      message.success('创建成功')
    }
    emit('saved', data)
  } catch (e) {
    if (e?.errors) return
    message.error(apiErrorMessage(e, '操作失败'))
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  const [accRes, catRes] = await Promise.all([
    accountApi.list(true),
    categoryApi.tree(null)
  ])
  accountOptions.value = accRes.data.map(a => ({ label: a.name, value: a.id }))
  allCategoryTree.value = catRes.data

  if (isEdit.value) {
    try {
      const res = await transactionApi.get(props.transactionId)
      const t = res.data
      form.value = {
        type: t.type,
        amount: t.amount,
        currency: t.currency,
        accountId: t.accountId,
        targetAccountId: t.targetAccountId,
        categoryId: t.categoryId,
        merchantId: t.merchantId,
        merchantName: t.merchantName || '',
        transactionDate: t.transactionDate + (t.transactionTime ? ' ' + t.transactionTime : ' 00:00:00'),
        note: t.note,
        tags: t.tags || [],
        extFields: t.extFields || {}
      }
      if (t.merchantId && t.merchantName) {
        merchantOptions.value = [{ label: t.merchantName, value: t.merchantId, name: t.merchantName }]
      }
      merchantTyped.value = false
      extFieldsList.value = t.extFields ? Object.entries(t.extFields).map(([k, v]) => ({ key: k, value: String(v) })) : []
    } catch (e) {
      message.error(apiErrorMessage(e, '加载交易详情失败'))
    }
  }
})
</script>

<style scoped>
.mobile-form-body {
  padding-bottom: 8px;
}

.form-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.form-card + .form-card {
  margin-top: 0;
}

.type-group {
  display: flex;
  width: 100%;
  margin-bottom: 14px;
}
.type-group :deep(.n-radio-button) {
  flex: 1;
  text-align: center;
}
.type-btn {
  text-align: center;
}

.amount-item :deep(.n-form-item-label) {
  font-size: 13px;
}
.amount-input :deep(.n-input__input-el) {
  font-size: 26px;
  font-weight: 700;
  height: 40px;
}
.amount-input :deep(.n-input__prefix) {
  font-size: 18px;
  font-weight: 600;
  color: var(--bp-muted);
}

.form-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
}
.form-actions .n-button {
  height: 46px;
}

</style>