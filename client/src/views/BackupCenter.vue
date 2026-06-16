<template>
  <div class="backup-container">
    <div class="card backup-card">
      <div class="card-header">
        <span class="icon">💾</span>
        <h2>数据备份与恢复中心</h2>
        <p class="subtitle">保护你的数据，导出所有秘密、回复、点亮、举报和公告</p>
      </div>

      <div class="stats-section" v-if="stats">
        <h3 class="section-title">📊 当前数据概览</h3>
        <div class="stats-grid">
          <div class="stat-item" v-for="(count, key) in stats" :key="key">
            <div class="stat-icon">{{ statIcons[key] }}</div>
            <div class="stat-info">
              <div class="stat-count">{{ count }}</div>
              <div class="stat-label">{{ statLabels[key] }}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="section">
        <h3 class="section-title">📤 导出数据</h3>
        <p class="section-desc">
          导出所有数据为 JSON 文件，包含秘密、回复、点亮、举报和公告等完整信息。
        </p>
        <button
          class="btn btn-primary export-btn"
          @click="handleExport"
          :disabled="exporting"
        >
          <span v-if="exporting">
            <span class="btn-spinner"></span>
            正在导出...
          </span>
          <span v-else>
            📦 下载完整备份
          </span>
        </button>
      </div>

      <div class="divider"></div>

      <div class="section">
        <h3 class="section-title">📥 导入数据</h3>
        <p class="section-desc">
          选择备份文件后，系统会先预览数据差异，确认后再合并到当前数据库。
        </p>

        <div class="upload-area" @click="triggerFileInput" @dragover.prevent="onDragOver" @dragleave.prevent="onDragLeave" @drop.prevent="onDrop" :class="{ 'drag-over': isDragOver }">
          <input
            ref="fileInputRef"
            type="file"
            accept=".json"
            @change="handleFileSelect"
            style="display: none"
          />
          <div class="upload-content">
            <div class="upload-icon">📁</div>
            <p class="upload-text" v-if="!selectedFile">
              点击选择或拖拽备份文件到此处
            </p>
            <p class="upload-text file-name" v-else>
              📄 {{ selectedFile.name }}
            </p>
            <p class="upload-hint">仅支持 JSON 格式的备份文件</p>
          </div>
        </div>

        <div v-if="error" class="error-message">
          ⚠️ {{ error }}
        </div>

        <div v-if="previewResult" class="preview-section">
          <div class="preview-header">
            <span>🔍 导入预览</span>
            <span class="file-meta" v-if="previewResult.fileInfo">
              {{ previewResult.fileInfo.app }} · {{ formatDate(previewResult.fileInfo.exportedAt) }}
            </span>
          </div>

          <div class="summary-grid">
            <div class="summary-card total">
              <div class="summary-value">{{ previewResult.preview.summary.total }}</div>
              <div class="summary-label">总计条目</div>
            </div>
            <div class="summary-card new">
              <div class="summary-value">{{ previewResult.preview.summary.new }}</div>
              <div class="summary-label">新增数据</div>
            </div>
            <div class="summary-card duplicate">
              <div class="summary-value">{{ previewResult.preview.summary.duplicate }}</div>
              <div class="summary-label">库内重复</div>
            </div>
            <div class="summary-card batch-duplicate">
              <div class="summary-value">{{ previewResult.preview.summary.batchDuplicate }}</div>
              <div class="summary-label">批内重复</div>
            </div>
            <div class="summary-card invalid">
              <div class="summary-value">{{ previewResult.preview.summary.invalid }}</div>
              <div class="summary-label">异常数据</div>
            </div>
          </div>

          <div class="details-section">
            <h4>📋 详细分类</h4>
            <div class="detail-table">
              <div class="detail-row header">
                <div class="detail-cell">数据类型</div>
                <div class="detail-cell">总计</div>
                <div class="detail-cell">新增</div>
                <div class="detail-cell">库内重复</div>
                <div class="detail-cell">批内重复</div>
                <div class="detail-cell">异常</div>
              </div>
              <div
                class="detail-row"
                v-for="(detail, key) in previewResult.preview.details"
                :key="key"
              >
                <div class="detail-cell type-cell">
                  <span class="type-icon">{{ statIcons[key] }}</span>
                  {{ statLabels[key] }}
                </div>
                <div class="detail-cell">{{ detail.total }}</div>
                <div class="detail-cell new-cell">{{ detail.new }}</div>
                <div class="detail-cell duplicate-cell">{{ detail.duplicate }}</div>
                <div class="detail-cell batch-duplicate-cell">{{ detail.batchDuplicate || 0 }}</div>
                <div class="detail-cell invalid-cell">{{ detail.invalid }}</div>
              </div>
            </div>
          </div>

          <div v-if="previewResult.preview.summary.invalid > 0" class="invalid-section">
            <h4>❌ 异常数据详情</h4>
            <div class="invalid-list">
              <div
                class="invalid-item"
                v-for="(detail, key) in previewResult.preview.details"
                :key="key"
              >
                <template v-if="detail.invalidItems && detail.invalidItems.length > 0">
                  <p class="invalid-type">{{ statLabels[key] }}：</p>
                  <ul>
                    <li v-for="(item, idx) in detail.invalidItems" :key="idx">
                      第 {{ item.index + 1 }} 条 - {{ item.reason }}
                      <span v-if="item.id" class="muted"> (ID: {{ item.id.slice(0, 8) }}...)</span>
                    </li>
                  </ul>
                </template>
              </div>
            </div>
          </div>

          <div v-if="previewResult.preview.summary.new > 0" class="action-section">
            <div class="confirm-tip">
              ✅ 检测到 {{ previewResult.preview.summary.new }} 条新数据可导入，
              {{ previewResult.preview.summary.duplicate }} 条库内重复将被跳过，
              {{ previewResult.preview.summary.batchDuplicate }} 条批内重复将被跳过，
              {{ previewResult.preview.summary.invalid }} 条异常数据将被忽略。
            </div>
            <div class="action-buttons">
              <button class="btn btn-secondary" @click="resetImport">
                重新选择文件
              </button>
              <button
                class="btn btn-primary"
                @click="handleConfirmImport"
                :disabled="importing"
              >
                <span v-if="importing">
                  <span class="btn-spinner"></span>
                  正在导入...
                </span>
                <span v-else>
                  ✨ 确认导入 {{ previewResult.preview.summary.new }} 条数据
                </span>
              </button>
            </div>
          </div>

          <div v-else class="no-new-data">
            <p>ℹ️ 未发现可导入的新数据。所有有效条目均已存在或格式异常。</p>
            <button class="btn btn-secondary" @click="resetImport">
              重新选择文件
            </button>
          </div>
        </div>

        <div v-if="importResult" class="result-section">
          <div class="result-header success">
            <span class="result-icon">🎉</span>
            <span>导入完成！</span>
          </div>
          <div class="result-stats">
            <div class="result-stat">
              <span class="result-label">成功导入：</span>
              <span class="result-value success">{{ importResult.totalImported }} 条</span>
            </div>
            <div class="result-stat">
              <span class="result-label">库内重复跳过：</span>
              <span class="result-value muted">{{ importResult.totalSkipped }} 条</span>
            </div>
            <div v-if="importResult.totalBatchSkipped > 0" class="result-stat">
              <span class="result-label">批内重复跳过：</span>
              <span class="result-value muted">{{ importResult.totalBatchSkipped }} 条</span>
            </div>
          </div>
          <div class="result-detail" v-for="(count, key) in importResult.imported" :key="key" v-if="count > 0">
            {{ statLabels[key] }}：{{ count }} 条新增
          </div>
          <button class="btn btn-primary" @click="finishImport">
            完成
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const statIcons = {
  secrets: '📝',
  replies: '💬',
  likes: '❤️',
  reports: '🚨',
  announcements: '📢'
}

const statLabels = {
  secrets: '秘密',
  replies: '回复',
  likes: '点亮',
  reports: '举报',
  announcements: '公告'
}

const stats = ref(null)
const exporting = ref(false)
const importing = ref(false)
const error = ref('')
const selectedFile = ref(null)
const previewResult = ref(null)
const importResult = ref(null)
const isDragOver = ref(false)
const fileInputRef = ref(null)

async function fetchStats() {
  try {
    const response = await fetch('/api/stats')
    const data = await response.json()
    if (data.success) {
      stats.value = data.stats
    }
  } catch (err) {
    console.error('获取统计失败:', err)
  }
}

function triggerFileInput() {
  if (importResult.value) return
  fileInputRef.value?.click()
}

function onDragOver() {
  isDragOver.value = true
}

function onDragLeave() {
  isDragOver.value = false
}

function onDrop(e) {
  isDragOver.value = false
  const files = e.dataTransfer.files
  if (files.length > 0) {
    processFile(files[0])
  }
}

function handleFileSelect(e) {
  const files = e.target.files
  if (files.length > 0) {
    processFile(files[0])
  }
}

async function processFile(file) {
  error.value = ''
  previewResult.value = null
  importResult.value = null

  if (!file.name.endsWith('.json')) {
    error.value = '请选择 JSON 格式的备份文件'
    return
  }

  selectedFile.value = file

  try {
    const text = await file.text()
    const importData = JSON.parse(text)

    const response = await fetch('/api/backup/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ importData })
    })

    const data = await response.json()
    if (response.ok && data.success) {
      previewResult.value = data
    } else {
      error.value = data.error || '预览导入数据失败'
    }
  } catch (err) {
    console.error('解析文件失败:', err)
    error.value = '文件解析失败，请确认这是有效的备份文件'
  }
}

async function handleExport() {
  exporting.value = true
  error.value = ''

  try {
    const response = await fetch('/api/backup/export')
    const blob = await response.blob()
    const url = window.URL.createObjectURL(blob)
    
    const disposition = response.headers.get('Content-Disposition') || ''
    const match = disposition.match(/filename="(.+)"/)
    const fileName = match ? match[1] : `confession-backup-${Date.now()}.json`

    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  } catch (err) {
    console.error('导出失败:', err)
    error.value = '导出备份失败，请稍后重试'
  } finally {
    exporting.value = false
  }
}

async function handleConfirmImport() {
  if (!previewResult.value) return

  importing.value = true
  error.value = ''

  try {
    const response = await fetch('/api/backup/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        importPlan: previewResult.value.preview.importPlan
      })
    })

    const data = await response.json()
    if (response.ok && data.success) {
      importResult.value = data
      previewResult.value = null
      selectedFile.value = null
      await fetchStats()
    } else {
      error.value = data.error || '导入数据失败'
    }
  } catch (err) {
    console.error('导入失败:', err)
    error.value = '导入失败，请稍后重试'
  } finally {
    importing.value = false
  }
}

function resetImport() {
  selectedFile.value = null
  previewResult.value = null
  importResult.value = null
  error.value = ''
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

function finishImport() {
  importResult.value = null
  resetImport()
}

function formatDate(dateStr) {
  if (!dateStr || dateStr === '未知') return '未知时间'
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('zh-CN')
  } catch {
    return dateStr
  }
}

onMounted(() => {
  fetchStats()
})
</script>

<style scoped>
.backup-container {
  width: 100%;
  max-width: 820px;
}

.backup-card {
  animation: slideUp 0.6s ease;
}

@keyframes slideUp {
  from {
    opacity: 0;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.card-header {
  text-align: center;
  margin-bottom: 30px;
}

.icon {
  font-size: 56px;
  display: block;
  margin-bottom: 15px;
}

.card-header h2 {
  color: #333;
  font-size: 28px;
  font-weight: 600;
  margin-bottom: 10px;
}

.subtitle {
  color: #666;
  font-size: 15px;
  line-height: 1.6;
}

.stats-section {
  margin-bottom: 30px;
  padding-bottom: 25px;
  border-bottom: 1px solid #eee;
}

.section-title {
  font-size: 18px;
  font-weight: 600;
  color: #333;
  margin-bottom: 18px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 14px;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  background: linear-gradient(135deg, #f5f7fa 0%, #e4e8f0 100%);
  border-radius: 12px;
  transition: transform 0.2s ease;
}

.stat-item:hover {
  transform: translateY(-2px);
}

.stat-icon {
  font-size: 28px;
}

.stat-count {
  font-size: 24px;
  font-weight: 700;
  color: #667eea;
}

.stat-label {
  font-size: 13px;
  color: #666;
}

.section {
  margin-bottom: 10px;
}

.section-desc {
  color: #666;
  font-size: 14px;
  line-height: 1.7;
  margin-bottom: 18px;
}

.export-btn {
  font-size: 16px;
  padding: 14px 32px;
}

.divider {
  height: 1px;
  background: linear-gradient(90deg, transparent, #ddd, transparent);
  margin: 30px 0;
}

.upload-area {
  border: 2px dashed #ccc;
  border-radius: 16px;
  padding: 40px 20px;
  text-align: center;
  cursor: pointer;
  transition: all 0.3s ease;
  background: #fafbfc;
}

.upload-area:hover,
.upload-area.drag-over {
  border-color: #667eea;
  background: #f0f4ff;
}

.upload-area.drag-over {
  transform: scale(1.01);
}

.upload-icon {
  font-size: 48px;
  margin-bottom: 12px;
}

.upload-text {
  font-size: 15px;
  color: #555;
  margin-bottom: 6px;
}

.upload-text.file-name {
  font-weight: 500;
  color: #667eea;
}

.upload-hint {
  font-size: 12px;
  color: #999;
}

.error-message {
  background: #fef2f2;
  color: #dc2626;
  padding: 12px 16px;
  border-radius: 10px;
  margin-top: 16px;
  font-size: 14px;
  border-left: 4px solid #dc2626;
}

.preview-section {
  margin-top: 24px;
  background: #f8fafc;
  border-radius: 14px;
  padding: 20px;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 18px;
  padding-bottom: 12px;
  border-bottom: 1px solid #e2e8f0;
}

.preview-header > span:first-child {
  font-size: 16px;
  font-weight: 600;
  color: #333;
}

.file-meta {
  font-size: 12px;
  color: #888;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}

.summary-card {
  border-radius: 12px;
  padding: 16px 12px;
  text-align: center;
  background: white;
  box-shadow: 0 1px 3px rgba(0,0,0,0.06);
}

.summary-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  margin-bottom: 4px;
}

.summary-label {
  font-size: 12px;
  color: #666;
}

.summary-card.total .summary-value {
  color: #334155;
}

.summary-card.new .summary-value {
  color: #16a34a;
}

.summary-card.duplicate .summary-value {
  color: #d97706;
}

.summary-card.batch-duplicate .summary-value {
  color: #9333ea;
}

.summary-card.invalid .summary-value {
  color: #dc2626;
}

.details-section {
  margin-bottom: 20px;
}

.details-section h4 {
  font-size: 14px;
  font-weight: 600;
  color: #555;
  margin-bottom: 12px;
}

.detail-table {
  background: white;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid #e2e8f0;
}

.detail-row {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr 1fr 1fr;
  padding: 10px 14px;
  font-size: 13px;
}

.detail-row.header {
  background: #f1f5f9;
  font-weight: 600;
  color: #475569;
}

.detail-row:not(.header) + .detail-row:not(.header) {
  border-top: 1px solid #f1f5f9;
}

.detail-cell {
  display: flex;
  align-items: center;
}

.type-cell {
  font-weight: 500;
  color: #333;
  gap: 6px;
}

.type-icon {
  font-size: 15px;
}

.new-cell {
  color: #16a34a;
  font-weight: 600;
}

.duplicate-cell {
  color: #d97706;
}

.batch-duplicate-cell {
  color: #9333ea;
}

.invalid-cell {
  color: #dc2626;
}

.invalid-section {
  margin-bottom: 20px;
  padding: 14px;
  background: #fef2f2;
  border-radius: 10px;
  border-left: 4px solid #dc2626;
}

.invalid-section h4 {
  font-size: 14px;
  color: #991b1b;
  margin-bottom: 10px;
}

.invalid-list {
  font-size: 13px;
  color: #7f1d1d;
}

.invalid-type {
  font-weight: 600;
  margin-bottom: 4px;
}

.invalid-list ul {
  padding-left: 20px;
  margin: 4px 0 10px 0;
}

.invalid-list li {
  margin-bottom: 2px;
}

.muted {
  color: #999;
  font-size: 12px;
}

.action-section {
  margin-top: 10px;
}

.confirm-tip {
  padding: 12px 16px;
  background: #ecfdf5;
  color: #065f46;
  border-radius: 10px;
  font-size: 13px;
  border-left: 4px solid #10b981;
  margin-bottom: 16px;
  line-height: 1.6;
}

.action-buttons {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.no-new-data {
  margin-top: 16px;
  padding: 16px;
  background: #fffbeb;
  border-radius: 10px;
  border-left: 4px solid #f59e0b;
  color: #92400e;
  font-size: 14px;
  line-height: 1.6;
}

.no-new-data p {
  margin-bottom: 12px;
}

.result-section {
  margin-top: 24px;
  background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
  border-radius: 14px;
  padding: 24px;
  text-align: center;
}

.result-header {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.result-header.success {
  color: #065f46;
}

.result-icon {
  font-size: 32px;
}

.result-stats {
  display: flex;
  justify-content: center;
  gap: 40px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.result-stat {
  font-size: 14px;
}

.result-label {
  color: #065f46;
}

.result-value {
  font-weight: 700;
}

.result-value.success {
  color: #059669;
  font-size: 18px;
}

.result-value.muted {
  color: #64748b;
}

.result-detail {
  font-size: 13px;
  color: #047857;
  margin-bottom: 4px;
}

.result-section .btn {
  margin-top: 18px;
  padding: 12px 28px;
}

.btn-spinner {
  display: inline-block;
  width: 16px;
  height: 16px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-right: 8px;
  vertical-align: middle;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 640px) {
  .summary-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  
  .detail-row {
    grid-template-columns: 1.5fr 1fr 1fr 1fr 1fr 1fr;
    font-size: 11px;
    padding: 8px 10px;
  }
  
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
