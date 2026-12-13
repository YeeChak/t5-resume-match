import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyRewriteToExperiences,
  locateRewriteIndex,
  partitionJobSkills,
} from '../src/core/resumeApply.ts';
import { computeDiff, extractFactMarkers, splitByFactMarkers } from '../src/core/diff.ts';

test('locateRewriteIndex & applyRewriteToExperiences patch exact or fuzzy bullets deterministically', () => {
  const list = [
    '负责后端接口开发，使用 Python 和 PostgreSQL 处理业务数据。',
    '主导文档协作工作台前端架构重构，将首屏渲染耗时从 2.4s 降至 620ms。',
  ];

  assert.equal(
    locateRewriteIndex(list, '负责后端接口开发，使用 Python 和 PostgreSQL 处理业务数据。'),
    0,
  );
  assert.equal(locateRewriteIndex(list, '主导文档协作工作台前端重构，将首屏渲染耗时降低'), 1);
  assert.equal(locateRewriteIndex(list, '完全不相关的经历内容'), -1);

  const exact = applyRewriteToExperiences(
    list,
    '负责后端接口开发，使用 Python 和 PostgreSQL 处理业务数据。',
    '主导高并发 Python + PostgreSQL 服务架构优化，P99 延迟降低 45%。',
  );
  assert.equal(exact.mode, 'replaced');
  assert.equal(exact.appliedIndex, 0);
  assert.equal(exact.next.length, 2);
  assert.match(exact.next[0], /P99 延迟降低 45%/);

  const fuzzy = applyRewriteToExperiences(
    list,
    '主导文档协作工作台前端重构，将首屏渲染耗时降低',
    '主导文档协作工作台架构重构，首屏耗时从 2.4s 压降至 620ms（-74%）。',
  );
  assert.equal(fuzzy.mode, 'replaced');
  assert.equal(fuzzy.appliedIndex, 1);

  const appended = applyRewriteToExperiences(
    list,
    '完全不同的另一段项目经历',
    '新增一段通过 AI 润色生成的全新项目成果。',
  );
  assert.equal(appended.mode, 'appended');
  assert.equal(appended.appliedIndex, 2);
  assert.equal(appended.next.length, 3);
});

test('partitionJobSkills deduplicates identical skills and tools case-insensitively', () => {
  const res = partitionJobSkills(
    ['C++', 'Go', 'Linux', 'Python', 'go'],
    ['C++', 'Go', 'Linux', 'Python', 'Docker'],
  );
  assert.deepEqual(res.skills, ['C++', 'Go', 'Linux', 'Python']);
  assert.deepEqual(res.extraTools, ['Docker']);
  assert.deepEqual(res.all, ['C++', 'Go', 'Linux', 'Python', 'Docker']);
});

test('computeDiff & fact-check markers identify exact edits and placeholders', () => {
  const segs = computeDiff(
    '使用 Go 搭建网关服务，P99 延迟 45ms。',
    '在 Linux 环境使用 Go 搭建高可用网关服务，P99 延迟稳定在 45ms。【待补充：集群节点数】',
  );
  assert.ok(segs.some((s) => s.type === 'ins' && s.text.includes('Linux')));
  assert.ok(segs.some((s) => s.type === 'eq' && s.text.includes('Go')));

  const sample = '实现零宕机升级。【待补充：集群节点规模】并降低【待核实：故障恢复时长】';
  const markers = extractFactMarkers(sample);
  assert.deepEqual(markers, ['【待补充：集群节点规模】', '【待核实：故障恢复时长】']);

  const parts = splitByFactMarkers(sample);
  assert.equal(parts.filter((p) => p.isMarker).length, 2);
  assert.equal(parts.map((p) => p.text).join(''), sample);
});
