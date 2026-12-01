<template>
  <n-form ref="formRef" :model="form" :rules="rules" label-placement="left" label-width="80">
    <n-form-item label="类型" path="type">
      <n-radio-group v-model:value="form.type">
        <n-radio-button :value="1">支出</n-radio-button>
        <n-radio-button :value="2">收入</n-radio-button>
        <n-radio-button :value="3">转账</n-radio-button>
        <n-radio-button :value="4">退款</n-radio-button>
      </n-radio-group>
    </n-form-item>

    <n-form-item label="金额" path="amount">
      <n-input-number v-model:value="form.amount" :min="0.01" :precision="2" placeholder="0.00" size="large" style="width: 100%">
        <template #prefix>¥</template>
      </n-input-number>
    </n-form-item>

    <n-form-item label="币种" path="currency">
      <n-select v-model:value="form.currency" :options="currencyOptions" style="width: 120px" />
    </n-form-item>

    <n-form-item label="账户" path="accountId">
      <n-select v-model:value="form.accountId" :options="accountOptions" placeholder="选择账户" filterable />
    </n-form-item>

    <n-form-item v-if="form.type === 3" label="目标账户" path="targetAccountId">
      <n-select v-model:value="form.targetAccountId" :options="accountOptions" placeholder="选择目标账户" filterable />
    </n-form-item>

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
      />
    </n-form-item>

    <n-form-item v-if="form.type !== 3" label="商户" path="merchantId">
      <n-select
        v-model:value="form.merchantId"
        :options="merchantOptions"
        placeholder="输入商户名搜索或创建"
        filterable
        clearable
        remote
        to="body"
        :loading="merchantLoading"
        @search="handleMerchantSearch"
        @update:value="onMerchantSelect"
        @clear="onMerchantClear"
      />
    </n-form-item>

    <n-form-item label="日期时间" path="transactionDate">
      <n-date-picker v-model:formatted-value="form.transactionDate" type="datetime" format="yyyy-MM-dd HH:mm:ss" style="width: 100%" />
    </n-form-item>

    <n-form-item label="备注" path="note">
      <n-input v-model:value="form.note" placeholder="可选备注" />
    </n-form-item>

    <n-form-item label="标签" path="tags">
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

    <n-form-item v-if="actions">
      <n-space>
        <n-button type="primary" :loading="submitting" @click="handleSubmit">
          {{ isEdit ? '保存' : '提交' }}
        </n-button>
        <n-button @click="emit('cancel')">取消</n-button>
      </n-space>
    </n-form-item>
  </n-form>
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
  transactionId: { type: [String, Number], default: null },
  // 弹窗场景把操作按钮放到 footer，传 false
  actions: { type: Boolean, default: true }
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

const rules = {
  type: { required: true, type: 'number', message: '请选择类型', trigger: 'change' },
  amount: { required: true, type: 'number', message: '请输入金额', trigger: 'blur' },
  accountId: { required: true, type: 'number', message: '请选择账户', trigger: 'change' },
  categoryId: {
    validator: (rule, value) => {
      // 转账没有收支分类的概念；分类只作为可选备注，允许留空
      if (form.value.type === 3) return true
      // 编辑已有交易时允许清空分类，例如历史导入的往来款、自己转自己
      if (isEdit.value) return true
      if (!value) return new Error('请选择分类')
      if (Array.isArray(value) && value.length === 0) return new Error('请选择分类')
      return true
    },
    trigger: 'change'
  },
  transactionDate: { required: true, message: '请选择日期', trigger: 'change' }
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

// 根据交易类型筛选分类（保持树形结构；混合类型父分类只保留匹配的子分类）
const categoryTree = computed(() => {
  // 转账（3）没有收支分类：显示全部分类，作为可选备注；
  // 退款（4）归到支出分类；支出/收入按各自类型筛选。
  const categoryType = form.value.type === 3
    ? null
    : (form.value.type === 4 ? 1 : form.value.type)
  return filterTreeByType(allCategoryTree.value, categoryType).map(toCascaderOption)
})

// 类型变化时清空分类选择
watch(() => form.value.type, () => {
  if (form.value.categoryId) {
    const found = findInTree(categoryTree.value, form.value.categoryId)
    if (!found) {
      form.value.categoryId = null
    }
  }
})

function findInTree(tree, id) {
  for (const node of tree) {
    if (node.value === id) return true
    if (node.children?.length && findInTree(node.children, id)) return true
  }
  return false
}

// 商户模糊搜索（防抖）
async function handleMerchantSearch(keyword) {
  if (merchantSearchTimer.value) {
    clearTimeout(merchantSearchTimer.value)
  }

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

      // 只有存在同名商户时才不显示创建；否则允许随时按输入内容新建，
      // 不再要求搜索结果为 0（避免输入包含已知品牌时无法创建新商户）。
      if (!options.some(o => o.name === kw)) {
        options.push({
          label: `创建新商户 "${kw}"`,
          value: 'new',
          name: kw
        })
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
    submitting.value = true

    const data = { ...form.value }
    // cascader 可能返回数组，取最后一个值（叶子节点）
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

    // 拆分日期时间字段为 date 和 time
    if (data.transactionDate) {
      const parts = data.transactionDate.split(' ')
      data.transactionDate = parts[0]
      data.transactionTime = parts[1] || null
    }

    // 商户处理：
    // - 选了已有商户：提交 merchantId；
    // - 点了「创建新商户」或在搜索框里输入了文字但没点选：按输入内容精确创建；
    // - 清空选择：显式告诉后端清空商户关联。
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

    // 始终发送 extFields（空对象表示清空），避免后端保留旧扩展字段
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
    if (e?.errors) return // validation error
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

  // 保持分类的树形结构
  allCategoryTree.value = catRes.data

  // 加载编辑数据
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
      // 如果有商户，加载商户选项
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

defineExpose({ submit: handleSubmit, submitting })
</script>