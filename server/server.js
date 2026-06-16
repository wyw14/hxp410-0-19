const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 41119;

const DATA_DIR = path.join(__dirname, 'data');
const FILES = {
  secrets: path.join(DATA_DIR, 'secrets.json'),
  replies: path.join(DATA_DIR, 'replies.json'),
  likes: path.join(DATA_DIR, 'likes.json'),
  reports: path.join(DATA_DIR, 'reports.json'),
  announcements: path.join(DATA_DIR, 'announcements.json')
};

const DATA_SCHEMAS = {
  secrets: {
    required: ['id', 'content', 'status', 'createdAt'],
    types: { id: 'string', content: 'string', status: 'string', createdAt: 'string' }
  },
  replies: {
    required: ['id', 'secretId', 'content', 'createdAt'],
    types: { id: 'string', secretId: 'string', content: 'string', createdAt: 'string' }
  },
  likes: {
    required: ['id', 'secretId', 'createdAt'],
    types: { id: 'string', secretId: 'string', createdAt: 'string' }
  },
  reports: {
    required: ['id', 'secretId', 'reason', 'createdAt', 'status'],
    types: { id: 'string', secretId: 'string', reason: 'string', createdAt: 'string', status: 'string' }
  },
  announcements: {
    required: ['id', 'title', 'content', 'createdAt', 'status'],
    types: { id: 'string', title: 'string', content: 'string', createdAt: 'string', status: 'string' }
  }
};

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

Object.values(FILES).forEach(file => {
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify([]));
  }
});

app.use(cors());
app.use(express.json({ limit: '50mb' }));

function readData(key) {
  const data = fs.readFileSync(FILES[key], 'utf8');
  return JSON.parse(data);
}

function writeData(key, data) {
  fs.writeFileSync(FILES[key], JSON.stringify(data, null, 2));
}

function readAllData() {
  const result = {};
  Object.keys(FILES).forEach(key => {
    result[key] = readData(key);
  });
  return result;
}

function writeAllData(dataset) {
  Object.keys(dataset).forEach(key => {
    if (FILES[key]) {
      writeData(key, dataset[key]);
    }
  });
}

function validateItem(item, schema) {
  if (!item || typeof item !== 'object') return false;
  for (const field of schema.required) {
    if (!(field in item)) return false;
  }
  for (const [field, type] of Object.entries(schema.types)) {
    if (field in item && typeof item[field] !== type) return false;
  }
  return true;
}

function isValidDate(str) {
  const d = new Date(str);
  return d instanceof Date && !isNaN(d);
}

function safeStringify(obj, maxLen = 200) {
  try {
    const str = JSON.stringify(obj);
    return str.length > maxLen ? str.slice(0, maxLen) + '...' : str;
  } catch (e) {
    return '[无法序列化的对象]';
  }
}

app.post('/api/secrets', (req, res) => {
  try {
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: '秘密内容不能为空' });
    }

    const secrets = readData('secrets');
    const newSecret = {
      id: uuidv4(),
      content: content.trim(),
      status: '已宽恕',
      createdAt: new Date().toISOString()
    };

    secrets.push(newSecret);
    writeData('secrets', secrets);

    res.json({
      success: true,
      message: '你的秘密已被宽恕',
      secret: newSecret
    });
  } catch (error) {
    console.error('保存秘密时出错:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/secrets/random', (req, res) => {
  try {
    const secrets = readData('secrets');
    const forgivenSecrets = secrets.filter(s => s.status === '已宽恕');

    if (forgivenSecrets.length === 0) {
      return res.json({
        hasSecret: false,
        message: '还没有被宽恕的秘密，成为第一个分享的人吧'
      });
    }

    const randomIndex = Math.floor(Math.random() * forgivenSecrets.length);
    const randomSecret = forgivenSecrets[randomIndex];

    res.json({
      hasSecret: true,
      secret: {
        id: randomSecret.id,
        content: randomSecret.content,
        status: randomSecret.status
      }
    });
  } catch (error) {
    console.error('获取随机秘密时出错:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const stats = {};
    Object.keys(FILES).forEach(key => {
      stats[key] = readData(key).length;
    });
    res.json({ success: true, stats });
  } catch (error) {
    console.error('获取统计信息出错:', error);
    res.status(500).json({ error: '服务器内部错误' });
  }
});

app.get('/api/backup/export', (req, res) => {
  try {
    const data = readAllData();
    const exportData = {
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      app: '匿名忏悔室',
      data: data
    };

    const fileName = `confession-backup-${new Date().toISOString().slice(0, 10)}-${Date.now()}.json`;
    
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    
    res.send(JSON.stringify(exportData, null, 2));
  } catch (error) {
    console.error('导出备份出错:', error);
    res.status(500).json({ error: '导出备份失败' });
  }
});

app.post('/api/backup/preview', (req, res) => {
  try {
    const { importData } = req.body;

    if (!importData || !importData.data || typeof importData !== 'object') {
      return res.status(400).json({ error: '备份文件格式无效：缺少 data 字段' });
    }

    const preview = {
      summary: {
        total: 0,
        new: 0,
        duplicate: 0,
        batchDuplicate: 0,
        invalid: 0
      },
      details: {},
      importPlan: {
        toAdd: {},
        duplicateIds: {},
        batchDuplicateIds: {}
      }
    };

    const existingIds = {};
    Object.keys(FILES).forEach(key => {
      existingIds[key] = new Set(readData(key).map(item => item.id));
    });

    Object.keys(DATA_SCHEMAS).forEach(key => {
      const importedItems = importData.data[key] || [];
      const schema = DATA_SCHEMAS[key];
      
      const detail = {
        total: importedItems.length,
        new: 0,
        duplicate: 0,
        batchDuplicate: 0,
        invalid: 0,
        invalidItems: []
      };

      const toAdd = [];
      const duplicateIds = [];
      const batchDuplicateIds = [];
      const batchIds = new Set();

      importedItems.forEach((item, index) => {
        preview.summary.total++;

        if (!validateItem(item, schema)) {
          detail.invalid++;
          preview.summary.invalid++;
          detail.invalidItems.push({
            index,
            reason: '字段缺失或类型错误',
            id: item.id,
            raw: safeStringify(item, 200)
          });
          return;
        }

        if (item.createdAt && !isValidDate(item.createdAt)) {
          detail.invalid++;
          preview.summary.invalid++;
          detail.invalidItems.push({
            index,
            reason: '日期格式无效',
            id: item.id,
            raw: safeStringify(item, 200)
          });
          return;
        }

        if (existingIds[key].has(item.id)) {
          detail.duplicate++;
          preview.summary.duplicate++;
          duplicateIds.push(item.id);
          return;
        }

        if (batchIds.has(item.id)) {
          detail.batchDuplicate++;
          preview.summary.batchDuplicate++;
          batchDuplicateIds.push(item.id);
          return;
        }

        batchIds.add(item.id);
        detail.new++;
        preview.summary.new++;
        toAdd.push(item);
      });

      preview.details[key] = detail;
      preview.importPlan.toAdd[key] = toAdd;
      preview.importPlan.duplicateIds[key] = duplicateIds;
      preview.importPlan.batchDuplicateIds[key] = batchDuplicateIds;
    });

    res.json({
      success: true,
      preview,
      fileInfo: {
        version: importData.version || '未知',
        exportedAt: importData.exportedAt || '未知',
        app: importData.app || '未知'
      }
    });
  } catch (error) {
    console.error('预览导入出错:', error);
    res.status(500).json({ error: '解析备份文件失败：' + error.message });
  }
});

app.post('/api/backup/import', (req, res) => {
  try {
    const { importPlan, mode } = req.body;

    if (!importPlan || !importPlan.toAdd) {
      return res.status(400).json({ error: '导入计划无效' });
    }

    const result = {
      success: true,
      imported: {},
      totalImported: 0,
      skipped: {},
      batchSkipped: {},
      totalSkipped: 0,
      totalBatchSkipped: 0,
      mergedAt: new Date().toISOString()
    };

    const existingData = readAllData();

    Object.keys(importPlan.toAdd).forEach(key => {
      if (!FILES[key]) return;
      
      const toAdd = importPlan.toAdd[key] || [];
      const validItems = toAdd.filter(item => {
        if (!validateItem(item, DATA_SCHEMAS[key])) return false;
        if (item.createdAt && !isValidDate(item.createdAt)) return false;
        return true;
      });

      const existingIdsSet = new Set(existingData[key].map(item => item.id));
      const batchIds = new Set();
      const uniqueItems = [];
      let skippedCount = 0;
      let batchSkippedCount = 0;

      validItems.forEach(item => {
        if (existingIdsSet.has(item.id)) {
          skippedCount++;
          return;
        }
        if (batchIds.has(item.id)) {
          batchSkippedCount++;
          return;
        }
        batchIds.add(item.id);
        uniqueItems.push(item);
      });

      existingData[key] = existingData[key].concat(uniqueItems);
      writeData(key, existingData[key]);

      result.imported[key] = uniqueItems.length;
      result.totalImported += uniqueItems.length;
      result.skipped[key] = skippedCount;
      result.batchSkipped[key] = batchSkippedCount;
      result.totalSkipped += skippedCount;
      result.totalBatchSkipped += batchSkippedCount;
    });

    res.json(result);
  } catch (error) {
    console.error('导入备份出错:', error);
    res.status(500).json({ error: '导入备份失败：' + error.message });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`忏悔室后端服务运行在 http://localhost:${PORT}`);
});
